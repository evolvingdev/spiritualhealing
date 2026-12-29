import { RENAMED_TIME_ZONES, timeZoneSchema } from '@spiritualhealing/shared';

export interface TimeZoneGroup {
  readonly region: string;
  readonly zones: readonly { readonly value: string; readonly label: string }[];
}

let cached: readonly TimeZoneGroup[] | undefined;

/**
 * Every zone the API accepts, by region, under its current name. Built once: checking some 400
 * zones takes a noticeable part of a second, and the list only changes with Node itself.
 */
export function listTimeZones(): readonly TimeZoneGroup[] {
  cached ??= buildTimeZones();
  return cached;
}

function buildTimeZones(): TimeZoneGroup[] {
  const zones = new Set(
    Intl.supportedValuesOf('timeZone')
      .map((zone) => timeZoneSchema.safeParse(zone))
      .flatMap((result) => (result.success ? [result.data] : [])),
  );
  const groups = new Map<string, { value: string; label: string }[]>();
  for (const value of [...zones].sort()) {
    const separator = value.indexOf('/');
    if (separator === -1) {
      continue;
    }
    const region = value.slice(0, separator);
    const label = value
      .slice(separator + 1)
      .replaceAll('/', ' – ')
      .replaceAll('_', ' ');
    const group = groups.get(region) ?? [];
    group.push({ value, label });
    groups.set(region, group);
  }
  return [...groups].map(([region, entries]) => ({ region, zones: entries }));
}

/** Old names a browser may still report, and what they are called now. */
export const TIME_ZONE_ALIASES: Readonly<Record<string, string>> =
  Object.fromEntries(RENAMED_TIME_ZONES);
