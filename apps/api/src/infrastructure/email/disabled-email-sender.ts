import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import type { EmailSender } from './email-sender.js';

/** Used when no email provider is set up. Production refuses to start without one. */
export class DisabledEmailSender implements EmailSender {
  readonly isEnabled = false;

  send(): Promise<void> {
    return Promise.reject(new ServiceUnavailableError('Email is not configured'));
  }
}
