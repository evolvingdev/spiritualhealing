import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { DisabledEmailSender } from './disabled-email-sender.js';
import { EMAIL_SENDER, type EmailSender } from './email-sender.js';
import { MailpitEmailSender } from './mailpit-email-sender.js';
import { SesEmailSender } from './ses-email-sender.js';

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_SENDER,
      inject: [APP_CONFIG],
      useFactory: ({ email }: AppConfig): EmailSender => {
        switch (email?.kind) {
          case 'ses':
            return new SesEmailSender(email.region, email.from);
          case 'mailpit':
            return new MailpitEmailSender(email.url, email.from);
          case undefined:
            return new DisabledEmailSender();
        }
      },
    },
  ],
  exports: [EMAIL_SENDER],
})
export class EmailModule {}
