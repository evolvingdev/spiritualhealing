import { describe, expect, it } from 'vitest';
import { listTimeZones, TIME_ZONE_ALIASES } from './time-zones';

describe('listTimeZones', () => {
  const groups = listTimeZones();
  const values = groups.flatMap(({ zones }) => zones.map(({ value }) => value));

  it('offers India under its current name only', () => {
    expect(values).toContain('Asia/Kolkata');
    expect(values).not.toContain('Asia/Calcutta');
    expect(TIME_ZONE_ALIASES['Asia/Calcutta']).toBe('Asia/Kolkata');
  });

  it('groups zones by region, with readable names and no duplicates', () => {
    const america = groups.find(({ region }) => region === 'America');
    expect(america?.zones).toContainEqual({ value: 'America/New_York', label: 'New York' });
    expect(new Set(values).size).toBe(values.length);
  });
});
