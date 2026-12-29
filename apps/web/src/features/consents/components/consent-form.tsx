'use client';

import type { ConsentPurposeDto } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { CheckboxField } from '@/components/forms/checkbox-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { TextLink } from '@/components/ui/text-link';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { grantConsent } from '../consent-actions';

export interface ConsentFormProps {
  readonly purpose: ConsentPurposeDto;
  /** The page that asks. */
  readonly returnTo: string;
}

const POINTS = ['what', 'who', 'optional', 'withdraw'] as const;

/**
 * Asks for one consent, on its own and never ticked in advance (ADR 0016). Changing any of these
 * words means raising the version in `packages/shared/src/consents/consent.schema.ts`.
 */
export function ConsentForm({ purpose, returnTo }: ConsentFormProps) {
  const t = useTranslations('Consent');
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    grantConsent,
    IDLE,
  );
  return (
    <div className="space-y-5">
      <ul className="list-disc space-y-2 ps-5 leading-7">
        {POINTS.map((point) => (
          <li key={point}>{t(`${purpose}_${point}`)}</li>
        ))}
      </ul>
      <p>
        <TextLink href="/legal/privacy" target="_blank">
          {t('readPrivacy')}
        </TextLink>
      </p>
      <ActionForm action={action} isPending={isPending} className="space-y-4">
        <FormError state={state} />
        <input type="hidden" name="purpose" value={purpose} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <CheckboxField
          name="agreed"
          error={state.status === 'error' ? state.fieldErrors.agreed : undefined}
        >
          {t(`${purpose}_agree`)}
        </CheckboxField>
        <SubmitButton>{t('agree')}</SubmitButton>
      </ActionForm>
    </div>
  );
}
