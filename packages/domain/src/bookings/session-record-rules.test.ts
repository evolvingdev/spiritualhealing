import { describe, expect, it } from 'vitest';
import type { BookingStatus } from './booking-rules.js';
import { canPractitionerUseRecords, canWriteIntake } from './session-record-rules.js';

const ENDS_AT = new Date('2027-01-10T11:00:00Z');
const BEFORE_END = new Date(ENDS_AT.getTime() - 1);

describe('session records', () => {
  it.each<[BookingStatus, boolean, boolean]>([
    ['pending_payment', true, false],
    ['confirmed', true, true],
    ['completed', false, true],
    ['cancelled', false, false],
    ['expired', false, false],
  ])('for a %s booking: client may write %s, practitioner may use %s', (status, write, use) => {
    expect(canWriteIntake({ status, endsAt: ENDS_AT }, BEFORE_END)).toBe(write);
    expect(canPractitionerUseRecords(status)).toBe(use);
  });

  it('closes the intake exactly when the session ends', () => {
    expect(canWriteIntake({ status: 'confirmed', endsAt: ENDS_AT }, ENDS_AT)).toBe(false);
  });
});
