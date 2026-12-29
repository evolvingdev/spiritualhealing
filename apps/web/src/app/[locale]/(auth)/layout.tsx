import type { ReactNode } from 'react';
import { ClientMessages } from '@/i18n/client-messages';

/** Translations for the sign-in, sign-up, verification and onboarding forms. */
export default function AuthLayout({ children }: { readonly children: ReactNode }) {
  return (
    <ClientMessages
      namespaces={[
        'ForgotPassword',
        'Mfa',
        'Onboarding',
        'ResetPassword',
        'SignIn',
        'SignInCode',
        'SignUp',
      ]}
    >
      {children}
    </ClientMessages>
  );
}
