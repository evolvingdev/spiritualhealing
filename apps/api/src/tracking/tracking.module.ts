import { Inject, Module, type OnModuleInit } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { ConsentsModule } from '../consents/consents.module.js';
import { ConsentsService } from '../consents/consents.service.js';
import { JournalController } from './journal.controller.js';
import { JournalService } from './journal.service.js';
import { MoodController } from './mood.controller.js';
import { MoodService } from './mood.service.js';
import { PracticesController } from './practices.controller.js';
import { PracticesService } from './practices.service.js';
import { TrackingContentService } from './tracking-content.service.js';
import { TrackingRepository } from './tracking.repository.js';

@Module({
  imports: [AccountsModule, ConsentsModule],
  controllers: [MoodController, PracticesController, JournalController],
  providers: [
    TrackingRepository,
    TrackingContentService,
    MoodService,
    PracticesService,
    JournalService,
  ],
  exports: [TrackingContentService],
})
export class TrackingModule implements OnModuleInit {
  constructor(
    @Inject(ConsentsService) private readonly consents: ConsentsService,
    @Inject(TrackingRepository) private readonly tracking: TrackingRepository,
  ) {}

  onModuleInit(): void {
    this.consents.registerEraser('self_tracking', (tx, userId) =>
      this.tracking.eraseAll(tx, userId),
    );
  }
}
