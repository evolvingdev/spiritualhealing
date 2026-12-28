import { randomUUID } from 'node:crypto';
import type { ProviderPayment } from '@spiritualhealing/domain';
import { ServiceUnavailableError } from '../../src/common/errors/app-error.js';
import type {
  NewOrder,
  NewRefund,
  PaymentProvider,
  ProviderOrder,
  ProviderRefund,
} from '../../src/infrastructure/razorpay/payment-provider.js';

const newId = (prefix: string): string => `${prefix}_${randomUUID().replaceAll('-', '')}`;

/** Razorpay at the external boundary (ADR 0011), with its idempotency: one order per receipt, one refund per key. */
export class FakePaymentProvider implements PaymentProvider {
  readonly refunds: (NewRefund & ProviderRefund)[] = [];
  /** What new refunds report. Real ones often start as `pending`. */
  refundStatus: ProviderRefund['status'] = 'processed';
  /** Razorpay's documentation contradicts itself on whether a repeated receipt is refused. */
  acceptsRepeatedReceipts = false;
  private readonly ordersByReceipt = new Map<string, ProviderOrder>();
  private readonly paymentsByOrder = new Map<string, ProviderPayment[]>();
  private failures = 0;

  failNext(times = 1): void {
    this.failures = times;
  }

  /** As if the client paid (or tried to) in the checkout. */
  addPayment(order: ProviderOrder, overrides: Partial<ProviderPayment> = {}): ProviderPayment {
    const payment: ProviderPayment = {
      id: newId('pay'),
      orderId: order.id,
      amountMinor: order.amountMinor,
      currency: order.currency,
      status: 'captured',
      ...overrides,
    };
    this.paymentsByOrder.set(order.id, [...(this.paymentsByOrder.get(order.id) ?? []), payment]);
    return payment;
  }

  /** As if someone refunded the payment in Razorpay's own dashboard. */
  refundOutside(paymentId: string): void {
    for (const [orderId, payments] of this.paymentsByOrder) {
      this.paymentsByOrder.set(
        orderId,
        payments.map((payment) =>
          payment.id === paymentId ? { ...payment, status: 'refunded' } : payment,
        ),
      );
    }
  }

  settleRefunds(): void {
    this.refunds.splice(
      0,
      this.refunds.length,
      ...this.refunds.map((refund) => ({ ...refund, status: 'processed' as const })),
    );
  }

  refundsOf(providerPaymentId: string): (NewRefund & ProviderRefund)[] {
    return this.refunds.filter((refund) => refund.providerPaymentId === providerPaymentId);
  }

  openOrder({ receipt, amountMinor, currency }: NewOrder): Promise<ProviderOrder> {
    return this.answer(() => {
      const existing = this.acceptsRepeatedReceipts ? undefined : this.ordersByReceipt.get(receipt);
      const order = existing ?? {
        id: newId('order'),
        amountMinor,
        currency,
      };
      this.ordersByReceipt.set(receipt, order);
      return order;
    });
  }

  listOrderPayments(orderId: string): Promise<ProviderPayment[]> {
    return this.answer(() => this.paymentsByOrder.get(orderId) ?? []);
  }

  refund(request: NewRefund): Promise<ProviderRefund> {
    return this.answer(() => {
      const existing = this.refunds.find(({ refundId }) => refundId === request.refundId);
      if (existing !== undefined) {
        return existing;
      }
      const refund = { ...request, id: newId('rfnd'), status: this.refundStatus };
      this.refunds.push(refund);
      return refund;
    });
  }

  private answer<Result>(work: () => Result): Promise<Result> {
    if (this.failures > 0) {
      this.failures -= 1;
      return Promise.reject(new ServiceUnavailableError('Razorpay request failed'));
    }
    return Promise.resolve(work());
  }
}
