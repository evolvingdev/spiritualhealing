import { describe, expect, it } from 'vitest';
import { isRefundable } from './refundable';

const freeCancellationUntil = '2027-01-05T10:00:00.000Z';

describe('isRefundable', () => {
  it('promises a refund up to and including the deadline', () => {
    const booking = { status: 'confirmed', freeCancellationUntil } as const;
    expect(isRefundable(booking, new Date('2027-01-05T10:00:00.000Z'))).toBe(true);
    expect(isRefundable(booking, new Date('2027-01-05T10:00:00.001Z'))).toBe(false);
  });

  it('promises nothing for a booking that was never paid', () => {
    const booking = { status: 'pending_payment', freeCancellationUntil } as const;
    expect(isRefundable(booking, new Date('2027-01-01T00:00:00Z'))).toBe(false);
  });
});
