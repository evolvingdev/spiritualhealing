'use client';

import { useTranslations } from 'next-intl';
import { useActionState, type ReactNode } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { CheckboxField } from '@/components/forms/checkbox-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Link } from '@/i18n/navigation';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { completeOnboarding } from '../actions';

/** Each consent is a separate, unticked checkbox (ADR 0016: itemised, explicit consent). */
export function OnboardingForm({ next }: { readonly next: string }) {
  const t = useTranslations('Onboarding');
  const [state, action, isPending] = useActionState<ActionState, FormData>(
    completeOnboarding,
    IDLE,
  );
  const fieldErrors = state.status === 'error' ? state.fieldErrors : {};
  const documentLink = (href: '/legal/terms' | '/legal/privacy') =>
    function DocumentLink(chunks: ReactNode) {
      return (
        <Link href={href} target="_blank" className="text-link underline">
          {chunks}
        </Link>
      );
    };
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-4">
      <FormError state={state} />
      <input type="hidden" name="next" value={next} />
      <CheckboxField name="adult_attestation" error={fieldErrors.adult_attestation}>
        {t('adultAttestation')}
      </CheckboxField>
      <CheckboxField name="terms_of_service" error={fieldErrors.terms_of_service}>
        {t.rich('acceptTerms', { terms: documentLink('/legal/terms') })}
      </CheckboxField>
      <CheckboxField name="privacy_notice" error={fieldErrors.privacy_notice}>
        {t.rich('acceptPrivacy', { privacy: documentLink('/legal/privacy') })}
      </CheckboxField>
      <SubmitButton width="full">{t('submit')}</SubmitButton>
    </ActionForm>
  );
}
