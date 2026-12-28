import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import {
  AuthenticationError,
  ServiceUnavailableError,
  ValidationError,
} from '../common/errors/app-error.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import { isValidWebhookSignature } from '../infrastructure/razorpay/razorpay-signatures.js';
import { PaymentStore, type ProviderReference } from './payment-store.js';
import { paymentSyncJob } from './payment-sync.service.js';

const eventIdSchema = z.string().regex(/^[\w-]{1,100}$/);

/** Only what says which payment to look at. Everything else in the event is ignored. */
const eventSchema = z.object({
  event: z.string().min(1).max(100),
  payload: z.object({
    payment: z
      .object({ entity: z.object({ id: z.string(), order_id: z.string().nullish() }) })
      .optional(),
    order: z.object({ entity: z.object({ id: z.string() }) }).optional(),
    refund: z.object({ entity: z.object({ payment_id: z.string() }) }).optional(),
  }),
});

export interface WebhookDelivery {
  readonly rawBody: Buffer | undefined;
  readonly body: unknown;
  readonly signature: string | undefined;
  readonly eventId: string | undefined;
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(JobQueue) private readonly jobs: JobQueue,
  ) {}

  /** Checks the signature before anything else, then only notes which payment to look up. */
  async accept({ rawBody, body, signature, eventId }: WebhookDelivery): Promise<void> {
    const { payments: config } = this.config;
    if (config === null) {
      throw new ServiceUnavailableError('Payments are not configured');
    }
    if (
      rawBody === undefined ||
      signature === undefined ||
      !isValidWebhookSignature(rawBody, signature, config.webhookSecret)
    ) {
      throw new AuthenticationError('invalid_webhook_signature');
    }
    const id = eventIdSchema.safeParse(eventId);
    const event = eventSchema.safeParse(body);
    if (!id.success || !event.success) {
      throw new ValidationError('Unexpected webhook event');
    }
    const { event: eventType, payload } = event.data;
    const reference: ProviderReference = {
      orderId: payload.payment?.entity.order_id ?? payload.order?.entity.id,
      paymentId: payload.payment?.entity.id ?? payload.refund?.entity.payment_id,
    };
    await this.bookings.inTransaction(async (store) => {
      const payments = new PaymentStore(store.executor);
      if (!(await payments.acceptWebhookEvent(id.data, eventType))) {
        return;
      }
      const payment = await payments.findByProviderReference(reference);
      if (payment === null) {
        this.logger.warn(
          { event: 'payments.unknown_payment', eventId: id.data, eventType },
          'Razorpay reported a payment we have no record of',
        );
        return;
      }
      await this.jobs.enqueue(store.executor, paymentSyncJob, { paymentId: payment.id });
    });
  }
}
