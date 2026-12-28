import { Inject, Injectable } from '@nestjs/common';
import { findSlots, type Interval, type ServiceId } from '@spiritualhealing/domain';
import {
  practitionerListResponseSchema,
  publicPractitionerSchema,
  publicServiceListSchema,
  slotsResponseSchema,
  type PractitionerListQuery,
  type PractitionerListResponse,
  type PublicPractitioner,
  type PublicServiceList,
  type SlotsQuery,
  type SlotsResponse,
} from '@spiritualhealing/shared';
import { NotFoundError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { AvailabilityRepository } from './availability.repository.js';
import { DirectoryRepository, type VisiblePractitionerRecord } from './directory.repository.js';
import { ServiceCatalogRepository } from './service-catalog.repository.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** The public side of the practitioners module: finding a practitioner and a free time. */
@Injectable()
export class DirectoryService {
  constructor(
    @Inject(DirectoryRepository) private readonly directory: DirectoryRepository,
    @Inject(ServiceCatalogRepository) private readonly catalog: ServiceCatalogRepository,
    @Inject(AvailabilityRepository) private readonly availability: AvailabilityRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list({ cursor, limit }: PractitionerListQuery): Promise<PractitionerListResponse> {
    // One more than asked for shows whether there is another page.
    const found = await this.directory.list(limit + 1, cursor);
    const items = found.slice(0, limit);
    return practitionerListResponseSchema.parse({
      items,
      nextCursor: found.length > limit ? items.at(-1)?.slug : null,
    });
  }

  async getPractitioner(slug: string): Promise<PublicPractitioner> {
    const { displayName, headline, bio, languages, specialities, timeZone } =
      await this.require(slug);
    return publicPractitionerSchema.parse({
      slug,
      displayName,
      headline,
      bio,
      languages,
      specialities,
      timeZone,
    });
  }

  async listServices(slug: string): Promise<PublicServiceList> {
    const { userId } = await this.require(slug);
    const services = await this.catalog.listActive(userId);
    return publicServiceListSchema.parse({
      items: services.map(({ id, title, description, durationMinutes, priceMinor, currency }) => ({
        id,
        title,
        description,
        durationMinutes,
        priceMinor,
        currency,
      })),
    });
  }

  async findSlots(
    slug: string,
    serviceId: ServiceId,
    { from, to }: SlotsQuery,
  ): Promise<SlotsResponse> {
    const practitioner = await this.require(slug);
    const range: Interval = { startsAt: new Date(from), endsAt: new Date(to) };
    const [services, weeklyHours, exceptions] = await Promise.all([
      this.catalog.listActive(practitioner.userId),
      this.availability.findWeeklyHours(practitioner.userId),
      // A session starting at the very end of the range still has to end, with its buffer.
      this.availability.findExceptionsWithin(practitioner.userId, {
        startsAt: range.startsAt,
        endsAt: new Date(range.endsAt.getTime() + MILLISECONDS_PER_DAY),
      }),
    ]);
    const service = services.find(({ id }) => id === serviceId);
    if (service === undefined) {
      throw new NotFoundError('No such active service for this practitioner');
    }
    const slots = findSlots(
      {
        timeZone: practitioner.timeZone,
        weeklyHours,
        extraHours: exceptions.filter(({ kind }) => kind === 'extra_hours'),
        unavailable: exceptions.filter(({ kind }) => kind === 'time_off'),
      },
      service,
      range,
      this.clock.now(),
    );
    return slotsResponseSchema.parse({
      timeZone: practitioner.timeZone,
      slots: slots.map(({ startsAt, endsAt }) => ({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      })),
    });
  }

  /** The same answer for hidden, suspended and non-existent practitioners. */
  private async require(slug: string): Promise<VisiblePractitionerRecord> {
    const practitioner = await this.directory.findBySlug(slug);
    if (practitioner === null) {
      throw new NotFoundError('No visible practitioner with that address');
    }
    return practitioner;
  }
}
