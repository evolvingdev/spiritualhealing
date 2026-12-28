import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller.js';
import { AccountsRepository } from './accounts.repository.js';
import { AccountsService } from './accounts.service.js';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesRepository } from './profiles.repository.js';
import { ProfilesService } from './profiles.service.js';

@Module({
  controllers: [AccountsController, ProfilesController],
  providers: [AccountsService, AccountsRepository, ProfilesService, ProfilesRepository],
  exports: [ProfilesRepository],
})
export class AccountsModule {}
