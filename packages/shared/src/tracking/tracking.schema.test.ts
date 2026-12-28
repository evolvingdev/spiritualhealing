import { describe, expect, it } from 'vitest';
import {
  createPracticeLogRequestSchema,
  moodCheckinSchema,
  moodRangeQuerySchema,
  saveJournalEntryRequestSchema,
} from './tracking.schema.js';

const accepts = (schema: { safeParse(value: unknown): { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('moodCheckinSchema', () => {
  const checkin = { mood: 8, energy: 7, stress: 3, sleepHours: 7.5, activities: [], notes: null };

  it.each([
    ['the lowest score', { mood: 1 }, true],
    ['the highest score', { mood: 10 }, true],
    ['a score of zero', { mood: 0 }, false],
    ['a score of eleven', { stress: 11 }, false],
    ['half an hour of sleep', { sleepHours: 0.5 }, true],
    ['a quarter of an hour of sleep', { sleepHours: 7.25 }, false],
    ['more sleep than a day has', { sleepHours: 24.5 }, false],
    ['a blank note', { notes: '  ' }, false],
  ])('checks %s', (_case, change, isAccepted) => {
    expect(accepts(moodCheckinSchema, { ...checkin, ...change })).toBe(isAccepted);
  });
});

describe('moodRangeQuerySchema', () => {
  it('covers one to 31 days', () => {
    const check = (from: string, to: string) => accepts(moodRangeQuerySchema, { from, to });
    expect(check('2027-01-01', '2027-01-01')).toBe(true);
    expect(check('2027-01-01', '2027-01-31')).toBe(true);
    expect(check('2027-01-01', '2027-02-01')).toBe(false);
    expect(check('2027-01-02', '2027-01-01')).toBe(false);
    expect(check('2027-02-30', '2027-03-01')).toBe(false);
  });
});

describe('saveJournalEntryRequestSchema', () => {
  const common = { mood: null, reflection: null };
  const check = (entry: object) =>
    accepts(saveJournalEntryRequestSchema, { date: '2027-01-01', entry: { ...common, ...entry } });

  it('takes free text or a gratitude list, but not a mix', () => {
    expect(check({ kind: 'free_text', text: 'A calm day.\nTruly.' })).toBe(true);
    expect(check({ kind: 'gratitude', items: ['Family', 'Rain'] })).toBe(true);
    expect(check({ kind: 'gratitude', items: [] })).toBe(false);
    expect(check({ kind: 'free_text', items: ['Family'] })).toBe(false);
    expect(check({ kind: 'free_text', text: 'x', items: ['Family'] })).toBe(false);
  });
});

describe('createPracticeLogRequestSchema', () => {
  it('needs every field to be answered, if only with null', () => {
    const log = {
      date: '2027-01-01',
      durationMinutes: 20,
      mood: 'good',
      clarity: 8,
      peace: null,
      gratitude: null,
      insights: null,
      challenges: null,
      notes: null,
    };
    expect(accepts(createPracticeLogRequestSchema, log)).toBe(true);
    expect(accepts(createPracticeLogRequestSchema, { ...log, durationMinutes: 0 })).toBe(false);
    expect(accepts(createPracticeLogRequestSchema, { ...log, location: 'Home' })).toBe(false);
  });
});
