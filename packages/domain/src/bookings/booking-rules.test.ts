import { describe, expect, it } from 'vitest';
import {
  canCancel,
  canReschedule,
  canTransition,
  currentStatus,
  freeCancellationUntil,
  refundOnCancellation,
  type BookingParty,
  type BookingState,
  type BookingStatus,
} from './booking-rules.js';

const STARTS_AT = new Date('2027-01-10T10:00:00Z');
const DEADLINE = new Date('2027-01-09T10:00:00Z');
const HOLD_EXPIRES_AT = new Date('2027-01-01T00:15:00Z');
const after = (date: Date, ms = 1) => new Date(date.getTime() + ms);

const booking = (overrides: Partial<BookingState> = {}): BookingState => ({
  status: 'confirmed',
  startsAt: STARTS_AT,
  holdExpiresAt: HOLD_EXPIRES_AT,
  priceMinor: 150_000,
  refundCutoffMinutes: 1440,
  rescheduleCount: 0,
  ...overrides,
});

const STATUSES: readonly BookingStatus[] = [
  'pending_payment',
  'confirmed',
  'completed',
  'cancelled',
  'expired',
];

describe('canTransition', () => {
  it('allows exactly the documented transitions', () => {
    const allowed = STATUSES.flatMap((from) =>
      STATUSES.filter((to) => canTransition(from, to)).map((to) => `${from} > ${to}`),
    );
    expect(allowed).toEqual([
      'pending_payment > confirmed',
      'pending_payment > cancelled',
      'pending_payment > expired',
      'confirmed > completed',
      'confirmed > cancelled',
    ]);
  });
});

describe('currentStatus', () => {
  it('ends an unpaid hold exactly when it expires', () => {
    const held = booking({ status: 'pending_payment' });
    expect(currentStatus(held, after(HOLD_EXPIRES_AT, -1))).toBe('pending_payment');
    expect(currentStatus(held, HOLD_EXPIRES_AT)).toBe('expired');
  });

  it('never expires a paid booking', () => {
    expect(currentStatus(booking(), after(HOLD_EXPIRES_AT))).toBe('confirmed');
  });
});

describe('refundOnCancellation', () => {
  it('gives a client everything up to exactly 24 hours before, and nothing after', () => {
    expect(freeCancellationUntil(booking())).toEqual(DEADLINE);
    expect(refundOnCancellation(booking(), 'client', DEADLINE)).toBe(150_000);
    expect(refundOnCancellation(booking(), 'client', after(DEADLINE))).toBe(0);
  });

  it.each<BookingParty>(['practitioner', 'admin'])(
    'gives everything whenever the %s cancels, even after the start',
    (by) => {
      expect(refundOnCancellation(booking(), by, after(STARTS_AT))).toBe(150_000);
    },
  );

  it('uses the cutoff agreed at booking', () => {
    const agreed = booking({ refundCutoffMinutes: 60 });
    expect(refundOnCancellation(agreed, 'client', new Date('2027-01-10T09:00:00Z'))).toBe(150_000);
  });

  it('gives nothing for a booking that was never paid', () => {
    expect(refundOnCancellation(booking({ status: 'pending_payment' }), 'admin', DEADLINE)).toBe(0);
  });
});

describe('canCancel', () => {
  it('stops clients at the start, but not the practitioner or an admin', () => {
    expect(canCancel(booking(), 'client', after(STARTS_AT, -1))).toBe(true);
    expect(canCancel(booking(), 'client', STARTS_AT)).toBe(false);
    expect(canCancel(booking(), 'practitioner', STARTS_AT)).toBe(true);
    expect(canCancel(booking(), 'admin', STARTS_AT)).toBe(true);
  });

  it.each<BookingStatus>(['completed', 'cancelled', 'expired'])(
    'refuses a booking that is already %s',
    (status) => {
      expect(canCancel(booking({ status }), 'admin', DEADLINE)).toBe(false);
    },
  );

  it('refuses a hold that has run out, even before the job marks it', () => {
    const held = booking({ status: 'pending_payment' });
    expect(canCancel(held, 'client', HOLD_EXPIRES_AT)).toBe(false);
  });
});

describe('canReschedule', () => {
  it('allows one move, up to exactly 24 hours before', () => {
    expect(canReschedule(booking(), DEADLINE)).toBe(true);
    expect(canReschedule(booking(), after(DEADLINE))).toBe(false);
    expect(canReschedule(booking({ rescheduleCount: 1 }), DEADLINE)).toBe(false);
  });

  it('refuses an unpaid booking', () => {
    expect(canReschedule(booking({ status: 'pending_payment' }), HOLD_EXPIRES_AT)).toBe(false);
  });
});
