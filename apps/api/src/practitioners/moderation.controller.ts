import { Controller, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { parseUserId, type UserId } from '@spiritualhealing/domain';
import {
  practitionerModerationResponseSchema,
  type PractitionerModerationResponse,
} from '@spiritualhealing/shared';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { CorrelationId } from '../common/http/correlation-id.decorator.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { ModerationService } from './moderation.service.js';

/** Admins hide a practitioner from clients, or show them again. Every change is audited. */
@Controller('admin/practitioners/:userId')
@RequirePermission('practitioners:moderate')
export class ModerationController {
  constructor(@Inject(ModerationService) private readonly moderation: ModerationService) {}

  @Post('suspend')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Hide a practitioner from clients',
    status: HttpStatus.OK,
    response: practitionerModerationResponseSchema,
  })
  suspend(
    @CurrentAuth() admin: AuthContext,
    @Param('userId', new ParseIdPipe(parseUserId)) userId: UserId,
    @CorrelationId() correlationId: string,
  ): Promise<PractitionerModerationResponse> {
    return this.moderation.setSuspended(admin, userId, true, correlationId);
  }

  @Post('reinstate')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Let clients see a practitioner again',
    status: HttpStatus.OK,
    response: practitionerModerationResponseSchema,
  })
  reinstate(
    @CurrentAuth() admin: AuthContext,
    @Param('userId', new ParseIdPipe(parseUserId)) userId: UserId,
    @CorrelationId() correlationId: string,
  ): Promise<PractitionerModerationResponse> {
    return this.moderation.setSuspended(admin, userId, false, correlationId);
  }
}
