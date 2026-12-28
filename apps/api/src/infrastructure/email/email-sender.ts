export interface Email {
  readonly to: string;
  readonly subject: string;
  /** Plain text. Logistics only: never health or spiritual details, or a service's name (ADR 0013). */
  readonly text: string;
}

export interface EmailSender {
  /** False when email is not configured, which only development and tests allow. */
  readonly isEnabled: boolean;
  send(email: Email): Promise<void>;
}

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');
