import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  journalEntryListSchema,
  journalEntrySchema,
  saveJournalEntryRequestSchema,
  trackingPageQuerySchema,
  type JournalEntry,
  type JournalEntryList,
  type SaveJournalEntryRequest,
  type TrackingPageQuery,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { JournalService } from './journal.service.js';

/** The caller's own journal. */
@Controller('tracking/journal')
@RequirePermission('tracking:manage-own')
export class JournalController {
  constructor(@Inject(JournalService) private readonly journal: JournalService) {}

  @Get()
  @ApiContract({
    summary: 'List your journal entries, latest first',
    query: trackingPageQuerySchema,
    status: HttpStatus.OK,
    response: journalEntryListSchema,
  })
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(trackingPageQuerySchema)) query: TrackingPageQuery,
  ): Promise<JournalEntryList> {
    return this.journal.list(auth, query);
  }

  @Post()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Write a journal entry (needs consent)',
    body: saveJournalEntryRequestSchema,
    status: HttpStatus.CREATED,
    response: journalEntrySchema,
  })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(saveJournalEntryRequestSchema)) body: SaveJournalEntryRequest,
  ): Promise<JournalEntry> {
    return this.journal.create(auth, body);
  }

  @Get(':entryId')
  @ApiContract({
    summary: 'Read a journal entry',
    status: HttpStatus.OK,
    response: journalEntrySchema,
  })
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('entryId', new ParseUUIDPipe()) entryId: string,
  ): Promise<JournalEntry> {
    return this.journal.get(auth, entryId);
  }

  @Put(':entryId')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Replace a journal entry',
    body: saveJournalEntryRequestSchema,
    status: HttpStatus.OK,
    response: journalEntrySchema,
  })
  replace(
    @CurrentAuth() auth: AuthContext,
    @Param('entryId', new ParseUUIDPipe()) entryId: string,
    @Body(new ZodValidationPipe(saveJournalEntryRequestSchema)) body: SaveJournalEntryRequest,
  ): Promise<JournalEntry> {
    return this.journal.replace(auth, entryId, body);
  }

  @Delete(':entryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({ summary: 'Delete a journal entry', status: HttpStatus.NO_CONTENT })
  async remove(
    @CurrentAuth() auth: AuthContext,
    @Param('entryId', new ParseUUIDPipe()) entryId: string,
  ): Promise<void> {
    await this.journal.remove(auth, entryId);
  }
}
