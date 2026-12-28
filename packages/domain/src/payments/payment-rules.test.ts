import { describe, expect, it } from 'vitest';
import {
  findReceivedPayment,
  isEarnedByPractitioner,
  isReturned,
  refundOwed,
  splitPayment,
  type PaidBooking,
  type ProviderPayment,
} from './payment-rules.js';

const CONFIRMED_AT = new Date('2027-01-01T00:00:00Z');
const booking = (overrides: Partial<PaidBooking> = {}): PaidBooking => ({
  status: 'confirmed',
  confirmedAt: CONFIRMED_AT,
  refundMinor: null,
  ...overrides,
});

describe('splitPayment', () => {
  it.each([
    [150_000, 1_500, 22_500],
    [100, 0, 0],
    [100, 10_000, 100],
    [333, 1_250, 42],
    [10_000_000, 1_234, 1_234_000],
  ])('takes the commission from %i paise at %i basis points', (amount, bps, commission) => {
    const split = splitPayment(amount, bps);
    expect(split.commissionMinor).toBe(commission);
    expect(split.commissionMinor + split.earningMinor).toBe(amount);
  });
});

describe('findReceivedPayment', () => {
  const expected = { orderId: 'order_1', amountMinor: 150_000, currency: 'INR' };
  const payment = (overrides: Partial<ProviderPayment> = {}): ProviderPayment => ({
    id: 'pay_1',
    ...expected,
    status: 'captured',
    ...overrides,
  });

  it('skips failed attempts and finds the one that went through', () => {
    const received = payment({ id: 'pay_2' });
    expect(findReceivedPayment([payment({ status: 'failed' }), received], expected)).toBe(received);
  });

  it('finds a payment that has been refunded since, and tells it apart', () => {
    const returned = payment({ status: 'refunded' });
    expect(findReceivedPayment([returned], expected)).toBe(returned);
    expect(isReturned(returned)).toBe(true);
    expect(isReturned(payment())).toBe(false);
  });

  it.each([
    ['only authorised', { status: 'authorized' }],
    ['a paisa short', { amountMinor: 149_999 }],
    ['in another currency', { currency: 'USD' }],
    ['for another order', { orderId: 'order_2' }],
    ['for no order', { orderId: null }],
  ])('refuses a payment that is %s', (_case, overrides) => {
    expect(findReceivedPayment([payment(overrides)], expected)).toBeNull();
  });
});

describe('refundOwed', () => {
  it.each<[string, Partial<PaidBooking>, number]>([
    ['nothing while the booking stands', {}, 0],
    ['nothing once it is completed', { status: 'completed' }, 0],
    ['what the cancellation decided', { status: 'cancelled', refundMinor: 500 }, 500],
    ['nothing for a late cancellation', { status: 'cancelled', refundMinor: 0 }, 0],
    ['everything when the slot was gone', { status: 'expired', confirmedAt: null }, 500],
    [
      'everything when it was cancelled unpaid',
      { status: 'cancelled', confirmedAt: null, refundMinor: 0 },
      500,
    ],
    [
      'nothing while it can still be confirmed',
      { status: 'pending_payment', confirmedAt: null },
      0,
    ],
  ])('is %s', (_case, overrides, owed) => {
    expect(refundOwed(booking(overrides), 500)).toBe(owed);
  });
});

describe('isEarnedByPractitioner', () => {
  it.each<[string, Partial<PaidBooking>, boolean]>([
    ['a session that was held', {}, true],
    ['a client who cancelled too late', { status: 'cancelled', refundMinor: 0 }, true],
    ['a refunded booking', { status: 'cancelled', refundMinor: 500 }, false],
    [
      'a booking never confirmed',
      { status: 'cancelled', confirmedAt: null, refundMinor: 0 },
      false,
    ],
    ['an expired hold', { status: 'expired', confirmedAt: null }, false],
  ])('decides for %s', (_case, overrides, isEarned) => {
    expect(isEarnedByPractitioner(booking(overrides))).toBe(isEarned);
  });
});
