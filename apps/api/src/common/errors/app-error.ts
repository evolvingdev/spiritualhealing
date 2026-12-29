import type { ErrorCode } from '@spiritualhealing/shared';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVICE_UNAVAILABLE = 503;

/**
 * Base for errors our own code throws on purpose. The message is for logs only; clients get the
 * generic public message for `code` (see `error-response.ts`).
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    internalMessage: string,
    options?: ErrorOptions,
  ) {
    super(internalMessage, options);
    this.name = new.target.name;
  }
}

export type AuthenticationFailureReason =
  | 'missing_or_malformed_token'
  | 'invalid_token'
  | 'inactive_session'
  | 'idle_timeout'
  | 'lifetime_exceeded'
  | 'invalid_webhook_signature';

/** Always the same public 401, whatever the reason, so callers cannot probe session state. */
export class AuthenticationError extends AppError {
  constructor(readonly reason: AuthenticationFailureReason) {
    super(HTTP_UNAUTHORIZED, 'authentication_required', `Authentication failed: ${reason}`);
  }
}

export type AuthorizationErrorCode =
  | 'forbidden'
  | 'mfa_required'
  | 'policy_acceptance_required'
  | 'reauthentication_required'
  | 'mfa_factor_required'
  | 'consent_required';

export class AuthorizationError extends AppError {
  constructor(code: AuthorizationErrorCode, internalMessage: string) {
    super(HTTP_FORBIDDEN, code, internalMessage);
  }
}

/** The person the data is about has not agreed to this use of it, or has withdrawn. */
export class ConsentRequiredError extends AuthorizationError {
  constructor(purpose: string) {
    super('consent_required', `No current consent for ${purpose}`);
  }
}

/** Input a downstream service rejected after our own schema accepted it. */
export class ValidationError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_BAD_REQUEST, 'validation_error', internalMessage);
  }
}

export class NotFoundError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_NOT_FOUND, 'not_found', internalMessage);
  }
}

/** The client acted on policy text that is no longer current; it must reload and show the new one. */
export class PolicyVersionOutdatedError extends AppError {
  constructor() {
    super(HTTP_CONFLICT, 'policy_version_outdated', 'Submitted policy versions are not current');
  }
}

/** Supabase refused the new password (too weak, or the same as the current one). */
export class PasswordRejectedError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_BAD_REQUEST, 'password_rejected', internalMessage);
  }
}

/** A practitioner profile is missing, or lacks something it needs for this step. */
export class PractitionerProfileIncompleteError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_CONFLICT, 'practitioner_profile_incomplete', internalMessage);
  }
}

/** The caller already has as many of these as one account may have. */
export class LimitReachedError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_CONFLICT, 'limit_reached', internalMessage);
  }
}

/** The client has not provided the name and time zone a booking needs. */
export class ProfileIncompleteError extends AppError {
  constructor() {
    super(HTTP_CONFLICT, 'profile_incomplete', 'The client has no display name or time zone');
  }
}

export class SlotUnavailableError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_CONFLICT, 'slot_unavailable', internalMessage);
  }
}

/** The booking's status or timing no longer allows this change. */
export class InvalidBookingStateError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_CONFLICT, 'invalid_booking_state', internalMessage);
  }
}

/** The caller decided on information about a booking that is no longer true. */
export class BookingChangedError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_CONFLICT, 'booking_changed', internalMessage);
  }
}

/** The same idempotency key arrived with different details. */
export class IdempotencyKeyReusedError extends AppError {
  constructor() {
    super(HTTP_CONFLICT, 'idempotency_key_reused', 'Idempotency key reused with other details');
  }
}

/** The checkout's signature does not match our order: the result did not come from the provider. */
export class PaymentVerificationError extends AppError {
  constructor() {
    super(HTTP_BAD_REQUEST, 'payment_verification_failed', 'Checkout signature mismatch');
  }
}

export class PayoutExceedsDueError extends AppError {
  constructor() {
    super(HTTP_CONFLICT, 'payout_exceeds_due', 'The payout is larger than the balance due');
  }
}

export class PayoutAlreadyRecordedError extends AppError {
  constructor() {
    super(HTTP_CONFLICT, 'payout_already_recorded', 'This bank reference is already recorded');
  }
}

/** Money or a session is still outstanding, or the account is an admin's. */
export class AccountDeletionBlockedError extends AppError {
  constructor(blocker: string) {
    super(HTTP_CONFLICT, 'account_deletion_blocked', `Account deletion blocked: ${blocker}`);
  }
}

export class RateLimitError extends AppError {
  constructor(internalMessage: string) {
    super(HTTP_TOO_MANY_REQUESTS, 'rate_limited', internalMessage);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(internalMessage: string, options?: ErrorOptions) {
    super(HTTP_SERVICE_UNAVAILABLE, 'service_unavailable', internalMessage, options);
  }
}
