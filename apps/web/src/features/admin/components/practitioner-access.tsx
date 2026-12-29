'use client';

import type { ManagedUserResponse, RoleDto } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { TextLink } from '@/components/ui/text-link';
import { IDLE } from '@/lib/forms/action-state';
import {
  changePractitionerRole,
  changeVisibility,
  lookUpUser,
  type AdminUserState,
  type VisibilityState,
} from '../actions';

/** Look up a member, then manage what they may do. The API audits every step. */
export function PractitionerAccess() {
  const t = useTranslations();
  const [lookup, lookUp] = useActionState<AdminUserState, FormData>(lookUpUser, IDLE);
  const [change, applyChange] = useActionState<AdminUserState, FormData>(
    changePractitionerRole,
    IDLE,
  );
  // A role change returns the account's updated roles; it applies only to the account looked up.
  const isChangeForLookedUpUser =
    change.user !== undefined && change.user.userId === lookup.user?.userId;
  const user = isChangeForLookedUpUser ? change.user : lookup.user;
  return (
    <div className="space-y-6">
      <form action={lookUp} className="space-y-4" noValidate>
        {lookup.status === 'error' && lookup.error === 'not_found' ? (
          <Alert tone="info">{t('Admin.notFound')}</Alert>
        ) : (
          <FormError state={lookup} />
        )}
        <FormField
          label={t('Fields.email')}
          error={lookup.status === 'error' ? lookup.fieldErrors.email : undefined}
        >
          <Input
            name="email"
            type="email"
            autoComplete="off"
            required
            defaultValue={lookup.status === 'idle' ? undefined : lookup.values?.email}
          />
        </FormField>
        <SubmitButton>{t('Admin.lookupSubmit')}</SubmitButton>
      </form>

      {user === undefined ? null : (
        <section
          aria-labelledby="admin-result"
          className="space-y-5 rounded-control border border-border p-4"
        >
          <h2 id="admin-result" className="text-lg font-semibold">
            {t('Admin.result')}
          </h2>
          {isChangeForLookedUpUser && change.status === 'success' && change.message !== 'found' ? (
            <Alert tone="success">
              {t(change.message === 'granted' ? 'Admin.granted' : 'Admin.revoked')}
            </Alert>
          ) : null}
          {change.status === 'error' && (change.user === undefined || isChangeForLookedUpUser) ? (
            <FormError state={change} />
          ) : null}
          <Role user={user} applyChange={applyChange} />
          {user.isSuspended === null ? null : (
            <Visibility key={user.userId} userId={user.userId} isSuspended={user.isSuspended} />
          )}
          <Bookings user={user} />
        </section>
      )}
    </div>
  );
}

interface RoleProps {
  readonly user: ManagedUserResponse;
  readonly applyChange: (formData: FormData) => void;
}

function Role({ user, applyChange }: RoleProps) {
  const t = useTranslations();
  const roleName = (role: RoleDto): string => t(`Account.role_${role}`);
  const isPractitioner = user.roles.includes('practitioner');
  return (
    <div className="space-y-3">
      <p>
        {t('Admin.currentRoles', {
          roles: user.roles.length === 0 ? t('Admin.noRoles') : user.roles.map(roleName).join(', '),
        })}
      </p>
      {isPractitioner ? (
        <p className="text-sm text-muted-foreground">{t('Admin.revokeConsequence')}</p>
      ) : null}
      <form action={applyChange}>
        <input type="hidden" name="userId" value={user.userId} />
        <input type="hidden" name="change" value={isPractitioner ? 'revoke' : 'grant'} />
        <SubmitButton variant={isPractitioner ? 'danger' : 'primary'}>
          {t(isPractitioner ? 'Admin.revoke' : 'Admin.grant')}
        </SubmitButton>
      </form>
    </div>
  );
}

interface VisibilityProps {
  readonly userId: string;
  readonly isSuspended: boolean;
}

function Visibility({ userId, isSuspended: wasSuspended }: VisibilityProps) {
  const t = useTranslations('Admin');
  const [state, action] = useActionState<VisibilityState, FormData>(changeVisibility, IDLE);
  const isSuspended = state.practice?.isSuspended ?? wasSuspended;
  return (
    <div className="space-y-3 border-t border-border pt-5">
      <FormError state={state} />
      {state.status === 'success' ? <Alert tone="success">{t(state.message)}</Alert> : null}
      <p>{t(isSuspended ? 'isSuspended' : 'isNotSuspended')}</p>
      <form action={action}>
        <input type="hidden" name="userId" value={userId} />
        <input type="hidden" name="change" value={isSuspended ? 'reinstate' : 'suspend'} />
        <SubmitButton variant="secondary">{t(isSuspended ? 'reinstate' : 'suspend')}</SubmitButton>
      </form>
    </div>
  );
}

function Bookings({ user }: { readonly user: ManagedUserResponse }) {
  const t = useTranslations('Admin');
  const links = [
    ...(user.roles.includes('client')
      ? [{ label: t('asClient'), query: { clientId: user.userId } }]
      : []),
    ...(user.isSuspended === null
      ? []
      : [{ label: t('asPractitioner'), query: { practitionerId: user.userId } }]),
  ];
  return links.length === 0 ? null : (
    <ul className="flex flex-wrap gap-x-6 border-t border-border pt-3">
      {links.map(({ label, query }) => (
        <li key={label}>
          <TextLink
            href={{ pathname: '/admin/bookings', query }}
            className="inline-flex min-h-touch items-center"
          >
            {label}
          </TextLink>
        </li>
      ))}
    </ul>
  );
}
