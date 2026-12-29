import type { PaymentCheckout } from '@spiritualhealing/shared';

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
/** The brand's indigo, as the checkout only takes hex colours. */
const THEME_COLOR = '#4338ca';
const SECOND_MS = 1000;

/** What the checkout hands back. Signed by Razorpay; our API checks the signature. */
export interface CheckoutResponse {
  readonly razorpay_payment_id: string;
  readonly razorpay_signature: string;
}

/** The part of Razorpay's options we use: https://razorpay.com/docs/payments */
interface RazorpayOptions {
  readonly key: string;
  readonly order_id: string;
  readonly amount: number;
  readonly currency: string;
  readonly name: string;
  readonly description: string;
  /** Seconds until the checkout closes by itself. */
  readonly timeout: number;
  readonly theme: { readonly color: string };
  readonly handler: (response: CheckoutResponse) => void;
  readonly modal: { readonly ondismiss: () => void; readonly confirm_close: boolean };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

let loading: Promise<boolean> | undefined;

/**
 * Loads Razorpay's script, once, and says whether it can be used: an ad blocker may stop it, or
 * put an empty one in its place. After a failure, calling this again really tries again. Only their server may serve it, and it changes without notice,
 * so it cannot be pinned to a hash; the page's policy limits what it can reach instead.
 */
export function loadRazorpay(): Promise<boolean> {
  loading ??= new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    const finish = () => {
      const isUsable = window.Razorpay !== undefined;
      if (!isUsable) {
        loading = undefined;
        script.remove();
      }
      resolve(isUsable);
    };
    script.onload = finish;
    script.onerror = finish;
    document.head.append(script);
  });
  return loading;
}

export interface OpenCheckoutOptions {
  /** Says only that it is a session. What it is about is nobody else's business. */
  readonly description: string;
  readonly onPaid: (response: CheckoutResponse) => void;
  readonly onDismissed: () => void;
}

export function openCheckout(
  { keyId, orderId, amountMinor, currency, payBefore }: PaymentCheckout,
  { description, onPaid, onDismissed }: OpenCheckoutOptions,
): void {
  if (window.Razorpay === undefined) {
    throw new Error('The checkout script did not start');
  }
  new window.Razorpay({
    key: keyId,
    order_id: orderId,
    amount: amountMinor,
    currency,
    name: 'Spiriteal',
    description,
    timeout: Math.max(1, Math.floor((Date.parse(payBefore) - Date.now()) / SECOND_MS)),
    theme: { color: THEME_COLOR },
    handler: onPaid,
    modal: { ondismiss: onDismissed, confirm_close: true },
  }).open();
}
