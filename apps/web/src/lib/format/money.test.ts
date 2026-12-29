import { createFormatter } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { formatMoney, paiseToRupees, rupeesToPaise } from './money';

describe('rupeesToPaise', () => {
  it.each([
    ['1500', 150_000],
    ['999.5', 99_950],
    ['999.50', 99_950],
    ['0.07', 7],
    [' 20 ', 2_000],
    ['1.15', 115],
  ])('reads %s exactly', (text, paise) => {
    expect(rupeesToPaise(text)).toBe(paise);
  });

  it.each(['', '-5', '1,500', '1e3', '1.234', '₹5', 'NaN', '12345678'])('refuses "%s"', (text) => {
    expect(rupeesToPaise(text)).toBeNull();
  });

  it('is undone by paiseToRupees', () => {
    for (const paise of [100, 115, 99_950, 150_000, 10_000_000]) {
      expect(rupeesToPaise(paiseToRupees(paise))).toBe(paise);
    }
  });
});

describe('formatMoney', () => {
  it('groups digits the Indian way and hides empty paise', () => {
    const format = createFormatter({ locale: 'en-IN' });
    expect(formatMoney(format, 15_000_000)).toBe('₹1,50,000');
    expect(formatMoney(format, 99_950)).toBe('₹999.50');
  });
});
