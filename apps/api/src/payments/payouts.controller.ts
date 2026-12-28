import { Body, Controller, Get, HttpStatus, Inject, Post, Query } from '@nestjs/common';
import {
  earningsResponseSchema,
  ledgerPageQuerySchema,
  payoutsDueQuerySchema,
  payoutsDueResponseSchema,
  payoutSchema,
  recordPayoutRequestSchema,
  type EarningsResponse,
  type LedgerPageQuery,
  type PayoutResponse,
  type PayoutsDueQuery,
  type PayoutsDueResponse,
  type RecordPayoutRequest,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import {
  AccountRateLimit,
  CurrentAuth,
  RequirePermission,
  RequireRecentAuthentication,
} from '../auth/decorators.js';
import { CorrelationId } from '../common/http/correlation-id.decorator.js';
import { IdempotencyKey } from '../common/http/idempotency-key.decorator.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { PayoutsService } from './payouts.service.js';

@Controller()
export class PayoutsController {
  constructor(@Inject(PayoutsService) private readonly payouts: PayoutsService) {}

  @Get('practitioner/earnings')
  @RequirePermission('practice:manage-own')
  @ApiContract({
    summary: 'Read your balance and what made it up',
    query: ledgerPageQuerySchema,
    status: HttpStatus.OK,
    response: earningsResponseSchema,
  })
  getEarnings(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(ledgerPageQuerySchema)) query: LedgerPageQuery,
  ): Promise<EarningsResponse> {
    return this.payouts.getEarnings(auth, query);
  }

  @Get('admin/payouts/due')
  @RequirePermission('payouts:manage')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'List practitioners who are owed money (audited)',
    query: payoutsDueQuerySchema,
    status: HttpStatus.OK,
    response: payoutsDueResponseSchema,
  })
  listDue(
    @CurrentAuth() admin: AuthContext,
    @Query(new ZodValidationPipe(payoutsDueQuerySchema)) query: PayoutsDueQuery,
    @CorrelationId() correlationId: string,
  ): Promise<PayoutsDueResponse> {
    return this.payouts.listDue(admin, query, correlationId);
  }

  @Post('admin/payouts')
  @RequirePermission('payouts:manage')
  @RequireRecentAuthentication()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Record a bank transfer already made to a practitioner (audited)',
    body: recordPayoutRequestSchema,
    requiresIdempotencyKey: true,
    status: HttpStatus.CREATED,
    response: payoutSchema,
  })
  recordPayout(
    @CurrentAuth() admin: AuthContext,
    @Body(new ZodValidationPipe(recordPayoutRequestSchema)) body: RecordPayoutRequest,
    @IdempotencyKey() idempotencyKey: string,
    @CorrelationId() correlationId: string,
  ): Promise<PayoutResponse> {
    return this.payouts.record(admin, body, idempotencyKey, correlationId);
  }
}
