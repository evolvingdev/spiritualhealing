import { describe, expect, it } from 'vitest';
import { isPaymentPage } from './payment-page';

const BOOKING = '/bookings/6f1c1a52-1f6a-4f43-9d1e-6a1d2a8c1b11';

describe('isPaymentPage', () => {
  it.each([`${BOOKING}/pay`, `/hi-IN${BOOKING}/pay`])('is %s', (path) => {
    expect(isPaymentPage(path)).toBe(true);
  });

  it.each([
    BOOKING,
    `${BOOKING}/pay/more`,
    `${BOOKING}/receipt`,
    '/bookings/pay',
    `/account${BOOKING}/pay`,
    '/',
  ])('is not %s', (path) => {
    expect(isPaymentPage(path)).toBe(false);
  });
});
