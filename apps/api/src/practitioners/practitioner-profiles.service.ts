import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { PUBLISHED_PROFILE_CONSTRAINT } from '@spiritualhealing/db';
import {
  buildPractitionerSlug,
  findMissingForPublication,
  type PublicationRequirement,
  type UserId,
} from '@spiritualhealing/domain';
import {
  practitionerProfileResponseSchema,
  type PractitionerProfileResponse,
  type SavePractitionerProfileRequest,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError, PractitionerProfileIncompleteError } from '../common/errors/app-error.js';
import { violatesConstraint } from '../database/postgres-error.js';
import {
  PractitionerProfilesRepository,
  type PractitionerProfileRecord,
} from './practitioner-profiles.repository.js';

const SLUG_SUFFIX_LENGTH = 6;
/** No vowels, so a suffix never spells a word, and no characters that look alike. */
const SLUG_SUFFIX_ALPHABET = 'bcdfghjkmnpqrstvwxz23456789';

@Injectable()
export class PractitionerProfilesService {
  constructor(
    @Inject(PractitionerProfilesRepository)
    private readonly profiles: PractitionerProfilesRepository,
  ) {}

  async getOwnProfile(auth: AuthContext): Promise<PractitionerProfileResponse> {
    return describe(await this.require(auth.userId));
  }

  async saveOwnProfile(
    auth: AuthContext,
    profile: SavePractitionerProfileRequest,
  ): Promise<PractitionerProfileResponse> {
    const newSlug = buildPractitionerSlug(profile.displayName, randomSlugSuffix());
    try {
      await this.profiles.save(auth.userId, newSlug, profile);
    } catch (error) {
      if (violatesConstraint(error, PUBLISHED_PROFILE_CONSTRAINT)) {
        throw new PractitionerProfileIncompleteError('A published profile needs a meeting link');
      }
      throw error;
    }
    return this.getOwnProfile(auth);
  }

  async publish(auth: AuthContext): Promise<PractitionerProfileResponse> {
    const missing = findMissing(await this.require(auth.userId));
    if (missing.length > 0) {
      throw new PractitionerProfileIncompleteError(`Cannot publish without: ${missing.join(', ')}`);
    }
    await this.profiles.setStatus(auth.userId, 'published');
    return this.getOwnProfile(auth);
  }

  async unpublish(auth: AuthContext): Promise<PractitionerProfileResponse> {
    await this.profiles.setStatus(auth.userId, 'draft');
    return this.getOwnProfile(auth);
  }

  private async require(userId: UserId): Promise<PractitionerProfileRecord> {
    const profile = await this.profiles.find(userId);
    if (profile === null) {
      throw new NotFoundError('The practitioner has no profile yet');
    }
    return profile;
  }
}

function findMissing({
  meetingUrl,
  activeServiceCount,
  hasAvailability,
}: PractitionerProfileRecord): PublicationRequirement[] {
  return findMissingForPublication({
    hasMeetingUrl: meetingUrl !== null,
    activeServiceCount,
    hasAvailability,
  });
}

function describe(record: PractitionerProfileRecord): PractitionerProfileResponse {
  const { suspendedAt, activeServiceCount, hasAvailability, ...profile } = record;
  return practitionerProfileResponseSchema.parse({
    ...profile,
    isSuspended: suspendedAt !== null,
    missingForPublication: findMissing({ ...record, activeServiceCount, hasAvailability }),
  });
}

function randomSlugSuffix(): string {
  return Array.from({ length: SLUG_SUFFIX_LENGTH }, () =>
    SLUG_SUFFIX_ALPHABET.charAt(randomInt(SLUG_SUFFIX_ALPHABET.length)),
  ).join('');
}
