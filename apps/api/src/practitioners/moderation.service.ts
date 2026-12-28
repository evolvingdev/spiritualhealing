import { Inject, Injectable } from '@nestjs/common';
import type { UserId } from '@spiritualhealing/domain';
import {
  practitionerModerationResponseSchema,
  type PractitionerModerationResponse,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { ModerationRepository } from './moderation.repository.js';

@Injectable()
export class ModerationService {
  constructor(@Inject(ModerationRepository) private readonly moderation: ModerationRepository) {}

  async setSuspended(
    admin: AuthContext,
    practitionerId: UserId,
    isSuspended: boolean,
    correlationId: string,
  ): Promise<PractitionerModerationResponse> {
    await this.moderation.setSuspended({
      isSuspended,
      actorUserId: admin.userId,
      targetUserId: practitionerId,
      correlationId,
    });
    return practitionerModerationResponseSchema.parse({ userId: practitionerId, isSuspended });
  }
}
