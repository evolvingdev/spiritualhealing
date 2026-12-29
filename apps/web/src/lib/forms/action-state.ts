import type { Messages } from 'next-intl';
import type { ApiErrorCode, ApiFailure } from '@/lib/api/api-client';

export type ErrorKey = keyof Messages['Errors'];
export type FieldErrorKey = keyof Messages['FieldErrors'];

/**
 * What a server action tells its form. Actions return message keys, never text, so every string
 * is translated in the component (ADR 0015). `values` echoes back safe fields (never passwords or
 * codes) so the form keeps the user's input after an error (CLAUDE.md, Forms).
 */
export type ActionState<Success extends string = string> =
  | { readonly status: 'idle' }
  | {
      readonly status: 'success';
      readonly message: Success;
      /** Data the next step of the form needs, e.g. the email a code was sent to. */
      readonly values?: Readonly<Record<string, string>>;
    }
  | {
      readonly status: 'error';
      readonly error: ErrorKey;
      readonly fieldErrors: Readonly<Record<string, FieldErrorKey>>;
      readonly values: Readonly<Record<string, string>>;
    };

export const IDLE: ActionState<never> = { status: 'idle' };

export function actionError(
  error: ErrorKey,
  options: {
    readonly fieldErrors?: Readonly<Record<string, FieldErrorKey>>;
    readonly values?: Readonly<Record<string, string>>;
  } = {},
): ActionState<never> {
  return {
    status: 'error',
    error,
    fieldErrors: options.fieldErrors ?? {},
    values: options.values ?? {},
  };
}

const API_ERROR_KEYS: Readonly<Record<ApiErrorCode, ErrorKey>> = {
  validation_error: 'validation_error',
  authentication_required: 'authentication_required',
  forbidden: 'forbidden',
  mfa_required: 'mfa_required',
  reauthentication_required: 'reauthentication_required',
  policy_acceptance_required: 'policy_acceptance_required',
  policy_version_outdated: 'policy_version_outdated',
  consent_required: 'consent_required',
  mfa_factor_required: 'mfa_factor_required',
  password_rejected: 'password_rejected',
  practitioner_profile_incomplete: 'practitioner_profile_incomplete',
  limit_reached: 'limit_reached',
  profile_incomplete: 'profile_incomplete',
  slot_unavailable: 'slot_unavailable',
  invalid_booking_state: 'invalid_booking_state',
  booking_changed: 'booking_changed',
  idempotency_key_reused: 'idempotency_key_reused',
  payment_verification_failed: 'payment_verification_failed',
  payout_exceeds_due: 'payout_exceeds_due',
  payout_already_recorded: 'payout_already_recorded',
  account_deletion_blocked: 'account_deletion_blocked',
  not_found: 'not_found',
  payload_too_large: 'payload_too_large',
  rate_limited: 'rate_limited',
  service_unavailable: 'service_unavailable',
  internal_error: 'internal_error',
  network_error: 'network_error',
};

export function errorKeyForApiFailure(failure: ApiFailure): ErrorKey {
  return API_ERROR_KEYS[failure.code];
}
