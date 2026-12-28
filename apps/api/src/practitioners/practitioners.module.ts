import { Module } from '@nestjs/common';
import { AvailabilityController } from './availability.controller.js';
import { AvailabilityRepository } from './availability.repository.js';
import { AvailabilityService } from './availability.service.js';
import { DirectoryController } from './directory.controller.js';
import { DirectoryRepository } from './directory.repository.js';
import { DirectoryService } from './directory.service.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationRepository } from './moderation.repository.js';
import { ModerationService } from './moderation.service.js';
import { PractitionerProfilesController } from './practitioner-profiles.controller.js';
import { PractitionerProfilesRepository } from './practitioner-profiles.repository.js';
import { PractitionerProfilesService } from './practitioner-profiles.service.js';
import { ServiceCatalogController } from './service-catalog.controller.js';
import { ServiceCatalogRepository } from './service-catalog.repository.js';
import { ServiceCatalogService } from './service-catalog.service.js';

@Module({
  controllers: [
    DirectoryController,
    PractitionerProfilesController,
    ServiceCatalogController,
    AvailabilityController,
    ModerationController,
  ],
  providers: [
    DirectoryService,
    DirectoryRepository,
    PractitionerProfilesService,
    PractitionerProfilesRepository,
    ServiceCatalogService,
    ServiceCatalogRepository,
    AvailabilityService,
    AvailabilityRepository,
    ModerationService,
    ModerationRepository,
  ],
  exports: [
    DirectoryService,
    DirectoryRepository,
    ServiceCatalogRepository,
    AvailabilityRepository,
  ],
})
export class PractitionersModule {}
