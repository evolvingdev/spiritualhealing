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
} from '@nestjs/common';
import {
  consentListSchema,
  consentPurposeSchema,
  grantConsentRequestSchema,
  type ConsentList,
  type ConsentPurposeDto,
  type GrantConsentRequest,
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
import { ApiContract } from '../common/openapi/api-contract.js';
import { ConsentsService } from './consents.service.js';

@Controller('me/consents')
@RequirePermission('account:manage-consents')
export class ConsentsController {
  constructor(@Inject(ConsentsService) private readonly consents: ConsentsService) {}

  @Get()
  @ApiContract({
    summary: 'See what you have agreed to',
    status: HttpStatus.OK,
    response: consentListSchema,
  })
  listConsents(@CurrentAuth() auth: AuthContext): Promise<ConsentList> {
    return this.consents.list(auth);
  }

  @Put(':purpose')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Agree to one use of your sensitive data',
    body: grantConsentRequestSchema,
    status: HttpStatus.NO_CONTENT,
  })
  async grantConsent(
    @CurrentAuth() auth: AuthContext,
    @Param('purpose', new ZodValidationPipe(consentPurposeSchema)) purpose: ConsentPurposeDto,
    @Body(new ZodValidationPipe(grantConsentRequestSchema)) body: GrantConsentRequest,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.consents.grant(auth, purpose, body, correlationId);
  }

  /** Needs a recent sign-in because it deletes data for good. */
  @Delete(':purpose')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireRecentAuthentication()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Withdraw consent and delete the data stored under it (needs a recent sign-in)',
    status: HttpStatus.NO_CONTENT,
  })
  async withdrawConsent(
    @CurrentAuth() auth: AuthContext,
    @Param('purpose', new ZodValidationPipe(consentPurposeSchema)) purpose: ConsentPurposeDto,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.consents.withdraw(auth, purpose, correlationId);
  }
}
