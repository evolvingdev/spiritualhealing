import { Controller, Get, HttpStatus, Inject, Param, Query } from '@nestjs/common';
import { parseServiceId, type ServiceId } from '@spiritualhealing/domain';
import {
  practitionerSlugSchema,
  slotsQuerySchema,
  slotsResponseSchema,
  type SlotsQuery,
  type SlotsResponse,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { Public } from '../auth/decorators.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { BookingScheduleService } from './booking-schedule.service.js';

/** Public, like the rest of the directory: it shows free times, never who booked the others. */
@Public()
@Controller('practitioners/:slug/services/:serviceId/slots')
export class SlotsController {
  constructor(@Inject(BookingScheduleService) private readonly schedule: BookingScheduleService) {}

  @Get()
  @ApiContract({
    summary: 'Find free times for a service',
    query: slotsQuerySchema,
    status: HttpStatus.OK,
    response: slotsResponseSchema,
  })
  listSlots(
    @Param('slug', new ZodValidationPipe(practitionerSlugSchema)) slug: string,
    @Param('serviceId', new ParseIdPipe(parseServiceId)) serviceId: ServiceId,
    @Query(new ZodValidationPipe(slotsQuerySchema)) query: SlotsQuery,
  ): Promise<SlotsResponse> {
    return this.schedule.listSlots(slug, serviceId, query);
  }
}
