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
  createPracticeLogRequestSchema,
  practiceListSchema,
  practiceLogListSchema,
  practiceLogSchema,
  practiceSchema,
  practiceSummarySchema,
  savePracticeRequestSchema,
  trackingPageQuerySchema,
  type CreatePracticeLogRequest,
  type Practice,
  type PracticeList,
  type PracticeLog,
  type PracticeLogList,
  type PracticeSummary,
  type SavePracticeRequest,
  type TrackingPageQuery,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { PracticesService } from './practices.service.js';

/** The caller's own practices and sessions. */
@Controller('tracking/practices')
@RequirePermission('tracking:manage-own')
export class PracticesController {
  constructor(@Inject(PracticesService) private readonly practices: PracticesService) {}

  @Get()
  @ApiContract({
    summary: 'List your practices',
    status: HttpStatus.OK,
    response: practiceListSchema,
  })
  list(@CurrentAuth() auth: AuthContext): Promise<PracticeList> {
    return this.practices.list(auth);
  }

  @Get('summary')
  @ApiContract({
    summary: 'Read your streaks and totals',
    status: HttpStatus.OK,
    response: practiceSummarySchema,
  })
  summarize(@CurrentAuth() auth: AuthContext): Promise<PracticeSummary> {
    return this.practices.summarize(auth);
  }

  @Post()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Start tracking a practice (needs consent)',
    body: savePracticeRequestSchema,
    status: HttpStatus.CREATED,
    response: practiceSchema,
  })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(savePracticeRequestSchema)) body: SavePracticeRequest,
  ): Promise<Practice> {
    return this.practices.create(auth, body);
  }

  @Put(':practiceId')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Replace a practice, or switch it off',
    body: savePracticeRequestSchema,
    status: HttpStatus.OK,
    response: practiceSchema,
  })
  replace(
    @CurrentAuth() auth: AuthContext,
    @Param('practiceId', new ParseUUIDPipe()) practiceId: string,
    @Body(new ZodValidationPipe(savePracticeRequestSchema)) body: SavePracticeRequest,
  ): Promise<Practice> {
    return this.practices.replace(auth, practiceId, body);
  }

  @Delete(':practiceId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Delete a practice and all its sessions',
    status: HttpStatus.NO_CONTENT,
  })
  async remove(
    @CurrentAuth() auth: AuthContext,
    @Param('practiceId', new ParseUUIDPipe()) practiceId: string,
  ): Promise<void> {
    await this.practices.remove(auth, practiceId);
  }

  @Get(':practiceId/logs')
  @ApiContract({
    summary: 'List the sessions of a practice, latest first',
    query: trackingPageQuerySchema,
    status: HttpStatus.OK,
    response: practiceLogListSchema,
  })
  listLogs(
    @CurrentAuth() auth: AuthContext,
    @Param('practiceId', new ParseUUIDPipe()) practiceId: string,
    @Query(new ZodValidationPipe(trackingPageQuerySchema)) query: TrackingPageQuery,
  ): Promise<PracticeLogList> {
    return this.practices.listLogs(auth, practiceId, query);
  }

  @Post(':practiceId/logs')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Record a session (needs consent)',
    body: createPracticeLogRequestSchema,
    status: HttpStatus.CREATED,
    response: practiceLogSchema,
  })
  addLog(
    @CurrentAuth() auth: AuthContext,
    @Param('practiceId', new ParseUUIDPipe()) practiceId: string,
    @Body(new ZodValidationPipe(createPracticeLogRequestSchema)) body: CreatePracticeLogRequest,
  ): Promise<PracticeLog> {
    return this.practices.addLog(auth, practiceId, body);
  }

  @Delete(':practiceId/logs/:logId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({ summary: 'Delete a session', status: HttpStatus.NO_CONTENT })
  async removeLog(
    @CurrentAuth() auth: AuthContext,
    @Param('practiceId', new ParseUUIDPipe()) practiceId: string,
    @Param('logId', new ParseUUIDPipe()) logId: string,
  ): Promise<void> {
    await this.practices.removeLog(auth, practiceId, logId);
  }
}
