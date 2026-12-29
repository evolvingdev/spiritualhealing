/**
 * The one page that may show Razorpay's checkout (ADR 0026). The checkout is a frame from this
 * origin, opened by a script the page loads; card and UPI details are typed there, never on our
 * page. Verified against Razorpay's live script on 2026-12-29: nothing else is needed. The script
 * also tries to send analytics from our page, which the policy blocks without harm.
 */
export const RAZORPAY_FRAME_ORIGIN = 'https://api.razorpay.com';

const PAYMENT_PAGE_PATTERN = /^(?:\/[a-z]{2}-[A-Z]{2})?\/bookings\/[0-9a-f-]{36}\/pay$/;

/** The same pages, in the pattern language of `next.config.ts`. */
export const PAYMENT_PAGE_SOURCE = '/:locale([a-z]{2}-[A-Z]{2})?/bookings/:bookingId/pay';

export function isPaymentPage(pathname: string): boolean {
  return PAYMENT_PAGE_PATTERN.test(pathname);
}
