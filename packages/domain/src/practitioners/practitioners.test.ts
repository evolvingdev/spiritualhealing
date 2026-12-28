import { describe, expect, it } from 'vitest';
import { findMissingForPublication } from './publication.js';
import { buildPractitionerSlug } from './slug.js';

describe('findMissingForPublication', () => {
  it('lists everything a new profile needs', () => {
    expect(
      findMissingForPublication({
        hasMeetingUrl: false,
        activeServiceCount: 0,
        hasAvailability: false,
      }),
    ).toEqual(['meeting_url', 'service', 'availability']);
  });

  it('is empty once the profile can be booked', () => {
    expect(
      findMissingForPublication({
        hasMeetingUrl: true,
        activeServiceCount: 1,
        hasAvailability: true,
      }),
    ).toEqual([]);
  });
});

describe('buildPractitionerSlug', () => {
  it.each([
    ['Asha Rao', 'asha-rao-x7k2'],
    ['  Dr. José D’Souza ', 'dr-jose-d-souza-x7k2'],
    ['प्रिया शर्मा', 'practitioner-x7k2'],
    ['A'.repeat(80), `${'a'.repeat(40)}-x7k2`],
  ])('turns %j into %s', (name, slug) => {
    expect(buildPractitionerSlug(name, 'x7k2')).toBe(slug);
  });
});
