import { Inject, Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountDeletionBlockedError } from '../common/errors/app-error.js';
import { AccountDeletionRepository } from './account-deletion.repository.js';

@Injectable()
export class AccountDeletionService {
  constructor(
    @Inject(AccountDeletionRepository) private readonly accounts: AccountDeletionRepository,
  ) {}

  /** An admin gives up the role first (by runbook), so the last admin cannot vanish by accident. */
  async deleteOwnAccount(auth: AuthContext, correlationId: string): Promise<void> {
    if (auth.roles.includes('admin')) {
      throw new AccountDeletionBlockedError('admin_role');
    }
    await this.accounts.delete(auth.userId, {
      action: 'account.deleted',
      actorUserId: auth.userId,
      targetUserId: auth.userId,
      correlationId,
    });
  }
}
