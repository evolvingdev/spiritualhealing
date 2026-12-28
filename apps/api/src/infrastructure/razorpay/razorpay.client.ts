import { Inject, Injectable } from '@nestjs/common';
import type { ProviderPayment } from '@spiritualhealing/domain';
import { z } from 'zod';
import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import type {
  NewOrder,
  NewRefund,
  PaymentProvider,
  ProviderOrder,
  ProviderRefund,
} from './payment-provider.js';

const BASE_URL = 'https://api.razorpay.com/v1';
const REQUEST_TIMEOUT_MS = 5_000;
const HTTP_BAD_REQUEST = 400;
const MAX_REFUNDS_LISTED = 100;

const orderSchema = z.object({
  id: z.string().min(1),
  amount: z.number().int(),
  currency: z.string(),
  receipt: z.string().nullable(),
});
const paymentSchema = z.object({
  id: z.string().min(1),
  order_id: z.string().nullable(),
  amount: z.number().int(),
  currency: z.string(),
  status: z.string(),
});
const refundSchema = z.object({
  id: z.string().min(1),
  receipt: z.string().nullish(),
  status: z.enum(['pending', 'processed', 'failed']),
});
const collectionOf = <Item extends z.ZodType>(item: Item) => z.object({ items: z.array(item) });

/** Carries the status only: Razorpay's error text can quote the payment it is about. */
class RazorpayRequestError extends Error {
  constructor(readonly status: number) {
    super(`Razorpay responded ${status}`);
  }
}

/** HTTP adapter for the Razorpay API. A fixed host, a timeout, and every response checked. */
@Injectable()
export class RazorpayClient implements PaymentProvider {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async openOrder(order: NewOrder): Promise<ProviderOrder> {
    const existing = await this.findOrder(order.receipt);
    if (existing !== null) {
      return existing;
    }
    const { receipt, amountMinor, currency } = order;
    try {
      const created = await this.request('POST', '/orders', {
        body: { receipt, amount: amountMinor, currency },
      });
      return toOrder(parse(orderSchema, created));
    } catch (error) {
      // A simultaneous request may have just created it: Razorpay refuses a repeated receipt.
      if (error instanceof RazorpayRequestError && error.status === HTTP_BAD_REQUEST) {
        const winner = await this.findOrder(receipt);
        if (winner !== null) {
          return winner;
        }
      }
      throw unavailable(error);
    }
  }

  async listOrderPayments(orderId: string): Promise<ProviderPayment[]> {
    const response = await this.requestOrFail(
      'GET',
      `/orders/${encodeURIComponent(orderId)}/payments`,
    );
    return parse(collectionOf(paymentSchema), response).items.map((payment) => ({
      id: payment.id,
      orderId: payment.order_id,
      amountMinor: payment.amount,
      currency: payment.currency,
      status: payment.status,
    }));
  }

  async refund({ providerPaymentId, refundId, amountMinor }: NewRefund): Promise<ProviderRefund> {
    const path = `/payments/${encodeURIComponent(providerPaymentId)}`;
    const listed = await this.requestOrFail(
      'GET',
      `${path}/refunds?count=${String(MAX_REFUNDS_LISTED)}`,
    );
    const existing = parse(collectionOf(refundSchema), listed).items.find(
      ({ receipt }) => receipt === refundId,
    );
    if (existing !== undefined) {
      return { id: existing.id, status: existing.status };
    }
    const created = await this.requestOrFail('POST', `${path}/refund`, {
      body: { amount: amountMinor, speed: 'normal', receipt: refundId },
      headers: { 'X-Refund-Idempotency': refundId },
    });
    const { id, status } = parse(refundSchema, created);
    return { id, status };
  }

  private async findOrder(receipt: string): Promise<ProviderOrder | null> {
    const response = await this.requestOrFail(
      'GET',
      `/orders?receipt=${encodeURIComponent(receipt)}`,
    );
    const order = parse(collectionOf(orderSchema), response).items.find(
      (candidate) => candidate.receipt === receipt,
    );
    return order === undefined ? null : toOrder(order);
  }

  private async requestOrFail(...args: Parameters<RazorpayClient['request']>): Promise<unknown> {
    try {
      return await this.request(...args);
    } catch (error) {
      throw unavailable(error);
    }
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    options: {
      readonly body?: Readonly<Record<string, string | number>>;
      readonly headers?: Readonly<Record<string, string>>;
    } = {},
  ): Promise<unknown> {
    const { payments } = this.config;
    if (payments === null) {
      throw new ServiceUnavailableError('Payments are not configured');
    }
    const credentials = Buffer.from(`${payments.keyId}:${payments.keySecret}`).toString('base64');
    const response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${credentials}`,
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...options.headers,
      },
      body: options.body === undefined ? null : JSON.stringify(options.body),
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new RazorpayRequestError(response.status);
    }
    return response.json();
  }
}

function toOrder({ id, amount, currency }: z.infer<typeof orderSchema>): ProviderOrder {
  return { id, amountMinor: amount, currency };
}

function parse<Output>(schema: z.ZodType<Output>, response: unknown): Output {
  const parsed = schema.safeParse(response);
  if (!parsed.success) {
    throw new ServiceUnavailableError('Unexpected Razorpay response', { cause: parsed.error });
  }
  return parsed.data;
}

function unavailable(error: unknown): Error {
  return error instanceof ServiceUnavailableError
    ? error
    : new ServiceUnavailableError('Razorpay request failed', { cause: error });
}
