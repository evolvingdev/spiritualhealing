'use client';

import { LoaderCircle, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Button } from '@/components/ui/button';
import { HoldCountdown } from '@/features/bookings/components/hold-countdown';
import type { ErrorKey } from '@/lib/forms/action-state';
import { loadPage, wasLoadedHere } from '@/lib/full-page-load';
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
  /** Preparing, or with Razorpay's window open. */
  | { readonly name: 'opening' }
  | { readonly name: 'checking' }
  | { readonly name: 'slow' }
  | { readonly name: 'failed'; readonly error: ErrorKey | 'checkoutBlocked' };

/** A server action rejects when the connection drops; to the client that is one more outcome. */
function orNetworkError<T>(step: Promise<PaymentStep<T>>): Promise<PaymentStep<T>> {
  return step.catch(() => ({ ok: false, error: 'network_error' }));
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface CheckoutProps {
  readonly bookingId: string;
  /** "Pay ₹1,500": the amount comes from the server, as does the one Razorpay charges. */
  readonly payLabel: string;
  /** "Pay by 10:15 pm." */
  readonly deadlineLabel: string;
  readonly holdExpiresAt: string;
  /** The booking's page. Opened with a full page load, which drops this page's wider policy. */
  readonly bookingUrl: string;
}

export function Checkout({
  bookingId,
  payLabel,
  deadlineLabel,
  holdExpiresAt,
  bookingUrl,
}: CheckoutProps) {
  const t = useTranslations();
  const [stage, setStage] = useState<Stage>({ name: 'ready', notice: null });
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    if (wasLoadedHere()) {
      // Ready by the time it is needed. If it fails here, pressing the button tries again.
      void loadRazorpay();
    } else {
      // Without this page's own policy the browser would refuse Razorpay's window.
      loadPage(window.location.href);
    }
    return () => {
      isMounted.current = false;
    };
  }, []);

  /**
   * The client has paid, as far as the checkout knows. From here on only a refused signature is a
   * failure. Anything else, however long it lasts, means "not known yet": never offer to pay again.
   */
  const finish = async (response: CheckoutResponse): Promise<void> => {
    setStage({ name: 'checking' });
    const verify = () =>
      orNetworkError(
        verifyPayment(bookingId, {
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        }),
      );
    let outcome: PaymentStep<BookingOutcome> = await verify();
    for (let poll = 0; poll < MAX_POLLS && isMounted.current; poll += 1) {
      if (outcome.ok && outcome.data.status !== 'pending_payment') {
        loadPage(`${bookingUrl}?notice=paid`);
        return;
      }
      if (!outcome.ok && outcome.error === 'payment_verification_failed') {
        setStage({ name: 'failed', error: outcome.error });
        return;
      }
      await pause(POLL_INTERVAL_MS);
      // Until our API has the result once, hand it over again; repeating it is harmless.
      outcome = outcome.ok ? await orNetworkError(readOutcome(bookingId)) : await verify();
    }
    if (isMounted.current) {
      setStage({ name: 'slow' });
    }
  };

  /** A UPI payment can be approved just before its window is closed, so ask before saying anything. */
  const comeBack = async (): Promise<void> => {
    const outcome = await orNetworkError(readOutcome(bookingId));
    if (outcome.ok && outcome.data.status !== 'pending_payment') {
      loadPage(`${bookingUrl}?notice=paid`);
      return;
    }
    setStage({ name: 'ready', notice: 'dismissed' });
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
    const isOpen =
      isLoaded &&
      openCheckout(checkout.data, {
        description: t('Payment.checkoutDescription'),
        onPaid: (response) => void finish(response),
        onDismissed: () => void comeBack(),
      });
    if (!isOpen) {
      setStage({ name: 'failed', error: 'checkoutBlocked' });
    }
  };

  if (stage.name === 'checking') {
    return (
      <AnnouncedAlert tone="info">
        <span className="inline-flex items-center gap-2">
          <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          {t('Payment.checking')}
        </span>
      </AnnouncedAlert>
    );
  }
  if (stage.name === 'slow') {
    return (
      <div className="space-y-4">
        <AnnouncedAlert tone="info">{t('Payment.slow')}</AnnouncedAlert>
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
        <AnnouncedAlert tone="error" occasion={stage}>
          {stage.error === 'checkoutBlocked'
            ? t('Payment.checkoutBlocked')
            : t(`Errors.${stage.error}`)}
        </AnnouncedAlert>
      ) : null}
      {stage.name === 'ready' && stage.notice !== null ? (
        <AnnouncedAlert tone="info" occasion={stage}>
          {t('Payment.dismissed')}
        </AnnouncedAlert>
      ) : null}
      <p>
        {deadlineLabel}{' '}
        <HoldCountdown
          expiresAt={holdExpiresAt}
          onExpired={() => {
            // Never while a payment may be under way: Razorpay's window closes itself in time.
            if (!isOpening) {
              loadPage(bookingUrl);
            }
          }}
        />
      </p>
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
