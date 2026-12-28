import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import {
  calendarDateSchema,
  moodCheckinSchema,
  moodEntryListSchema,
  moodEntrySchema,
  moodRangeQuerySchema,
  type MoodCheckin,
  type MoodEntry,
  type MoodEntryList,
  type MoodRangeQuery,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { MoodService } from './mood.service.js';

/** The caller's own check-ins. No route shows them to anyone else, practitioners and admins included. */
@Controller('tracking/mood')
@RequirePermission('tracking:manage-own')
export class MoodController {
  constructor(@Inject(MoodService) private readonly mood: MoodService) {}

  @Get()
  @ApiContract({
    summary: 'Read your check-ins for up to 31 days',
    query: moodRangeQuerySchema,
    status: HttpStatus.OK,
    response: moodEntryListSchema,
  })
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(moodRangeQuerySchema)) query: MoodRangeQuery,
  ): Promise<MoodEntryList> {
    return this.mood.list(auth, query);
  }

  @Put(':date')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Save the check-in for a day (needs consent)',
    body: moodCheckinSchema,
    status: HttpStatus.OK,
    response: moodEntrySchema,
  })
  save(
    @CurrentAuth() auth: AuthContext,
    @Param('date', new ZodValidationPipe(calendarDateSchema)) date: string,
    @Body(new ZodValidationPipe(moodCheckinSchema)) body: MoodCheckin,
  ): Promise<MoodEntry> {
    return this.mood.save(auth, date, body);
  }

  @Delete(':date')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({ summary: 'Delete the check-in for a day', status: HttpStatus.NO_CONTENT })
  async remove(
    @CurrentAuth() auth: AuthContext,
    @Param('date', new ZodValidationPipe(calendarDateSchema)) date: string,
  ): Promise<void> {
    await this.mood.remove(auth, date);
  }
}
