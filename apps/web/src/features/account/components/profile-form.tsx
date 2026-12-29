'use client';

import type { ProfileResponse } from '@spiritualhealing/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { LANGUAGE_NAMES } from '@/i18n/language-names';
import { routing } from '@/i18n/routing';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { useBrowserTimeZone } from '@/lib/time/browser-time-zone';
import type { TimeZoneGroup } from '@/lib/time/time-zones';
import { saveProfile } from '../profile-actions';

export interface ProfileFormProps {
  readonly profile: ProfileResponse;
  readonly timeZones: readonly TimeZoneGroup[];
  readonly timeZoneAliases: Readonly<Record<string, string>>;
  readonly displayNameMaxLength: number;
  /** Where to go once saved. Without it the form stays and says so. */
  readonly next?: string | undefined;
}

export function ProfileForm({
  profile,
  timeZones,
  timeZoneAliases,
  displayNameMaxLength,
  next,
}: ProfileFormProps) {
  const t = useTranslations('Profile');
  const locale = useLocale();
  const [state, action, isPending] = useActionState<ActionState<'saved'>, FormData>(
    saveProfile,
    IDLE,
  );
  const [chosenTimeZone, setChosenTimeZone] = useState(profile.timeZone);
  const browserTimeZone = useBrowserTimeZone();
  // Suggest the device's zone until the person has one saved or picks another.
  const suggestion =
    browserTimeZone === null ? '' : (timeZoneAliases[browserTimeZone] ?? browserTimeZone);
  const fieldErrors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-5">
      <FormError state={state} />
      {state.status === 'success' ? <Alert tone="success">{t('saved')}</Alert> : null}
      {next === undefined ? null : <input type="hidden" name="next" value={next} />}
      <FormField
        label={t('displayName')}
        hint={t('displayNameHint')}
        error={fieldErrors.displayName}
      >
        <Input
          name="displayName"
          autoComplete="name"
          required
          maxLength={displayNameMaxLength}
          defaultValue={profile.displayName ?? ''}
        />
      </FormField>
      <FormField label={t('timeZone')} hint={t('timeZoneHint')} error={fieldErrors.timeZone}>
        <Select
          name="timeZone"
          required
          value={chosenTimeZone ?? suggestion}
          onChange={(event) => {
            setChosenTimeZone(event.target.value);
          }}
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
      </FormField>
      <FormField label={t('locale')} hint={t('localeHint')} error={fieldErrors.locale}>
        <Select name="locale" required defaultValue={profile.locale ?? locale}>
          {routing.locales.map((value) => (
            <option key={value} value={value} lang={value}>
              {LANGUAGE_NAMES[value]}
            </option>
          ))}
        </Select>
      </FormField>
      <SubmitButton>{next === undefined ? t('save') : t('saveAndContinue')}</SubmitButton>
    </ActionForm>
  );
}
