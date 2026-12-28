import { Body, Controller, Get, HttpStatus, Inject, Patch } from '@nestjs/common';
import {
  profileResponseSchema,
  updateProfileRequestSchema,
  type ProfileResponse,
  type UpdateProfileRequest,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { ProfilesService } from './profiles.service.js';

/** The caller's own profile. Like every `/me` route, it takes no user ID from the request. */
@Controller('me/profile')
@RequirePermission('account:manage-profile')
export class ProfilesController {
  constructor(@Inject(ProfilesService) private readonly profiles: ProfilesService) {}

  @Get()
  @ApiContract({
    summary: 'Read your profile',
    status: HttpStatus.OK,
    response: profileResponseSchema,
  })
  getProfile(@CurrentAuth() auth: AuthContext): Promise<ProfileResponse> {
    return this.profiles.getProfile(auth);
  }

  @Patch()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Change your display name, time zone or language',
    body: updateProfileRequestSchema,
    status: HttpStatus.OK,
    response: profileResponseSchema,
  })
  updateProfile(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(updateProfileRequestSchema)) body: UpdateProfileRequest,
  ): Promise<ProfileResponse> {
    return this.profiles.updateProfile(auth, body);
  }
}
