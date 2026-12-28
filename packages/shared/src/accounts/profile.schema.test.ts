import { describe, expect, it } from 'vitest';
import {
  DISPLAY_NAME_MAX_LENGTH,
  displayNameSchema,
  timeZoneSchema,
  updateProfileRequestSchema,
} from './profile.schema.js';

describe('displayNameSchema', () => {
  it.each(['Asha Rao', "D'Souza, Mary-Ann", 'प्रिया शर्मा', 'क्‍षमा', 'Ravi (RK) 2nd', 'José'])(
    'accepts %s',
    (name) => {
      expect(displayNameSchema.parse(name)).toBe(name);
    },
  );

  it('trims surrounding whitespace', () => {
    expect(displayNameSchema.parse('  Asha  ')).toBe('Asha');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['no letter', '12.3'],
    ['markup', '<b>Asha</b>'],
    ['a line break (email header injection)', 'Asha\r\nBcc: x'],
    ['a link', 'https://evil.example'],
    ['a right-to-left override', 'Asha\u202Egnp'],
    ['one character too many', 'a'.repeat(DISPLAY_NAME_MAX_LENGTH + 1)],
  ])('rejects %s', (_case, name) => {
    expect(displayNameSchema.safeParse(name).success).toBe(false);
  });

  it('accepts a name of exactly the maximum length', () => {
    expect(displayNameSchema.safeParse('a'.repeat(DISPLAY_NAME_MAX_LENGTH)).success).toBe(true);
  });
});

describe('timeZoneSchema', () => {
  it.each(['Asia/Kolkata', 'UTC', 'America/Argentina/Buenos_Aires', 'Etc/GMT+5'])(
    'accepts %s',
    (timeZone) => {
      expect(timeZoneSchema.parse(timeZone)).toBe(timeZone);
    },
  );

  it('stores the current name of India’s zone when a browser sends the old one', () => {
    expect(timeZoneSchema.parse('Asia/Calcutta')).toBe('Asia/Kolkata');
  });

  it.each(['+05:30', 'IST', 'Mars/Olympus_Mons', '', 'Asia/Kolkata; drop table'])(
    'rejects %s',
    (timeZone) => {
      expect(timeZoneSchema.safeParse(timeZone).success).toBe(false);
    },
  );
});

describe('updateProfileRequestSchema', () => {
  it('accepts a single field', () => {
    expect(updateProfileRequestSchema.parse({ locale: 'hi-IN' })).toEqual({ locale: 'hi-IN' });
  });

  it.each([
    ['no field', {}],
    ['an unknown field', { locale: 'hi-IN', userId: 'someone-else' }],
    ['null', { displayName: null }],
    ['an unsupported locale', { locale: 'fr-FR' }],
  ])('rejects %s', (_case, body) => {
    expect(updateProfileRequestSchema.safeParse(body).success).toBe(false);
  });
});
