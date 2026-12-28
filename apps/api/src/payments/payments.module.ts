import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { CheckoutController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { PaymentSyncService } from './payment-sync.service.js';
import { PayoutsController } from './payouts.controller.js';
import { PayoutsRepository } from './payouts.repository.js';
import { PayoutsService } from './payouts.service.js';
import { ReconciliationJob } from './reconciliation.job.js';
import { RefundsService } from './refunds.service.js';
import { SettlementService } from './settlement.service.js';
import { WebhooksController } from './webhooks.controller.js';
import { WebhooksService } from './webhooks.service.js';

@Module({
  imports: [BookingsModule],
  controllers: [CheckoutController, WebhooksController, PayoutsController],
  providers: [
    CheckoutService,
    WebhooksService,
    PaymentSyncService,
    RefundsService,
    SettlementService,
    ReconciliationJob,
    PayoutsService,
    PayoutsRepository,
  ],
})
export class PaymentsModule {}
