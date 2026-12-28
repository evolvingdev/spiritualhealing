import { Inject, Injectable } from '@nestjs/common';
import {
  profileResponseSchema,
  type ProfileResponse,
  type UpdateProfileRequest,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { ProfilesRepository } from './profiles.repository.js';

const EMPTY_PROFILE: ProfileResponse = { displayName: null, timeZone: null, locale: null };

@Injectable()
export class ProfilesService {
  constructor(@Inject(ProfilesRepository) private readonly profiles: ProfilesRepository) {}

  /** Someone who has never saved a profile has an empty one, not a missing one. */
  async getProfile(auth: AuthContext): Promise<ProfileResponse> {
    return profileResponseSchema.parse((await this.profiles.find(auth.userId)) ?? EMPTY_PROFILE);
  }

  async updateProfile(auth: AuthContext, changes: UpdateProfileRequest): Promise<ProfileResponse> {
    return profileResponseSchema.parse(await this.profiles.save(auth.userId, changes));
  }
}
