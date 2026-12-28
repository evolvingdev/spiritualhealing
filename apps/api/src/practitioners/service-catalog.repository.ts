import { Inject, Injectable } from '@nestjs/common';
import { practitionerServices, type Database } from '@spiritualhealing/db';
import type { ServiceId, UserId } from '@spiritualhealing/domain';
import type { CreateServiceRequest, UpdateServiceRequest } from '@spiritualhealing/shared';
import { and, asc, count, eq } from 'drizzle-orm';
import { LimitReachedError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';
import { lockPractitionerProfile } from './lock-practitioner-profile.js';

/** Includes inactive services. Also what keeps the unpaginated lists short. */
const MAX_SERVICES_PER_PRACTITIONER = 30;

const SERVICE_COLUMNS = {
  id: practitionerServices.id,
  title: practitionerServices.title,
  description: practitionerServices.description,
  durationMinutes: practitionerServices.durationMinutes,
  bufferMinutes: practitionerServices.bufferMinutes,
  priceMinor: practitionerServices.priceMinor,
  currency: practitionerServices.currency,
  isActive: practitionerServices.isActive,
} as const;

export interface ServiceRecord {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly durationMinutes: number;
  readonly bufferMinutes: number;
  readonly priceMinor: number;
  readonly currency: string;
  readonly isActive: boolean;
}

@Injectable()
export class ServiceCatalogRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(practitionerId: UserId): Promise<ServiceRecord[]> {
    return this.db
      .select(SERVICE_COLUMNS)
      .from(practitionerServices)
      .where(eq(practitionerServices.practitionerId, practitionerId))
      .orderBy(asc(practitionerServices.createdAt), asc(practitionerServices.id));
  }

  async listActive(practitionerId: UserId): Promise<ServiceRecord[]> {
    return this.db
      .select(SERVICE_COLUMNS)
      .from(practitionerServices)
      .where(
        and(
          eq(practitionerServices.practitionerId, practitionerId),
          eq(practitionerServices.isActive, true),
        ),
      )
      .orderBy(asc(practitionerServices.createdAt), asc(practitionerServices.id));
  }

  async create(practitionerId: UserId, service: CreateServiceRequest): Promise<ServiceRecord> {
    return this.db.transaction(async (tx) => {
      await lockPractitionerProfile(tx, practitionerId);
      const existing = await tx
        .select({ total: count() })
        .from(practitionerServices)
        .where(eq(practitionerServices.practitionerId, practitionerId));
      if ((existing[0]?.total ?? 0) >= MAX_SERVICES_PER_PRACTITIONER) {
        throw new LimitReachedError('The practitioner has the maximum number of services');
      }
      const created = await tx
        .insert(practitionerServices)
        .values({ practitionerId, ...service })
        .returning(SERVICE_COLUMNS);
      const record = created[0];
      if (record === undefined) {
        throw new Error('Creating a service returned no row');
      }
      return record;
    });
  }

  /** Null when the service does not exist or belongs to another practitioner. */
  async update(
    practitionerId: UserId,
    serviceId: ServiceId,
    changes: UpdateServiceRequest,
  ): Promise<ServiceRecord | null> {
    const updated = await this.db
      .update(practitionerServices)
      .set({ ...changes, updatedAt: this.clock.now() })
      .where(
        and(
          eq(practitionerServices.id, serviceId),
          eq(practitionerServices.practitionerId, practitionerId),
        ),
      )
      .returning(SERVICE_COLUMNS);
    return updated[0] ?? null;
  }
}
