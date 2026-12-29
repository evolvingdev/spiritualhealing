import { describe, expect, it } from 'vitest';
import { isCurrentSection, navigationFor, navigationForBar } from './navigation';

const labels = (roles: Parameters<typeof navigationFor>[0]) =>
  navigationFor(roles).map(({ label }) => label);

describe('navigationFor', () => {
  it('always offers the account, even before a role is granted', () => {
    expect(labels([])).toEqual(['account']);
  });

  it('shows administration to admins only', () => {
    expect(labels(['admin'])).toContain('admin');
    expect(labels(['client', 'practitioner'])).not.toContain('admin');
  });
});

describe('navigationForBar', () => {
  it('shows a member everything, and drops only the directory when there are more roles', () => {
    const member = navigationFor(['client']);
    expect(navigationForBar(member)).toEqual(member);
    const everything = navigationForBar(navigationFor(['client', 'practitioner', 'admin']));
    expect(everything.map(({ label }) => label)).toEqual([
      'dashboard',
      'bookings',
      'tracking',
      'practice',
      'admin',
      'account',
    ]);
  });
});

describe('isCurrentSection', () => {
  it('matches the section and the pages inside it, not look-alikes', () => {
    expect(isCurrentSection('/practice', '/practice')).toBe(true);
    expect(isCurrentSection('/practice/services', '/practice')).toBe(true);
    expect(isCurrentSection('/practitioners', '/practice')).toBe(false);
  });
});
