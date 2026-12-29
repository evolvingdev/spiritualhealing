import { describe, expect, it } from 'vitest';
import { isCurrentSection, navigationFor } from './navigation';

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

describe('isCurrentSection', () => {
  it('matches the section and the pages inside it, not look-alikes', () => {
    expect(isCurrentSection('/practice', '/practice')).toBe(true);
    expect(isCurrentSection('/practice/services', '/practice')).toBe(true);
    expect(isCurrentSection('/practitioners', '/practice')).toBe(false);
  });
});
