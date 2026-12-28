import {
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../auth/decorators.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { WebhooksService } from './webhooks.service.js';

/** Razorpay sends every customer's events from a few addresses, so the usual per-IP limit is too low. */
const WEBHOOK_RATE_LIMIT = { default: { limit: 600, ttl: 60_000 } };

/** Public because Razorpay has no account here; every request must carry a valid signature instead. */
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(@Inject(WebhooksService) private readonly webhooks: WebhooksService) {}

  @Post('razorpay')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(WEBHOOK_RATE_LIMIT)
  @ApiContract({ summary: 'Razorpay events (signed)', status: HttpStatus.NO_CONTENT })
  async receive(@Req() request: RawBodyRequest<Request>): Promise<void> {
    await this.webhooks.accept({
      rawBody: request.rawBody,
      body: request.body,
      signature: request.header('X-Razorpay-Signature'),
      eventId: request.header('X-Razorpay-Event-Id'),
    });
  }
}
