import { Inject, Injectable } from '@nestjs/common';
import {
  practitionerListResponseSchema,
  publicPractitionerSchema,
  publicServiceListSchema,
  type PractitionerListQuery,
  type PractitionerListResponse,
  type PublicPractitioner,
  type PublicServiceList,
} from '@spiritualhealing/shared';
import { NotFoundError } from '../common/errors/app-error.js';
import { DirectoryRepository, type VisiblePractitionerRecord } from './directory.repository.js';
import { ServiceCatalogRepository } from './service-catalog.repository.js';

/** The public side of the practitioners module: finding a practitioner. */
@Injectable()
export class DirectoryService {
  constructor(
    @Inject(DirectoryRepository) private readonly directory: DirectoryRepository,
    @Inject(ServiceCatalogRepository) private readonly catalog: ServiceCatalogRepository,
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

  /** The same answer for hidden, suspended and non-existent practitioners. */
  async require(slug: string): Promise<VisiblePractitionerRecord> {
    const practitioner = await this.directory.findBySlug(slug);
    if (practitioner === null) {
      throw new NotFoundError('No visible practitioner with that address');
    }
    return practitioner;
  }
}
