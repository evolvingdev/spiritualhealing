import { Module } from '@nestjs/common';
import { TrackingModule } from '../tracking/tracking.module.js';
import { AccountDeletionRepository } from './account-deletion.repository.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { DataExportRepository } from './data-export.repository.js';
import { DataExportService } from './data-export.service.js';
import { PrivacyController } from './privacy.controller.js';
import { RetentionJob } from './retention.job.js';

@Module({
  imports: [TrackingModule],
  controllers: [PrivacyController],
  providers: [
    DataExportService,
    DataExportRepository,
    AccountDeletionService,
    AccountDeletionRepository,
    RetentionJob,
  ],
})
export class PrivacyModule {}
