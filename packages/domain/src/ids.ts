declare const brand: unique symbol;

type Brand<Value, Name extends string> = Value & { readonly [brand]: Name };

export type UserId = Brand<string, 'UserId'>;
/** A Supabase sign-in session, not a session with a practitioner. */
export type SessionId = Brand<string, 'SessionId'>;
/** Something a practitioner offers, such as a 60-minute reading. */
export type ServiceId = Brand<string, 'ServiceId'>;
export type AvailabilityExceptionId = Brand<string, 'AvailabilityExceptionId'>;
export type BookingId = Brand<string, 'BookingId'>;
export type PaymentId = Brand<string, 'PaymentId'>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function parseUserId(value: string): UserId | null {
  // Branding is the point of this function: the cast is only reached after the format check.
  return isUuid(value) ? (value as UserId) : null;
}

export function parseSessionId(value: string): SessionId | null {
  // Branding is the point of this function: the cast is only reached after the format check.
  return isUuid(value) ? (value as SessionId) : null;
}

export function parseServiceId(value: string): ServiceId | null {
  // Branding is the point of this function: the cast is only reached after the format check.
  return isUuid(value) ? (value as ServiceId) : null;
}

export function parseAvailabilityExceptionId(value: string): AvailabilityExceptionId | null {
  // Branding is the point of this function: the cast is only reached after the format check.
  return isUuid(value) ? (value as AvailabilityExceptionId) : null;
}

export function parseBookingId(value: string): BookingId | null {
  // Branding is the point of this function: the cast is only reached after the format check.
  return isUuid(value) ? (value as BookingId) : null;
}

export function parsePaymentId(value: string): PaymentId | null {
  // Branding is the point of this function: the cast is only reached after the format check.
  return isUuid(value) ? (value as PaymentId) : null;
}
