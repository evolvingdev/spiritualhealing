import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import type { Email, EmailSender } from './email-sender.js';

const CHARSET = 'UTF-8';
const CONNECTION_TIMEOUT_MS = 2_000;
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_ATTEMPTS = 2;

/** Amazon SES in Mumbai (ADR 0013). Credentials come from the task's role, never from settings. */
export class SesEmailSender implements EmailSender {
  readonly isEnabled = true;
  private readonly client: SESv2Client;

  constructor(
    region: string,
    private readonly from: string,
  ) {
    this.client = new SESv2Client({
      region,
      maxAttempts: MAX_ATTEMPTS,
      requestHandler: {
        connectionTimeout: CONNECTION_TIMEOUT_MS,
        requestTimeout: REQUEST_TIMEOUT_MS,
      },
    });
  }

  async send({ to, subject, text }: Email): Promise<void> {
    try {
      await this.client.send(
        new SendEmailCommand({
          FromEmailAddress: this.from,
          Destination: { ToAddresses: [to] },
          Content: {
            Simple: {
              Subject: { Data: subject, Charset: CHARSET },
              Body: { Text: { Data: text, Charset: CHARSET } },
            },
          },
        }),
      );
    } catch (error) {
      // SES names the address in some errors, so the original is not kept as the cause.
      const name = error instanceof Error ? error.name : 'unknown error';
      throw new ServiceUnavailableError(`SES did not accept an email: ${name}`);
    }
  }
}
