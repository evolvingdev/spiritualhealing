import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  parseAvailabilityExceptionId,
  type AvailabilityExceptionId,
} from '@spiritualhealing/domain';
import {
  availabilityExceptionListSchema,
  availabilityExceptionSchema,
  createAvailabilityExceptionRequestSchema,
  weeklyAvailabilitySchema,
  type AvailabilityExceptionList,
  type AvailabilityExceptionResponse,
  type CreateAvailabilityExceptionRequest,
  type WeeklyAvailability,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { AvailabilityService } from './availability.service.js';

@Controller('practitioner/availability')
@RequirePermission('practice:manage-own')
export class AvailabilityController {
  constructor(@Inject(AvailabilityService) private readonly availability: AvailabilityService) {}

  @Get()
  @ApiContract({
    summary: 'Read your weekly hours',
    status: HttpStatus.OK,
    response: weeklyAvailabilitySchema,
  })
  getWeeklyHours(@CurrentAuth() auth: AuthContext): Promise<WeeklyAvailability> {
    return this.availability.getWeeklyHours(auth);
  }

  @Put()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Replace your weekly hours',
    body: weeklyAvailabilitySchema,
    status: HttpStatus.OK,
    response: weeklyAvailabilitySchema,
  })
  replaceWeeklyHours(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(weeklyAvailabilitySchema)) body: WeeklyAvailability,
  ): Promise<WeeklyAvailability> {
    return this.availability.replaceWeeklyHours(auth, body);
  }

  @Get('exceptions')
  @ApiContract({
    summary: 'List your current and future time off and extra hours',
    status: HttpStatus.OK,
    response: availabilityExceptionListSchema,
  })
  listExceptions(@CurrentAuth() auth: AuthContext): Promise<AvailabilityExceptionList> {
    return this.availability.listExceptions(auth);
  }

  @Post('exceptions')
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Add time off or extra hours',
    body: createAvailabilityExceptionRequestSchema,
    status: HttpStatus.CREATED,
    response: availabilityExceptionSchema,
  })
  addException(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createAvailabilityExceptionRequestSchema))
    body: CreateAvailabilityExceptionRequest,
  ): Promise<AvailabilityExceptionResponse> {
    return this.availability.addException(auth, body);
  }

  @Delete('exceptions/:exceptionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({ summary: 'Remove time off or extra hours', status: HttpStatus.NO_CONTENT })
  async removeException(
    @CurrentAuth() auth: AuthContext,
    @Param('exceptionId', new ParseIdPipe(parseAvailabilityExceptionId))
    exceptionId: AvailabilityExceptionId,
  ): Promise<void> {
    await this.availability.removeException(auth, exceptionId);
  }
}
