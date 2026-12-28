import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { ConsentsModule } from '../consents/consents.module.js';
import { SessionRecordsController } from './session-records.controller.js';
import { SessionRecordsRepository } from './session-records.repository.js';
import { SessionRecordsService } from './session-records.service.js';

@Module({
  imports: [BookingsModule, ConsentsModule],
  controllers: [SessionRecordsController],
  providers: [SessionRecordsService, SessionRecordsRepository],
})
export class SessionRecordsModule {}
