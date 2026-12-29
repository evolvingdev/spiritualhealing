'use client';

import { LoaderCircle, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { ErrorKey } from '@/lib/forms/action-state';
import { loadPage } from '@/lib/full-page-load';
import {
  readOutcome,
  startPayment,
  verifyPayment,
  type BookingOutcome,
  type PaymentStep,
} from '../payment-actions';
import { loadRazorpay, openCheckout, type CheckoutResponse } from '../razorpay-checkout';

const POLL_INTERVAL_MS = 3000;
const MAX_POLLS = 10;

type Stage =
  | { readonly name: 'ready'; readonly notice: 'dismissed' | null }
  | { readonly name: 'opening' }
  | { readonly name: 'checking' }
  | { readonly name: 'slow' }
  | { readonly name: 'failed'; readonly error: ErrorKey | 'checkoutBlocked' };

/** A server action rejects when the connection drops; to the client that is one more outcome. */
function orNetworkError<T>(step: Promise<PaymentStep<T>>): Promise<PaymentStep<T>> {
  return step.catch(() => ({ ok: false, error: 'network_error' }));
}

export interface CheckoutProps {
  readonly bookingId: string;
  /** "Pay ₹1,500": the amount comes from the server, as does the one Razorpay charges. */
  readonly payLabel: string;
  /** The booking's page. Opened with a full page load, which drops this page's wider policy. */
  readonly bookingUrl: string;
}

export function Checkout({ bookingId, payLabel, bookingUrl }: CheckoutProps) {
  const t = useTranslations();
  const [stage, setStage] = useState<Stage>({ name: 'ready', notice: null });
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    // Ready by the time it is needed. If it fails here, pressing the button tries again.
    void loadRazorpay();
    return () => {
      isMounted.current = false;
    };
  }, []);

  const settle = async (first: PaymentStep<BookingOutcome>): Promise<void> => {
    let outcome = first;
    for (let poll = 0; poll < MAX_POLLS && isMounted.current; poll += 1) {
      if (!outcome.ok && outcome.error !== 'network_error') {
        setStage({ name: 'failed', error: outcome.error });
        return;
      }
      if (outcome.ok && outcome.data.status !== 'pending_payment') {
        loadPage(`${bookingUrl}?notice=paid`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      outcome = await orNetworkError(readOutcome(bookingId));
    }
    if (isMounted.current) {
      setStage({ name: 'slow' });
    }
  };

  const finish = async (response: CheckoutResponse): Promise<void> => {
    setStage({ name: 'checking' });
    await settle(
      await orNetworkError(
        verifyPayment(bookingId, {
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        }),
      ),
    );
  };

  const pay = async (): Promise<void> => {
    setStage({ name: 'opening' });
    const [checkout, isLoaded] = await Promise.all([
      orNetworkError(startPayment(bookingId)),
      loadRazorpay(),
    ]);
    if (!checkout.ok) {
      setStage({ name: 'failed', error: checkout.error });
      return;
    }
    if (!isLoaded) {
      setStage({ name: 'failed', error: 'checkoutBlocked' });
      return;
    }
    openCheckout(checkout.data, {
      description: t('Payment.checkoutDescription'),
      onPaid: (response) => void finish(response),
      onDismissed: () => {
        setStage({ name: 'ready', notice: 'dismissed' });
      },
    });
  };

  if (stage.name === 'checking') {
    return (
      <Alert tone="info">
        <span className="inline-flex items-center gap-2">
          <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          {t('Payment.checking')}
        </span>
      </Alert>
    );
  }
  if (stage.name === 'slow') {
    return (
      <div className="space-y-4">
        <Alert tone="info">{t('Payment.slow')}</Alert>
        <Button asChild width="full" variant="secondary">
          <a href={bookingUrl}>{t('Payment.seeBooking')}</a>
        </Button>
      </div>
    );
  }
  const isOpening = stage.name === 'opening';
  return (
    <div className="space-y-4">
      {stage.name === 'failed' ? (
        <Alert tone="error">
          {stage.error === 'checkoutBlocked'
            ? t('Payment.checkoutBlocked')
            : t(`Errors.${stage.error}`)}
        </Alert>
      ) : null}
      {stage.name === 'ready' && stage.notice !== null ? (
        <Alert tone="info">{t('Payment.dismissed')}</Alert>
      ) : null}
      <Button width="full" disabled={isOpening} aria-busy={isOpening} onClick={() => void pay()}>
        {isOpening ? (
          <>
            <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
            {t('Common.pleaseWait')}
          </>
        ) : (
          <>
            <Lock aria-hidden="true" className="size-4" />
            {payLabel}
          </>
        )}
      </Button>
    </div>
  );
}
