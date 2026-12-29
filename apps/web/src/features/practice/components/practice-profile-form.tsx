'use client';

import type { PractitionerProfileResponse } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { CheckboxGroup } from '@/components/forms/checkbox-group';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { TimeZoneSelect } from '@/components/forms/time-zone-select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import type { TimeZoneGroup } from '@/lib/time/time-zones';
import { savePracticeProfile } from '../profile-actions';

export interface PracticeProfileFormProps {
  readonly profile: Pick<PractitionerProfileResponse, 'displayName'> &
    Partial<PractitionerProfileResponse>;
  readonly languages: readonly { readonly value: string; readonly label: string }[];
  readonly timeZones: readonly TimeZoneGroup[];
  readonly timeZoneAliases: Readonly<Record<string, string>>;
}

export function PracticeProfileForm({
  profile,
  languages,
  timeZones,
  timeZoneAliases,
}: PracticeProfileFormProps) {
  const t = useTranslations('PracticeProfile');
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    savePracticeProfile,
    IDLE,
  );
  const errors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-6">
      <FormError state={state} />
      <FormField label={t('displayName')} hint={t('displayNameHint')} error={errors.displayName}>
        <Input name="displayName" required maxLength={80} defaultValue={profile.displayName} />
      </FormField>
      <FormField label={t('headline')} hint={t('headlineHint')} error={errors.headline}>
        <Input name="headline" required maxLength={120} defaultValue={profile.headline} />
      </FormField>
      <FormField label={t('bio')} hint={t('bioHint')} error={errors.bio}>
        <Textarea name="bio" required rows={8} maxLength={4000} defaultValue={profile.bio} />
      </FormField>
      <CheckboxGroup
        name="languages"
        legend={t('languages')}
        hint={t('languagesHint')}
        options={languages}
        selected={profile.languages ?? []}
        error={errors.languages}
      />
      <FormField label={t('specialities')} hint={t('specialitiesHint')} error={errors.specialities}>
        <Input name="specialities" defaultValue={profile.specialities?.join(', ')} />
      </FormField>
      <FormField label={t('timeZone')} hint={t('timeZoneHint')} error={errors.timeZone}>
        <TimeZoneSelect
          saved={profile.timeZone ?? null}
          timeZones={timeZones}
          aliases={timeZoneAliases}
        />
      </FormField>
      <FormField label={t('meetingUrl')} hint={t('meetingUrlHint')} error={errors.meetingUrl}>
        <Input
          name="meetingUrl"
          type="url"
          inputMode="url"
          autoComplete="off"
          maxLength={500}
          placeholder="https://"
          defaultValue={profile.meetingUrl ?? ''}
        />
      </FormField>
      <SubmitButton>{t('save')}</SubmitButton>
    </ActionForm>
  );
}
