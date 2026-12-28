import { Module } from '@nestjs/common';
import { PractitionersModule } from '../practitioners/practitioners.module.js';
import { AdminBookingsController } from './admin-bookings.controller.js';
import { AdminBookingsService } from './admin-bookings.service.js';
import { BookingCancellationService } from './booking-cancellation.service.js';
import { BookingScheduleService } from './booking-schedule.service.js';
import { BookingsRepository } from './bookings.repository.js';
import { ClientBookingsController } from './client-bookings.controller.js';
import { ClientBookingsService } from './client-bookings.service.js';
import { HoldExpiryJob } from './hold-expiry.job.js';
import { PractitionerDepartureJob } from './practitioner-departure.job.js';
import { PractitionerBookingsController } from './practitioner-bookings.controller.js';
import { PractitionerBookingsService } from './practitioner-bookings.service.js';
import { SlotsController } from './slots.controller.js';

@Module({
  imports: [PractitionersModule],
  controllers: [
    SlotsController,
    ClientBookingsController,
    PractitionerBookingsController,
    AdminBookingsController,
  ],
  providers: [
    BookingsRepository,
    BookingScheduleService,
    BookingCancellationService,
    ClientBookingsService,
    PractitionerBookingsService,
    AdminBookingsService,
    HoldExpiryJob,
    PractitionerDepartureJob,
  ],
  exports: [BookingsRepository, ClientBookingsService],
})
export class BookingsModule {}
