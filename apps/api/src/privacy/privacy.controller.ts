import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Query,
} from '@nestjs/common';
import {
  exportPageQuerySchema,
  exportPageSchema,
  exportSectionSchema,
  type ExportPage,
  type ExportPageQuery,
  type ExportSection,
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
import { AccountDeletionService } from './account-deletion.service.js';
import { DataExportService } from './data-export.service.js';

/** A person's rights over their own data. Open to those who have not accepted the current terms. */
@Controller('me')
@RequirePermission('account:exercise-rights')
export class PrivacyController {
  constructor(
    @Inject(DataExportService) private readonly dataExport: DataExportService,
    @Inject(AccountDeletionService) private readonly accountDeletion: AccountDeletionService,
  ) {}

  @Get('data-export/:section')
  @RequireRecentAuthentication()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.export)
  @ApiContract({
    summary: 'Download what we hold about you, one section at a time (needs a recent sign-in)',
    query: exportPageQuerySchema,
    status: HttpStatus.OK,
    response: exportPageSchema,
  })
  exportData(
    @CurrentAuth() auth: AuthContext,
    @Param('section', new ZodValidationPipe(exportSectionSchema)) section: ExportSection,
    @Query(new ZodValidationPipe(exportPageQuerySchema)) query: ExportPageQuery,
    @CorrelationId() correlationId: string,
  ): Promise<ExportPage> {
    return this.dataExport.read(auth, section, query, correlationId);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireRecentAuthentication()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.sensitive)
  @ApiContract({
    summary: 'Delete your account and your data, for good (needs a recent sign-in)',
    status: HttpStatus.NO_CONTENT,
  })
  async deleteAccount(
    @CurrentAuth() auth: AuthContext,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.accountDeletion.deleteOwnAccount(auth, correlationId);
  }
}
