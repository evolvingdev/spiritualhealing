import { describe, expect, it } from 'vitest';
import { writeNotification, type NotificationFacts } from './notification-text.js';

const facts = (overrides: Partial<NotificationFacts> = {}): NotificationFacts => ({
  kind: 'confirmed',
  recipient: 'client',
  startsAt: new Date('2027-01-10T12:30:00Z'),
  refundMinor: 0,
  locale: 'en-IN',
  timeZone: 'Asia/Kolkata',
  webBaseUrl: 'https://app.example.test',
  ...overrides,
});

describe('writeNotification', () => {
  it('says when, on the reader’s own clock, and names the zone', () => {
    const { text } = writeNotification(facts());
    expect(text).toMatch(/Sunday.*10 January.*2027.*6:00\s?pm.*IST/i);
    expect(text).toContain('https://app.example.test/account');
    const abroad = writeNotification(facts({ timeZone: 'America/New_York' }));
    expect(abroad.text).toMatch(/7:30\s?am/i);
  });

  it('writes in Hindi and links to the Hindi pages', () => {
    const { subject, text } = writeNotification(facts({ locale: 'hi-IN' }));
    expect(subject).toBe('आपका सत्र पक्का हो गया है');
    expect(text).toContain('https://app.example.test/hi-IN/account');
  });

  it('mentions a coming refund only to the client who is owed one', () => {
    const cancelled = { kind: 'cancelled', refundMinor: 150_000 } as const;
    expect(writeNotification(facts(cancelled)).text).toContain('refund');
    expect(writeNotification(facts({ ...cancelled, refundMinor: 0 })).text).not.toContain('refund');
    expect(
      writeNotification(facts({ ...cancelled, recipient: 'practitioner' })).text,
    ).not.toContain('refund');
  });

  it('shows a refund in rupees', () => {
    const { text } = writeNotification(facts({ kind: 'refund_processed', refundMinor: 150_050 }));
    expect(text).toContain('₹1,500.50');
  });
});
