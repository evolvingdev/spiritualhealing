import { describe, expect, it } from 'vitest';
import {
  copyMondayToWorkingDays,
  findProblemDays,
  toDraft,
  toWeeklyHours,
  type WeeklyHoursEntry,
} from './weekly-hours';

const HOURS: WeeklyHoursEntry[] = [
  { weekday: 1, start: '09:00', end: '12:00' },
  { weekday: 1, start: '14:00', end: '18:00' },
  { weekday: 6, start: '20:00', end: '24:00' },
];

const draft = toDraft(HOURS, String);

describe('weekly hours draft', () => {
  it('shows the end of the day as midnight, and sends it back as the end of the day', () => {
    expect(draft[6][0]).toMatchObject({ start: '20:00', end: '00:00' });
    expect(toWeeklyHours(draft)).toEqual(HOURS);
  });

  it('copies Monday to the working days only', () => {
    const copied = copyMondayToWorkingDays(draft, (weekday, index) => `${weekday}-${index}`);
    expect(toWeeklyHours(copied).filter(({ weekday }) => weekday === 5)).toEqual([
      { weekday: 5, start: '09:00', end: '12:00' },
      { weekday: 5, start: '14:00', end: '18:00' },
    ]);
    expect(copied[6]).toEqual(draft[6]);
    expect(copied[7]).toEqual([]);
    const keys = Object.values(copied).flatMap((periods) => periods.map(({ key }) => key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each<[string, [string, string][], boolean]>([
    [
      'one after the other',
      [
        ['09:00', '12:00'],
        ['12:00', '13:00'],
      ],
      false,
    ],
    ['until midnight', [['20:00', '00:00']], false],
    ['ending first', [['12:00', '09:00']], true],
    ['of no length', [['09:00', '09:00']], true],
    [
      'overlapping, in any order',
      [
        ['11:00', '13:00'],
        ['09:00', '12:00'],
      ],
      true,
    ],
    ['not filled in', [['', '12:00']], true],
  ])('points at a day with periods %s', (_case, periods, isProblem) => {
    const day = periods.map(([start, end], index) => ({ key: String(index), start, end }));
    const week = { ...toDraft([], String), 3: day };
    expect(findProblemDays(week)).toEqual(isProblem ? [3] : []);
  });
});
