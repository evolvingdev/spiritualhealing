import { Inject, Injectable } from '@nestjs/common';
import type { ServiceId } from '@spiritualhealing/domain';
import {
  practitionerServiceListSchema,
  practitionerServiceSchema,
  type CreateServiceRequest,
  type PractitionerServiceList,
  type PractitionerServiceResponse,
  type UpdateServiceRequest,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError } from '../common/errors/app-error.js';
import { ServiceCatalogRepository } from './service-catalog.repository.js';

/** The services a practitioner offers, managed by that practitioner. */
@Injectable()
export class ServiceCatalogService {
  constructor(
    @Inject(ServiceCatalogRepository) private readonly catalog: ServiceCatalogRepository,
  ) {}

  async listOwn(auth: AuthContext): Promise<PractitionerServiceList> {
    return practitionerServiceListSchema.parse({ items: await this.catalog.list(auth.userId) });
  }

  async create(
    auth: AuthContext,
    service: CreateServiceRequest,
  ): Promise<PractitionerServiceResponse> {
    return practitionerServiceSchema.parse(await this.catalog.create(auth.userId, service));
  }

  async update(
    auth: AuthContext,
    serviceId: ServiceId,
    changes: UpdateServiceRequest,
  ): Promise<PractitionerServiceResponse> {
    const updated = await this.catalog.update(auth.userId, serviceId, changes);
    if (updated === null) {
      throw new NotFoundError('No such service for this practitioner');
    }
    return practitionerServiceSchema.parse(updated);
  }
}
