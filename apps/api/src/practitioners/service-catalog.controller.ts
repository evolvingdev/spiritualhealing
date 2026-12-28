import { Body, Controller, Get, HttpStatus, Inject, Param, Patch, Post } from '@nestjs/common';
import { parseServiceId, type ServiceId } from '@spiritualhealing/domain';
import {
  createServiceRequestSchema,
  practitionerServiceListSchema,
  practitionerServiceSchema,
  updateServiceRequestSchema,
  type CreateServiceRequest,
  type PractitionerServiceList,
  type PractitionerServiceResponse,
  type UpdateServiceRequest,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { ServiceCatalogService } from './service-catalog.service.js';

@Controller('practitioner/services')
@RequirePermission('practice:manage-own')
export class ServiceCatalogController {
  constructor(@Inject(ServiceCatalogService) private readonly catalog: ServiceCatalogService) {}

  @Get()
  @ApiContract({
    summary: 'List your services, including inactive ones',
    status: HttpStatus.OK,
    response: practitionerServiceListSchema,
  })
  listServices(@CurrentAuth() auth: AuthContext): Promise<PractitionerServiceList> {
    return this.catalog.listOwn(auth);
  }

  @Post()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Offer a new service',
    body: createServiceRequestSchema,
    status: HttpStatus.CREATED,
    response: practitionerServiceSchema,
  })
  createService(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createServiceRequestSchema)) body: CreateServiceRequest,
  ): Promise<PractitionerServiceResponse> {
    return this.catalog.create(auth, body);
  }

  @Patch(':serviceId')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Change a service, or switch it off',
    body: updateServiceRequestSchema,
    status: HttpStatus.OK,
    response: practitionerServiceSchema,
  })
  updateService(
    @CurrentAuth() auth: AuthContext,
    @Param('serviceId', new ParseIdPipe(parseServiceId)) serviceId: ServiceId,
    @Body(new ZodValidationPipe(updateServiceRequestSchema)) body: UpdateServiceRequest,
  ): Promise<PractitionerServiceResponse> {
    return this.catalog.update(auth, serviceId, body);
  }
}
