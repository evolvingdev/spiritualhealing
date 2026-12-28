import { Body, Controller, Get, HttpStatus, Inject, Param, Put } from '@nestjs/common';
import { parseBookingId, type BookingId } from '@spiritualhealing/domain';
import {
  saveIntakeRequestSchema,
  saveNotesRequestSchema,
  sessionRecordSchema,
  type SaveSessionRecordRequest,
  type SessionRecord,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { CorrelationId } from '../common/http/correlation-id.decorator.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { SessionRecordsService } from './session-records.service.js';

/** Special-category content: only ever in request and response bodies, never in a URL or a log. */
@Controller()
export class SessionRecordsController {
  constructor(@Inject(SessionRecordsService) private readonly records: SessionRecordsService) {}

  @Get('bookings/:bookingId/intake')
  @RequirePermission('bookings:manage-own')
  @ApiContract({
    summary: 'Read what you told your practitioner before the session',
    status: HttpStatus.OK,
    response: sessionRecordSchema,
  })
  getOwnIntake(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
  ): Promise<SessionRecord> {
    return this.records.getOwnIntake(auth, bookingId);
  }

  @Put('bookings/:bookingId/intake')
  @RequirePermission('bookings:manage-own')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Tell your practitioner something before the session (needs consent)',
    body: saveIntakeRequestSchema,
    status: HttpStatus.OK,
    response: sessionRecordSchema,
  })
  saveOwnIntake(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @Body(new ZodValidationPipe(saveIntakeRequestSchema)) body: SaveSessionRecordRequest,
  ): Promise<SessionRecord> {
    return this.records.saveOwnIntake(auth, bookingId, body);
  }

  @Get('practitioner/bookings/:bookingId/intake')
  @RequirePermission('practice:manage-own')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Read what your client wrote before the session (audited)',
    status: HttpStatus.OK,
    response: sessionRecordSchema,
  })
  getClientIntake(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @CorrelationId() correlationId: string,
  ): Promise<SessionRecord> {
    return this.records.getClientIntake(auth, bookingId, correlationId);
  }

  @Get('practitioner/bookings/:bookingId/notes')
  @RequirePermission('practice:manage-own')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Read your private notes on a session (audited)',
    status: HttpStatus.OK,
    response: sessionRecordSchema,
  })
  getNotes(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @CorrelationId() correlationId: string,
  ): Promise<SessionRecord> {
    return this.records.getNotes(auth, bookingId, correlationId);
  }

  @Put('practitioner/bookings/:bookingId/notes')
  @RequirePermission('practice:manage-own')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Save your private notes on a session (needs the client’s consent; audited)',
    body: saveNotesRequestSchema,
    status: HttpStatus.OK,
    response: sessionRecordSchema,
  })
  saveNotes(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @Body(new ZodValidationPipe(saveNotesRequestSchema)) body: SaveSessionRecordRequest,
    @CorrelationId() correlationId: string,
  ): Promise<SessionRecord> {
    return this.records.saveNotes(auth, bookingId, body, correlationId);
  }
}
