import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Put } from '@nestjs/common';
import {
  practitionerProfileResponseSchema,
  savePractitionerProfileRequestSchema,
  type PractitionerProfileResponse,
  type SavePractitionerProfileRequest,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { PractitionerProfilesService } from './practitioner-profiles.service.js';

/** The calling practitioner's own profile. No route here takes a practitioner's ID. */
@Controller('practitioner/profile')
@RequirePermission('practice:manage-own')
export class PractitionerProfilesController {
  constructor(
    @Inject(PractitionerProfilesService) private readonly profiles: PractitionerProfilesService,
  ) {}

  @Get()
  @ApiContract({
    summary: 'Read your practitioner profile',
    status: HttpStatus.OK,
    response: practitionerProfileResponseSchema,
  })
  getProfile(@CurrentAuth() auth: AuthContext): Promise<PractitionerProfileResponse> {
    return this.profiles.getOwnProfile(auth);
  }

  @Put()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Create or replace your practitioner profile',
    body: savePractitionerProfileRequestSchema,
    status: HttpStatus.OK,
    response: practitionerProfileResponseSchema,
  })
  saveProfile(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(savePractitionerProfileRequestSchema))
    body: SavePractitionerProfileRequest,
  ): Promise<PractitionerProfileResponse> {
    return this.profiles.saveOwnProfile(auth, body);
  }

  @Post('publish')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Make your profile visible to clients',
    status: HttpStatus.OK,
    response: practitionerProfileResponseSchema,
  })
  publish(@CurrentAuth() auth: AuthContext): Promise<PractitionerProfileResponse> {
    return this.profiles.publish(auth);
  }

  @Post('unpublish')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Hide your profile from clients',
    status: HttpStatus.OK,
    response: practitionerProfileResponseSchema,
  })
  unpublish(@CurrentAuth() auth: AuthContext): Promise<PractitionerProfileResponse> {
    return this.profiles.unpublish(auth);
  }
}
