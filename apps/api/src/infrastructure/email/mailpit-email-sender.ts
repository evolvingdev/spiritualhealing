import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import type { Email, EmailSender } from './email-sender.js';

const REQUEST_TIMEOUT_MS = 5_000;

/** Local development: emails land in the Supabase stack's Mailpit, next to the sign-in emails. */
export class MailpitEmailSender implements EmailSender {
  readonly isEnabled = true;

  constructor(
    private readonly url: string,
    private readonly from: string,
  ) {}

  async send({ to, subject, text }: Email): Promise<void> {
    const response = await fetch(new URL('/api/v1/send', this.url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: { Email: this.from },
        To: [{ Email: to }],
        Subject: subject,
        Text: text,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    await response.body?.cancel();
    if (!response.ok) {
      throw new ServiceUnavailableError(`Mailpit responded ${response.status}`);
    }
  }
}
