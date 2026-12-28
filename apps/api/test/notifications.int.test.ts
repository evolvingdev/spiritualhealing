import { randomUUID } from 'node:crypto';
import { parseBookingId, parsePaymentId } from '@spiritualhealing/domain';
import type { ClientBooking, PaymentCheckout } from '@spiritualhealing/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import type {
  NotificationKind,
  NotificationRecipient,
} from '../src/bookings/booking-notification.job.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { PaymentSyncService } from '../src/payments/payment-sync.service.js';
import { RefundsService } from '../src/payments/refunds.service.js';
import { ApiHarness, DAY_MS, HOUR_MS, SERVICE } from './support/api-harness.js';

describe('emails about bookings', () => {
  let api: ApiHarness;
  let call: ApiHarness['call'];
  let fixtures: ApiHarness['fixtures'];

  const notify = async (
    bookingId: string,
    kind: NotificationKind,
    recipient: NotificationRecipient,
  ): Promise<void> => {
    const id = parseBookingId(bookingId);
    if (id !== null) {
      await api.testApp.app.get(NotificationsService).notify(id, kind, recipient);
    }
  };
  const inbox = (address: string) => api.testApp.emailSender.sentTo(address);

  /** Paid through the real payment flow, so that everything it queues is queued. */
  const paid = async () => {
    const [client, practitioner] = await Promise.all([
      api.readyClient(),
      api.publishPractitioner(),
    ]);
    const held = await call(
      'post',
      '/bookings',
      client.token,
      { serviceId: practitioner.serviceId, startsAt: api.indianTime(5, 9).toISOString() },
      { 'Idempotency-Key': randomUUID() },
    );
    const { id } = held.body as ClientBooking;
    const started = await call('post', `/bookings/${id}/payment`, client.token);
    const { orderId, amountMinor } = started.body as PaymentCheckout;
    api.testApp.paymentProvider.addPayment({ id: orderId, amountMinor, currency: 'INR' });
    const payment = await fixtures.paymentFor(id);
    const paymentId = parsePaymentId(payment?.id ?? '');
    if (paymentId !== null) {
      await api.testApp.app.get(PaymentSyncService).sync(paymentId);
    }
    return { client, practitioner, id, path: `/bookings/${id}` };
  };

  beforeAll(async () => {
    api = await ApiHarness.start({
      runtime: inject('runtimeDatabaseUrl'),
      fixtures: inject('fixturesDatabaseUrl'),
    });
    ({ call, fixtures } = api);
  });

  beforeEach(() => {
    api.testApp.clock.reset();
  });

  afterAll(async () => {
    await api.stop();
  });

  it('are queued with the change itself: confirmation and two reminders, for each side', async () => {
    const { id, client, path } = await paid();
    expect(await fixtures.countJobs('bookings.notify', id)).toBe(6);
    await call('post', `${path}/reschedule`, client.token, {
      startsAt: api.indianTime(8, 9).toISOString(),
    });
    expect(await fixtures.countJobs('bookings.notify', id)).toBe(12);
    await call('post', `${path}/cancel`, client.token);
    expect(await fixtures.countJobs('bookings.notify', id)).toBe(14);
  });

  it('say when, in the reader’s language and zone, and nothing about what or with whom', async () => {
    const { id, client, practitioner } = await paid();
    await call('patch', '/me/profile', client.token, { locale: 'hi-IN' });
    await notify(id, 'confirmed', 'client');
    await notify(id, 'confirmed', 'practitioner');

    const [toClient] = inbox(client.identity.email);
    const [toPractitioner] = inbox(practitioner.identity.email);
    expect(toClient?.subject).toBe('आपका सत्र पक्का हो गया है');
    expect(toClient?.text).toContain('https://app.spiriteal.test/hi-IN/account');
    expect(toPractitioner?.text).toMatch(/9:00\s?am.*IST/i);
    for (const email of [toClient, toPractitioner]) {
      const everything = `${email?.subject ?? ''} ${email?.text ?? ''}`;
      expect(everything).not.toContain(SERVICE.title);
      expect(everything).not.toMatch(/Ravi|Asha|meet\.google\.com|Meditation/);
    }
  });

  it('are sent once, however often the job runs, and again after a failure', async () => {
    const { id, client } = await paid();
    api.testApp.emailSender.failNext();
    await expect(notify(id, 'confirmed', 'client')).rejects.toThrow('provider is down');
    expect(inbox(client.identity.email)).toHaveLength(0);
    await notify(id, 'confirmed', 'client');
    await notify(id, 'confirmed', 'client');
    expect(inbox(client.identity.email)).toHaveLength(1);
  });

  it('never bring old news', async () => {
    const { id, client, path } = await paid();
    await notify(id, 'reminder_day_before', 'client');
    await call('post', `${path}/cancel`, client.token);
    await notify(id, 'confirmed', 'client');
    await notify(id, 'reminder_hour_before', 'client');
    expect(inbox(client.identity.email)).toEqual([]);

    await notify(id, 'cancelled', 'client');
    expect(inbox(client.identity.email)).toMatchObject([
      { text: expect.stringContaining('refund') as string },
    ]);
  });

  it('remind each side a day and an hour before', async () => {
    const { id, client } = await paid();
    await fixtures.shiftBooking(id, new Date(Date.now() + DAY_MS));
    await notify(id, 'reminder_day_before', 'client');
    await notify(id, 'reminder_hour_before', 'client');
    await fixtures.shiftBooking(id, new Date(Date.now() + HOUR_MS));
    await notify(id, 'reminder_hour_before', 'client');
    expect(inbox(client.identity.email).map(({ subject }) => subject)).toEqual([
      'Your session is tomorrow',
      'Your session starts in an hour',
    ]);
  });

  it('confirm a refund to the client only, once it has really been made', async () => {
    const { id, client, path } = await paid();
    await call('post', `${path}/cancel`, client.token);
    const before = await fixtures.countJobs('bookings.notify', id);
    const bookingId = parseBookingId(id);
    if (bookingId !== null) {
      await api.testApp.app.get(RefundsService).refundBooking(bookingId);
    }
    expect(await fixtures.countJobs('bookings.notify', id)).toBe(before + 1);
    await notify(id, 'refund_processed', 'client');
    expect(inbox(client.identity.email).at(-1)?.text).toContain('₹1,500.00');
  });

  it('are not sent to someone whose account is gone, nor addresses logged', async () => {
    const { id, client } = await paid();
    await fixtures.deleteUser(client.identity.userId);
    await notify(id, 'confirmed', 'client');
    expect(inbox(client.identity.email)).toEqual([]);
    expect(api.testApp.logs()).not.toContain('@example.test');
  });
});
