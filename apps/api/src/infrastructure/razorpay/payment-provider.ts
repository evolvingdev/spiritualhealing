import type { ProviderPayment } from '@spiritualhealing/domain';

export interface ProviderOrder {
  readonly id: string;
  readonly amountMinor: number;
  readonly currency: string;
}

export interface NewOrder {
  /** Our payment ID. Razorpay refuses a second order with the same receipt. */
  readonly receipt: string;
  readonly amountMinor: number;
  readonly currency: string;
}

export interface ProviderRefund {
  readonly id: string;
  readonly status: 'pending' | 'processed' | 'failed';
}

export interface NewRefund {
  readonly providerPaymentId: string;
  /** Our refund ID: the idempotency key, so asking twice refunds once. */
  readonly refundId: string;
  readonly amountMinor: number;
}

/** What we need from Razorpay's API (ADR 0007). Never call it inside a database transaction. */
export interface PaymentProvider {
  /** The existing order when this receipt already has one. */
  openOrder(order: NewOrder): Promise<ProviderOrder>;
  listOrderPayments(orderId: string): Promise<ProviderPayment[]>;
  /** The existing refund when this one was already requested. */
  refund(refund: NewRefund): Promise<ProviderRefund>;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
