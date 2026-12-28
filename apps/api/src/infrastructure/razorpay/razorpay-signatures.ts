import { createHmac, timingSafeEqual } from 'node:crypto';

export interface CheckoutResult {
  /** From our own record, never from the browser. */
  readonly orderId: string;
  readonly paymentId: string;
  readonly signature: string;
}

/** Razorpay signs the exact bytes it sends, so this needs the raw body, not the parsed one. */
export function isValidWebhookSignature(
  rawBody: Buffer,
  signature: string,
  webhookSecret: string,
): boolean {
  return isHmacOf(rawBody, signature, webhookSecret);
}

export function isValidCheckoutSignature(
  { orderId, paymentId, signature }: CheckoutResult,
  keySecret: string,
): boolean {
  return isHmacOf(`${orderId}|${paymentId}`, signature, keySecret);
}

/** Compares in constant time, so response times do not reveal how much of a guess was right. */
function isHmacOf(content: Buffer | string, signature: string, secret: string): boolean {
  const expected = createHmac('sha256', secret).update(content).digest();
  const received = Buffer.from(signature, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}
