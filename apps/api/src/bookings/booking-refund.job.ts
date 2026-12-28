import { z } from 'zod';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';

/**
 * Gives back whatever is owed for a booking. Queued by bookings, handled by payments, so that the
 * bookings module does not depend on how money moves.
 */
export const bookingRefundJob: JobDefinition<{ readonly bookingId: string }> = {
  name: 'bookings.refund',
  payloadSchema: z.strictObject({ bookingId: z.uuid() }),
};
