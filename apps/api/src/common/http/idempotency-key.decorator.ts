import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { IDEMPOTENCY_KEY_HEADER, idempotencyKeySchema } from '@spiritualhealing/shared';
import type { Request } from 'express';
import { ValidationError } from '../errors/app-error.js';

/** The caller's key for this request. Required wherever it is used: without one, a retry is unsafe. */
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const header = context.switchToHttp().getRequest<Request>().header(IDEMPOTENCY_KEY_HEADER);
    const key = idempotencyKeySchema.safeParse(header);
    if (!key.success) {
      throw new ValidationError(`${IDEMPOTENCY_KEY_HEADER} is missing or not a UUID`);
    }
    return key.data;
  },
);
