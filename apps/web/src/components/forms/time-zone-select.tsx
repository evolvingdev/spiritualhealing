'use client';

import { useTranslations } from 'next-intl';
import { useState, type ComponentProps } from 'react';
import { Select } from '@/components/ui/select';
import { useBrowserTimeZone } from '@/lib/time/browser-time-zone';
import type { TimeZoneGroup } from '@/lib/time/time-zones';

export interface TimeZoneSelectProps extends Omit<
  ComponentProps<'select'>,
  'value' | 'defaultValue' | 'onChange' | 'children'
> {
  /** The saved zone. Until there is one, the device's own zone is suggested. */
  readonly saved: string | null;
  readonly timeZones: readonly TimeZoneGroup[];
  /** Old names a browser may report, and what they are called now. */
  readonly aliases: Readonly<Record<string, string>>;
}

export function TimeZoneSelect({ saved, timeZones, aliases, ...props }: TimeZoneSelectProps) {
  const t = useTranslations('Fields');
  const [chosen, setChosen] = useState(saved);
  const browserTimeZone = useBrowserTimeZone();
  const suggestion = browserTimeZone === null ? '' : (aliases[browserTimeZone] ?? browserTimeZone);
  return (
    <Select
      name="timeZone"
      required
      value={chosen ?? suggestion}
      onChange={(event) => {
        setChosen(event.target.value);
      }}
      {...props}
    >
      <option value="">{t('timeZonePlaceholder')}</option>
      {timeZones.map(({ region, zones }) => (
        <optgroup key={region} label={region}>
          {zones.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
