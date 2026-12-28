import { Controller, Get, HttpStatus, Inject, Param, Query } from '@nestjs/common';
import {
  practitionerListQuerySchema,
  practitionerListResponseSchema,
  practitionerSlugSchema,
  publicPractitionerSchema,
  publicServiceListSchema,
  type PractitionerListQuery,
  type PractitionerListResponse,
  type PublicPractitioner,
  type PublicServiceList,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { Public } from '../auth/decorators.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { DirectoryService } from './directory.service.js';

/**
 * Public on purpose: people choose a practitioner before they have an account, and these pages
 * must be indexable. Responses never include the practitioner's user ID or meeting link.
 */
@Public()
@Controller('practitioners')
export class DirectoryController {
  constructor(@Inject(DirectoryService) private readonly directory: DirectoryService) {}

  @Get()
  @ApiContract({
    summary: 'List practitioners',
    query: practitionerListQuerySchema,
    status: HttpStatus.OK,
    response: practitionerListResponseSchema,
  })
  listPractitioners(
    @Query(new ZodValidationPipe(practitionerListQuerySchema)) query: PractitionerListQuery,
  ): Promise<PractitionerListResponse> {
    return this.directory.list(query);
  }

  @Get(':slug')
  @ApiContract({
    summary: 'Read a practitioner’s public profile',
    status: HttpStatus.OK,
    response: publicPractitionerSchema,
  })
  getPractitioner(
    @Param('slug', new ZodValidationPipe(practitionerSlugSchema)) slug: string,
  ): Promise<PublicPractitioner> {
    return this.directory.getPractitioner(slug);
  }

  @Get(':slug/services')
  @ApiContract({
    summary: 'List what a practitioner offers',
    status: HttpStatus.OK,
    response: publicServiceListSchema,
  })
  listServices(
    @Param('slug', new ZodValidationPipe(practitionerSlugSchema)) slug: string,
  ): Promise<PublicServiceList> {
    return this.directory.listServices(slug);
  }
}
