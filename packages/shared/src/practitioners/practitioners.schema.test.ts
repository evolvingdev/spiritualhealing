import { describe, expect, it } from 'vitest';
import {
  createAvailabilityExceptionRequestSchema,
  minuteOfDay,
  slotsQuerySchema,
  timeOfDay,
  weeklyAvailabilitySchema,
} from './availability.schema.js';
import { practitionerListQuerySchema } from './directory.schema.js';
import {
  meetingUrlSchema,
  savePractitionerProfileRequestSchema,
} from './practitioner-profile.schema.js';
import {
  createServiceRequestSchema,
  updateServiceRequestSchema,
} from './practitioner-service.schema.js';

const accepts = (schema: { safeParse(value: unknown): { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('meetingUrlSchema', () => {
  it.each([
    'https://meet.google.com/abc-defg-hij',
    'https://zoom.us/j/123456789?pwd=abc',
    'https://us02web.zoom.us/j/123456789',
    'https://teams.microsoft.com/l/meetup-join/abc',
  ])('accepts %s', (url) => {
    expect(accepts(meetingUrlSchema, url)).toBe(true);
  });

  it.each([
    ['plain http', 'http://meet.google.com/abc'],
    ['another site', 'https://evil.example/abc'],
    ['a look-alike host', 'https://meet.google.com.evil.example/abc'],
    ['a look-alike suffix', 'https://notzoom.us/j/1'],
    ['the real host as a user name', 'https://meet.google.com@evil.example/abc'],
    ['embedded credentials', 'https://user:pass@zoom.us/j/1'],
    ['a port', 'https://zoom.us:8443/j/1'],
    ['a script', 'javascript:alert(1)//zoom.us/'],
    ['no meeting', 'https://zoom.us/'],
  ])('rejects %s', (_case, url) => {
    expect(accepts(meetingUrlSchema, url)).toBe(false);
  });
});

describe('savePractitionerProfileRequestSchema', () => {
  const profile = {
    displayName: 'Asha Rao',
    headline: 'Meditation guide',
    bio: 'First line\nSecond line',
    languages: ['en', 'hi'],
    specialities: ['Meditation'],
    timeZone: 'Asia/Kolkata',
    meetingUrl: null,
  };

  it('accepts a complete profile without a meeting link yet', () => {
    expect(savePractitionerProfileRequestSchema.parse(profile)).toEqual(profile);
  });

  it.each([
    ['a status chosen by the client', { status: 'published' }],
    ['a slug chosen by the client', { slug: 'someone-famous' }],
    ['a line break in the headline', { headline: 'One\nTwo' }],
    ['the same language twice', { languages: ['en', 'en'] }],
    ['the same speciality in another case', { specialities: ['Reiki', 'reiki'] }],
    ['no language', { languages: [] }],
  ])('rejects %s', (_case, change) => {
    expect(accepts(savePractitionerProfileRequestSchema, { ...profile, ...change })).toBe(false);
  });
});

describe('service schemas', () => {
  const service = {
    title: 'Guided meditation',
    description: '',
    durationMinutes: 60,
    bufferMinutes: 10,
    priceMinor: 150_000,
  };

  it.each([
    ['the lowest price', { priceMinor: 100 }, true],
    ['one paisa less', { priceMinor: 99 }, false],
    ['the highest price', { priceMinor: 10_000_000 }, true],
    ['one paisa more', { priceMinor: 10_000_001 }, false],
    ['a fraction of a paisa', { priceMinor: 100.5 }, false],
    ['an odd duration', { durationMinutes: 47 }, false],
  ])('checks %s', (_case, change, isAccepted) => {
    expect(accepts(createServiceRequestSchema, { ...service, ...change })).toBe(isAccepted);
  });

  it('changes one field at a time, but not none', () => {
    expect(accepts(updateServiceRequestSchema, { isActive: false })).toBe(true);
    expect(accepts(updateServiceRequestSchema, {})).toBe(false);
    expect(accepts(updateServiceRequestSchema, { practitionerId: 'someone-else' })).toBe(false);
  });
});

describe('availability schemas', () => {
  it.each([
    ['00:00', 0],
    ['09:05', 545],
    ['24:00', 1440],
  ])('reads and writes %s', (time, minute) => {
    expect(minuteOfDay(time)).toBe(minute);
    expect(timeOfDay(minute)).toBe(time);
  });

  it.each([
    ['until midnight', { weekday: 1, start: '22:00', end: '24:00' }, true],
    ['past midnight', { weekday: 1, start: '22:00', end: '02:00' }, false],
    ['of no length', { weekday: 1, start: '09:00', end: '09:00' }, false],
    ['on a weekday that does not exist', { weekday: 0, start: '09:00', end: '10:00' }, false],
    ['at a time that does not exist', { weekday: 1, start: '09:60', end: '10:00' }, false],
  ])('checks hours %s', (_case, entry, isAccepted) => {
    expect(accepts(weeklyAvailabilitySchema, { weeklyHours: [entry] })).toBe(isAccepted);
  });

  it('needs a time zone on exceptions, and an end after the start', () => {
    const exception = { kind: 'time_off', startsAt: '2027-01-04T09:00:00+05:30' };
    const check = (endsAt: string) =>
      accepts(createAvailabilityExceptionRequestSchema, { ...exception, endsAt });
    expect(check('2027-01-04T10:00:00+05:30')).toBe(true);
    expect(check('2027-01-04T10:00:00')).toBe(false);
    // 04:00 UTC is 09:30 in India, so this is after the start although its clock time is earlier.
    expect(check('2027-01-04T04:00:00Z')).toBe(true);
    expect(check('2027-01-04T03:00:00Z')).toBe(false);
  });

  it('caps a slot search at 31 days', () => {
    const from = '2027-01-01T00:00:00Z';
    expect(accepts(slotsQuerySchema, { from, to: '2027-02-01T00:00:00Z' })).toBe(true);
    expect(accepts(slotsQuerySchema, { from, to: '2027-02-01T00:00:01Z' })).toBe(false);
  });
});

describe('practitionerListQuerySchema', () => {
  it('reads the page size from text, defaults it and caps it', () => {
    expect(practitionerListQuerySchema.parse({ limit: '5' })).toEqual({ limit: 5 });
    expect(practitionerListQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(accepts(practitionerListQuerySchema, { limit: '51' })).toBe(false);
    expect(accepts(practitionerListQuerySchema, { cursor: "x' or 1=1" })).toBe(false);
  });
});
