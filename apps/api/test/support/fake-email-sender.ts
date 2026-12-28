import { ServiceUnavailableError } from '../../src/common/errors/app-error.js';
import type { Email, EmailSender } from '../../src/infrastructure/email/email-sender.js';

/** The email provider at the external boundary (ADR 0011): keeps what would have been sent. */
export class FakeEmailSender implements EmailSender {
  readonly isEnabled = true;
  readonly sent: Email[] = [];
  private failures = 0;

  failNext(): void {
    this.failures = 1;
  }

  sentTo(address: string): Email[] {
    return this.sent.filter(({ to }) => to === address);
  }

  send(email: Email): Promise<void> {
    if (this.failures > 0) {
      this.failures -= 1;
      return Promise.reject(new ServiceUnavailableError('The email provider is down'));
    }
    this.sent.push(email);
    return Promise.resolve();
  }
}
