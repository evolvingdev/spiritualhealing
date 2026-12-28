import type { LocaleDto } from '@spiritualhealing/shared';
import type {
  NotificationKind,
  NotificationRecipient,
} from '../bookings/booking-notification.job.js';

export interface NotificationFacts {
  readonly kind: NotificationKind;
  readonly recipient: NotificationRecipient;
  readonly startsAt: Date;
  readonly refundMinor: number;
  readonly locale: LocaleDto;
  readonly timeZone: string;
  readonly webBaseUrl: string;
}

export interface NotificationText {
  readonly subject: string;
  readonly text: string;
}

const PAISE_PER_RUPEE = 100;

interface Phrases {
  readonly subjects: Readonly<Record<NotificationKind, string>>;
  readonly sentence: (kind: NotificationKind, when: string, amount: string) => string;
  readonly refundComing: string;
  readonly openApp: string;
}

const PHRASES: Readonly<Record<LocaleDto, Phrases>> = {
  'en-IN': {
    subjects: {
      confirmed: 'Your session is confirmed',
      rescheduled: 'Your session has a new time',
      cancelled: 'Your session has been cancelled',
      refund_processed: 'Your refund has been sent',
      reminder_day_before: 'Your session is tomorrow',
      reminder_hour_before: 'Your session starts in an hour',
    },
    sentence: (kind, when, amount) => {
      switch (kind) {
        case 'confirmed':
          return `The session on ${when} is confirmed.`;
        case 'rescheduled':
          return `The session has moved to ${when}.`;
        case 'cancelled':
          return `The session on ${when} has been cancelled.`;
        case 'refund_processed':
          return `Your refund of ${amount} has been sent. Your bank may take a few days to show it.`;
        case 'reminder_day_before':
        case 'reminder_hour_before':
          return `A reminder: the session is on ${when}.`;
      }
    },
    refundComing: 'If a refund is due, it is on its way and we will write again once it is sent.',
    openApp: 'See the details in Spiriteal:',
  },
  'hi-IN': {
    subjects: {
      confirmed: 'आपका सत्र पक्का हो गया है',
      rescheduled: 'आपके सत्र का नया समय',
      cancelled: 'आपका सत्र रद्द हो गया है',
      refund_processed: 'आपका रिफ़ंड भेज दिया गया है',
      reminder_day_before: 'आपका सत्र कल है',
      reminder_hour_before: 'आपका सत्र एक घंटे में शुरू होगा',
    },
    sentence: (kind, when, amount) => {
      switch (kind) {
        case 'confirmed':
          return `${when} का सत्र पक्का हो गया है।`;
        case 'rescheduled':
          return `सत्र का नया समय: ${when}।`;
        case 'cancelled':
          return `${when} का सत्र रद्द कर दिया गया है।`;
        case 'refund_processed':
          return `आपका ${amount} का रिफ़ंड भेज दिया गया है। आपके बैंक में दिखने में कुछ दिन लग सकते हैं।`;
        case 'reminder_day_before':
        case 'reminder_hour_before':
          return `याद दिला दें: सत्र ${when} को है।`;
      }
    },
    refundComing: 'यदि कोई रिफ़ंड देय है, तो वह भेजा जा रहा है और भेजे जाने पर हम आपको फिर से लिखेंगे।',
    openApp: 'विवरण Spiriteal में देखें:',
  },
};

/**
 * Logistics only (ADR 0013): when, not what or with whom. A service's name or a practitioner's
 * could reveal beliefs or health to anyone who sees the inbox or a lock screen.
 */
export function writeNotification(facts: NotificationFacts): NotificationText {
  const { kind, recipient, startsAt, refundMinor, locale, timeZone, webBaseUrl } = facts;
  const phrases = PHRASES[locale];
  const amount = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR' }).format(
    refundMinor / PAISE_PER_RUPEE,
  );
  const paragraphs = [
    phrases.sentence(kind, formatInstant(startsAt, locale, timeZone), amount),
    ...(kind === 'cancelled' && recipient === 'client' && refundMinor > 0
      ? [phrases.refundComing]
      : []),
    `${phrases.openApp}\n${accountUrl(webBaseUrl, locale)}`,
  ];
  return { subject: phrases.subjects[kind], text: paragraphs.join('\n\n') };
}

/** Always names the zone, so nobody has to guess whose clock it is. */
function formatInstant(instant: Date, locale: LocaleDto, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  }).format(instant);
}

/** English pages carry no language prefix (ADR 0015). */
function accountUrl(webBaseUrl: string, locale: LocaleDto): string {
  return new URL(locale === 'en-IN' ? '/account' : `/${locale}/account`, webBaseUrl).toString();
}
