import { createHmac, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { parseBookingId, parsePaymentId, type ProviderPayment } from '@spiritualhealing/domain';
import type { ClientBooking, EarningsResponse, PaymentCheckout } from '@spiritualhealing/shared';
import postgres from 'postgres';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { PaymentSyncService } from '../src/payments/payment-sync.service.js';
import { ReconciliationJob } from '../src/payments/reconciliation.job.js';
import { RefundsService } from '../src/payments/refunds.service.js';
import { SettlementService } from '../src/payments/settlement.service.js';
import { ApiHarness, DAY_MS, HOUR_MS, SERVICE } from './support/api-harness.js';
import { expectErrorEnvelope } from './support/error-envelope.js';
import type { PaymentRow } from './support/identity-fixtures.js';
import { TEST_PAYMENT_SETTINGS } from './support/test-app.js';

const PRICE = SERVICE.priceMinor;
/** After the test commission of 15%. */
const EARNING = 127_500;

const hmac = (content: string, secret: string) =>
  createHmac('sha256', secret).update(content).digest('hex');

describe('payments (API)', () => {
  let api: ApiHarness;
  let call: ApiHarness['call'];
  let fixtures: ApiHarness['fixtures'];

  const provider = () => api.testApp.paymentProvider;
  const service = <T>(token: new (...args: never[]) => T): T => api.testApp.app.get<T>(token);

  const sync = async (bookingId: string): Promise<void> => {
    const { id } = await paymentOf(bookingId);
    const paymentId = parsePaymentId(id);
    if (paymentId !== null) {
      await service(PaymentSyncService).sync(paymentId);
    }
  };
  const withBookingId = async (
    bookingId: string,
    work: (id: NonNullable<ReturnType<typeof parseBookingId>>) => Promise<void>,
  ): Promise<void> => {
    const id = parseBookingId(bookingId);
    if (id !== null) {
      await work(id);
    }
  };
  const refund = (bookingId: string) =>
    withBookingId(bookingId, (id) => service(RefundsService).refundBooking(id));
  const settle = (bookingId: string) =>
    withBookingId(bookingId, (id) => service(SettlementService).settle(id));
  const paymentOf = async (bookingId: string): Promise<PaymentRow> => {
    const payment = await fixtures.paymentFor(bookingId);
    if (payment === undefined) {
      throw new Error('The booking has no payment');
    }
    return payment;
  };

  /** A held slot whose client has opened the checkout. */
  const checkingOut = async () => {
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
    const path = `/bookings/${id}`;
    const started = await call('post', `${path}/payment`, client.token);
    expect(started.status).toBe(200);
    const checkout = started.body as PaymentCheckout;
    const order = { id: checkout.orderId, amountMinor: PRICE, currency: 'INR' };
    return { client, practitioner, id, path, checkout, order };
  };

  const paid = async () => {
    const booking = await checkingOut();
    const payment = provider().addPayment(booking.order);
    await sync(booking.id);
    expect(await fixtures.bookingStatus(booking.id)).toBe('confirmed');
    return { ...booking, payment };
  };

  /** A session held long enough ago that the practitioner has been credited. */
  const settled = async () => {
    const booking = await paid();
    await fixtures.shiftBooking(booking.id, new Date(Date.now() - 2 * DAY_MS));
    await settle(booking.id);
    return booking;
  };

  const paymentEvent = (payment: ProviderPayment, event = 'payment.captured') => ({
    entity: 'event',
    event,
    payload: { payment: { entity: { id: payment.id, order_id: payment.orderId } } },
  });
  const deliver = (
    body: object,
    {
      eventId = `evt_${randomUUID()}`,
      signature = hmac(JSON.stringify(body), TEST_PAYMENT_SETTINGS.RAZORPAY_WEBHOOK_SECRET),
    } = {},
  ) =>
    call('post', '/webhooks/razorpay', undefined, body, {
      'X-Razorpay-Signature': signature,
      'X-Razorpay-Event-Id': eventId,
    });

  beforeAll(async () => {
    api = await ApiHarness.start({
      runtime: inject('runtimeDatabaseUrl'),
      fixtures: inject('fixturesDatabaseUrl'),
    });
    ({ call, fixtures } = api);
  });

  beforeEach(() => {
    api.testApp.clock.reset();
    provider().refundStatus = 'processed';
    provider().acceptsRepeatedReceipts = false;
  });

  afterAll(async () => {
    await api.stop();
  });

  describe('starting a payment', () => {
    it('opens one order for the booking’s own price, however often it is asked', async () => {
      const { client, path, checkout, id } = await checkingOut();
      expect(checkout).toMatchObject({
        provider: 'razorpay',
        keyId: TEST_PAYMENT_SETTINGS.RAZORPAY_KEY_ID,
        amountMinor: PRICE,
        currency: 'INR',
      });
      const again = await Promise.all(
        Array.from({ length: 4 }, () => call('post', `${path}/payment`, client.token)),
      );
      expect(again.map(({ body }) => body as PaymentCheckout)).toEqual([
        checkout,
        checkout,
        checkout,
        checkout,
      ]);
      const { id: paymentId } = await paymentOf(id);
      expect(await fixtures.countJobs('payments.sync', paymentId)).toBe(1);
      expect(JSON.stringify(checkout)).not.toContain(TEST_PAYMENT_SETTINGS.RAZORPAY_KEY_SECRET);
    });

    it('gives everyone the one order we track, even if Razorpay created several', async () => {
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
      provider().acceptsRepeatedReceipts = true;
      const started = await Promise.all(
        Array.from({ length: 5 }, () => call('post', `/bookings/${id}/payment`, client.token)),
      );
      const { provider_order_id: tracked } = await paymentOf(id);
      expect(started.map(({ body }) => (body as PaymentCheckout).orderId)).toEqual(
        started.map(() => tracked),
      );
    });

    it('survives Razorpay being down, and works on the next try', async () => {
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
      const path = `/bookings/${(held.body as ClientBooking).id}/payment`;
      provider().failNext();
      const failed = await call('post', path, client.token);
      expect(failed.status).toBe(503);
      expectErrorEnvelope(failed.body, 'service_unavailable');
      expect((await call('post', path, client.token)).status).toBe(200);
    });

    it('is refused once the hold has ended or the booking is paid', async () => {
      const late = await checkingOut();
      await fixtures.endHold(late.id);
      const ended = await call('post', `${late.path}/payment`, late.client.token);
      expect(ended.status).toBe(409);
      expectErrorEnvelope(ended.body, 'invalid_booking_state');

      const done = await paid();
      expect((await call('post', `${done.path}/payment`, done.client.token)).status).toBe(409);
    });
  });

  describe('the checkout’s result', () => {
    const verify = (
      { path, client }: Awaited<ReturnType<typeof checkingOut>>,
      paymentId: string,
      signedOrderId: string,
      secret: string = TEST_PAYMENT_SETTINGS.RAZORPAY_KEY_SECRET,
    ) =>
      call('post', `${path}/payment/verify`, client.token, {
        razorpayPaymentId: paymentId,
        razorpaySignature: hmac(`${signedOrderId}|${paymentId}`, secret),
      });

    it('confirms the booking at once when Razorpay agrees', async () => {
      const booking = await checkingOut();
      const { id: paymentId } = provider().addPayment(booking.order);
      const response = await verify(booking, paymentId, booking.order.id);
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: 'confirmed', holdExpiresAt: null });
      expect(await fixtures.ledgerOf(booking.id)).toEqual([{ kind: 'charge', amount: PRICE }]);
      expect(await fixtures.countJobs('payments.settle-booking', booking.id)).toBe(1);
    });

    it('is not believed on its own: a genuine signature without a payment confirms nothing', async () => {
      const booking = await checkingOut();
      const response = await verify(booking, 'pay_neverHappened', booking.order.id);
      expect(response.body).toMatchObject({ status: 'pending_payment' });
    });

    it('is refused with a forged signature, or one made for another order', async () => {
      const booking = await checkingOut();
      const { id: paymentId } = provider().addPayment(booking.order);
      const attempts = [
        await verify(booking, paymentId, booking.order.id, 'guessed-secret'),
        await verify(booking, paymentId, 'order_ofSomeoneElse'),
      ];
      for (const { status, body } of attempts) {
        expect(status).toBe(400);
        expectErrorEnvelope(body, 'payment_verification_failed');
      }
      expect(await fixtures.bookingStatus(booking.id)).toBe('pending_payment');
    });
  });

  describe('looking a payment up at Razorpay', () => {
    it.each([
      ['a paisa short', { amountMinor: PRICE - 1 }],
      ['in another currency', { currency: 'USD' }],
      ['only authorised', { status: 'authorized' }],
      ['failed', { status: 'failed' }],
      ['for another order', { orderId: 'order_other' }],
    ])('ignores one that is %s', async (_case, overrides) => {
      const { id, order } = await checkingOut();
      provider().addPayment(order, overrides);
      await sync(id);
      expect(await fixtures.bookingStatus(id)).toBe('pending_payment');
      expect(await fixtures.ledgerOf(id)).toEqual([]);
    });

    it('records the money once, however many lookups run together', async () => {
      const { id, order } = await checkingOut();
      provider().addPayment(order, { status: 'failed' });
      provider().addPayment(order);
      await Promise.all(Array.from({ length: 8 }, () => sync(id)));
      expect(await fixtures.bookingStatus(id)).toBe('confirmed');
      expect(await fixtures.ledgerOf(id)).toEqual([{ kind: 'charge', amount: PRICE }]);
      expect(await fixtures.countJobs('payments.settle-booking', id)).toBe(1);
    });

    it('gives the money back in full when it arrives after the slot was released', async () => {
      const { id, order, client, practitioner } = await checkingOut();
      await fixtures.endHold(id);
      const other = await api.readyClient();
      const taken = await call(
        'post',
        '/bookings',
        other.token,
        { serviceId: practitioner.serviceId, startsAt: api.indianTime(5, 9).toISOString() },
        { 'Idempotency-Key': randomUUID() },
      );
      expect(taken.status).toBe(201);

      const payment = provider().addPayment(order);
      await sync(id);
      expect(await fixtures.bookingStatus(id)).toBe('expired');
      expect(await fixtures.countJobs('bookings.refund', id)).toBe(1);
      await refund(id);
      expect(provider().refundsOf(payment.id)).toMatchObject([{ amountMinor: PRICE }]);
      expect(await fixtures.ledgerOf(id)).toEqual([
        { kind: 'charge', amount: PRICE },
        { kind: 'refund', amount: PRICE },
      ]);
      const receipt = await call('get', `/bookings/${id}/receipt`, client.token);
      expect(receipt.body).toMatchObject({ refundMinor: PRICE, refundStatus: 'processed' });
    });
  });

  describe('money refunded outside the app, in Razorpay’s dashboard', () => {
    it('never confirms a booking, and is not refunded a second time', async () => {
      const { id, order } = await checkingOut();
      const payment = provider().addPayment(order, { status: 'refunded' });
      await sync(id);
      expect(await fixtures.bookingStatus(id)).toBe('pending_payment');
      await refund(id);
      expect(provider().refundsOf(payment.id)).toEqual([]);
      expect(await paymentOf(id)).toMatchObject({ status: 'refunded' });
      expect(await fixtures.ledgerOf(id)).toEqual([
        { kind: 'charge', amount: PRICE },
        { kind: 'refund', amount: PRICE },
      ]);
    });

    it('cancels a confirmed booking, so that the practitioner is not paid from it', async () => {
      const { id, client, path, payment } = await paid();
      provider().refundOutside(payment.id);
      await sync(id);
      expect((await call('get', path, client.token)).body).toMatchObject({
        status: 'cancelled',
        cancelledBy: 'admin',
        refundMinor: PRICE,
      });
      await fixtures.shiftBooking(id, new Date(Date.now() - 2 * DAY_MS));
      await settle(id);
      expect(await fixtures.ledgerOf(id)).toEqual([
        { kind: 'charge', amount: PRICE },
        { kind: 'refund', amount: PRICE },
      ]);
    });
  });

  describe('POST /webhooks/razorpay', () => {
    it('queues one lookup per event, and trusts nothing the event says', async () => {
      const { id, order } = await checkingOut();
      const payment = provider().addPayment(order, { status: 'failed' });
      const event = paymentEvent(payment);
      const eventId = `evt_${randomUUID()}`;
      const { id: paymentId } = await paymentOf(id);
      const before = await fixtures.countJobs('payments.sync', paymentId);

      const deliveries = await Promise.all(
        Array.from({ length: 5 }, () => deliver(event, { eventId })),
      );
      expect(deliveries.map(({ status }) => status)).toEqual([204, 204, 204, 204, 204]);
      expect(await fixtures.countJobs('payments.sync', paymentId)).toBe(before + 1);
      // "payment.captured" was claimed, but Razorpay's API says the payment failed.
      await sync(id);
      expect(await fixtures.bookingStatus(id)).toBe('pending_payment');
    });

    it('ends in the same state when events arrive in the wrong order', async () => {
      const { id, order } = await checkingOut();
      const failed = provider().addPayment(order, { status: 'failed' });
      const captured = provider().addPayment(order);
      await deliver(paymentEvent(captured, 'order.paid'));
      await sync(id);
      await deliver(paymentEvent(captured, 'payment.authorized'));
      await deliver(paymentEvent(failed, 'payment.failed'));
      await sync(id);
      expect(await fixtures.bookingStatus(id)).toBe('confirmed');
      expect(await fixtures.ledgerOf(id)).toHaveLength(1);
    });

    it('refuses anything not signed with our secret, before looking at it', async () => {
      const { id, order } = await checkingOut();
      const event = paymentEvent(provider().addPayment(order));
      const genuine = JSON.stringify(event);
      const signature = hmac(genuine, TEST_PAYMENT_SETTINGS.RAZORPAY_WEBHOOK_SECRET);
      const { id: paymentId } = await paymentOf(id);
      const before = await fixtures.countJobs('payments.sync', paymentId);

      const server: Server = api.testApp.app.getHttpServer();
      const altered = await request(server)
        .post('/api/v1/webhooks/razorpay')
        .set('Content-Type', 'application/json')
        .set('X-Razorpay-Signature', signature)
        .set('X-Razorpay-Event-Id', 'evt_altered')
        .send(`${genuine} `);
      const attempts = [
        altered,
        await deliver(event, { signature: hmac(genuine, 'guessed-secret') }),
        await deliver(event, { signature: '' }),
        await call('post', '/webhooks/razorpay', undefined, event),
      ];
      for (const { status, body } of attempts) {
        expect(status).toBe(401);
        expectErrorEnvelope(body, 'authentication_required');
      }
      expect(await fixtures.countJobs('payments.sync', paymentId)).toBe(before);
    });

    it('accepts and ignores events about payments that are not ours', async () => {
      const event = {
        event: 'refund.processed',
        payload: { refund: { entity: { payment_id: 'pay_x' } } },
      };
      expect((await deliver(event)).status).toBe(204);
    });
  });

  describe('refunds', () => {
    it('follow a cancellation automatically, once, even if Razorpay fails halfway', async () => {
      const { id, path, client, payment } = await paid();
      expect((await call('post', `${path}/cancel`, client.token)).status).toBe(200);
      expect(await fixtures.countJobs('bookings.refund', id)).toBe(1);

      provider().failNext();
      await expect(refund(id)).rejects.toThrow('Razorpay request failed');
      expect(await paymentOf(id)).toMatchObject({
        status: 'refund_pending',
        refund_status: 'pending',
      });
      await Promise.all([refund(id), refund(id), refund(id)]);
      await refund(id);
      expect(provider().refundsOf(payment.id)).toHaveLength(1);
      expect(await paymentOf(id)).toMatchObject({
        status: 'refunded',
        refund_status: 'processed',
        refund_minor: PRICE,
      });
      expect(await fixtures.ledgerOf(id)).toEqual([
        { kind: 'charge', amount: PRICE },
        { kind: 'refund', amount: PRICE },
      ]);
    });

    it('stay pending until Razorpay has processed them', async () => {
      const { id, path, client } = await paid();
      await call('post', `${path}/cancel`, client.token);
      provider().refundStatus = 'pending';
      await refund(id);
      expect(await paymentOf(id)).toMatchObject({ refund_status: 'pending' });
      expect(await fixtures.countJobs('bookings.refund', id)).toBe(2);
      expect(await fixtures.ledgerOf(id)).toHaveLength(1);

      provider().settleRefunds();
      await sync(id);
      expect(await paymentOf(id)).toMatchObject({ status: 'refunded' });
    });

    it('do not happen when the client cancels inside 24 hours', async () => {
      const { id, path, client, payment } = await paid();
      await fixtures.shiftBooking(id, new Date(Date.now() + HOUR_MS));
      await call('post', `${path}/cancel`, client.token);
      await refund(id);
      expect(await fixtures.countJobs('bookings.refund', id)).toBe(0);
      expect(provider().refundsOf(payment.id)).toEqual([]);
    });

    it('are looked at again every night if they got stuck, like unfinished payments', async () => {
      const stuckRefund = await paid();
      await call('post', `${stuckRefund.path}/cancel`, stuckRefund.client.token);
      provider().failNext();
      await expect(refund(stuckRefund.id)).rejects.toThrow();
      const unfinished = await checkingOut();
      const { id: paymentId } = await paymentOf(unfinished.id);
      const refundJobs = await fixtures.countJobs('bookings.refund', stuckRefund.id);
      const syncJobs = await fixtures.countJobs('payments.sync', paymentId);

      await service(ReconciliationJob).run();
      expect(await fixtures.countJobs('bookings.refund', stuckRefund.id)).toBe(refundJobs + 1);
      expect(await fixtures.countJobs('payments.sync', paymentId)).toBe(syncJobs + 1);
    });
  });

  describe('the nightly check', () => {
    it('picks up settlements and refunds whose own job was lost', async () => {
      const overdue = await paid();
      await fixtures.shiftBooking(overdue.id, new Date(Date.now() - 3 * DAY_MS));
      const unrefunded = await paid();
      await call('post', `${unrefunded.path}/cancel`, unrefunded.client.token);
      const settleJobs = await fixtures.countJobs('payments.settle-booking', overdue.id);
      const refundJobs = await fixtures.countJobs('bookings.refund', unrefunded.id);

      await service(ReconciliationJob).run();
      expect(await fixtures.countJobs('payments.settle-booking', overdue.id)).toBe(settleJobs + 1);
      expect(await fixtures.countJobs('bookings.refund', unrefunded.id)).toBe(refundJobs + 1);

      await settle(overdue.id);
      await service(ReconciliationJob).run();
      expect(await fixtures.countJobs('payments.settle-booking', overdue.id)).toBe(settleJobs + 1);
    });
  });

  describe('settling a session', () => {
    it('waits a full day, then completes the booking and credits the practitioner once', async () => {
      const { id, practitioner } = await paid();
      const justEnded = new Date(Date.now() - HOUR_MS - DAY_MS + 60_000);
      await fixtures.shiftBooking(id, justEnded);
      await settle(id);
      expect(await fixtures.bookingStatus(id)).toBe('confirmed');
      expect(await fixtures.countJobs('payments.settle-booking', id)).toBe(2);

      await fixtures.shiftBooking(id, new Date(justEnded.getTime() - 120_000));
      await Promise.all([settle(id), settle(id)]);
      expect(await fixtures.bookingStatus(id)).toBe('completed');
      const earnings = await call('get', '/practitioner/earnings', practitioner.token);
      expect(earnings.body).toMatchObject({
        earnedMinor: EARNING,
        paidOutMinor: 0,
        dueMinor: EARNING,
        items: [{ kind: 'earning', amountMinor: EARNING, bookingId: id }],
        nextCursor: null,
      });
    });

    it('still pays the practitioner when the client cancelled too late', async () => {
      const { id, path, client } = await paid();
      await fixtures.shiftBooking(id, new Date(Date.now() + HOUR_MS));
      await call('post', `${path}/cancel`, client.token);
      await fixtures.shiftBooking(id, new Date(Date.now() - 2 * DAY_MS));
      await settle(id);
      expect(await fixtures.bookingStatus(id)).toBe('cancelled');
      expect(await fixtures.ledgerOf(id)).toContainEqual({ kind: 'earning', amount: EARNING });
    });

    it('pays nothing for a no-show an admin refunded', async () => {
      const { id, path } = await paid();
      const admin = await api.signIn('admin');
      await fixtures.shiftBooking(id, new Date(Date.now() - 2 * HOUR_MS));
      expect((await call('post', `/admin${path}/cancel`, admin.token)).status).toBe(200);
      await fixtures.shiftBooking(id, new Date(Date.now() - 2 * DAY_MS));
      await settle(id);
      expect(await fixtures.ledgerOf(id)).toEqual([{ kind: 'charge', amount: PRICE }]);
    });
  });

  describe('payouts', () => {
    const record = (token: string, body: object, key: string = randomUUID()) =>
      call('post', '/admin/payouts', token, body, { 'Idempotency-Key': key });

    it('lists what is due, records a transfer once, and never more than is owed', async () => {
      const { practitioner } = await settled();
      const admin = await api.signIn('admin');
      const { userId: practitionerId } = practitioner.identity;
      const payout = { practitionerId, amountMinor: EARNING, bankReference: 'UTR-000123' };

      const tooMuch = await record(admin.token, { ...payout, amountMinor: EARNING + 1 });
      expect(tooMuch.status).toBe(409);
      expectErrorEnvelope(tooMuch.body, 'payout_exceeds_due');

      const key = randomUUID();
      const attempts = await Promise.all([
        record(admin.token, payout, key),
        record(admin.token, payout, key),
        record(admin.token, payout),
      ]);
      expect(attempts.map(({ status }) => status).toSorted()).toEqual(
        // Either the shared key wins, twice, or the separate request does.
        attempts[2].status === 201 ? [201, 409, 409] : [201, 201, 409],
      );

      const earnings = (await call('get', '/practitioner/earnings', practitioner.token))
        .body as EarningsResponse;
      expect(earnings).toMatchObject({ paidOutMinor: EARNING, dueMinor: 0 });
      expect(earnings.items.map(({ kind }) => kind)).toEqual(['payout', 'earning']);
      const events = await fixtures.auditEventsFor(practitionerId);
      expect(events.map(({ action }) => action)).toEqual(['admin.payout_recorded']);
    });

    it('refuses the same bank transfer twice, even as a new request', async () => {
      const { practitioner } = await settled();
      const admin = await api.signIn('admin');
      const { userId: practitionerId } = practitioner.identity;
      const payout = { practitionerId, amountMinor: 1000, bankReference: 'UTR-DUPLICATE' };
      expect((await record(admin.token, payout)).status).toBe(201);
      const again = await record(admin.token, { ...payout, bankReference: 'utr-duplicate' });
      expect(again.status).toBe(409);
      expectErrorEnvelope(again.body, 'payout_already_recorded');
    });

    it('shows admins every balance above zero, page by page', async () => {
      const [first, second] = await Promise.all([settled(), settled()]);
      const admin = await api.signIn('admin');
      const seen = new Map<string, number>();
      let cursor: string | null = '';
      while (cursor !== null) {
        const query: string = cursor === '' ? '' : `&cursor=${cursor}`;
        const page = await call('get', `/admin/payouts/due?limit=1${query}`, admin.token);
        expect(page.status).toBe(200);
        const body = page.body as {
          items: { practitionerId: string; dueMinor: number }[];
          nextCursor: string | null;
        };
        for (const { practitionerId, dueMinor } of body.items) {
          expect(seen.has(practitionerId)).toBe(false);
          seen.set(practitionerId, dueMinor);
        }
        cursor = body.nextCursor;
      }
      for (const { practitioner } of [first, second]) {
        expect(seen.get(practitioner.identity.userId)).toBe(EARNING);
      }
    });

    it('answers 404 for someone who is not a practitioner', async () => {
      const admin = await api.signIn('admin');
      const payout = { practitionerId: randomUUID(), amountMinor: 100, bankReference: 'UTR1' };
      expect((await record(admin.token, payout)).status).toBe(404);
    });
  });

  describe('who may do what', () => {
    it('answers 404 for paying, verifying or reading the receipt of someone else’s booking', async () => {
      const { path, client, payment } = await paid();
      const stranger = await api.readyClient();
      const attempts = [
        await call('post', `${path}/payment`, stranger.token),
        await call('post', `${path}/payment/verify`, stranger.token, {
          razorpayPaymentId: payment.id,
          razorpaySignature: 'a'.repeat(64),
        }),
        await call('get', `${path}/receipt`, stranger.token),
      ];
      expect(attempts.map(({ status }) => status)).toEqual([404, 404, 404]);
      expect((await call('get', `${path}/receipt`, client.token)).body).toMatchObject({
        receiptNumber: expect.stringMatching(/^SPR-\d{6,}$/) as string,
        amountMinor: PRICE,
        taxMinor: 0,
        refundMinor: 0,
        refundStatus: null,
        paymentReference: payment.id,
      });
    });

    it.each([
      ['client', 'get', '/practitioner/earnings'],
      ['client', 'get', '/admin/payouts/due'],
      ['practitioner', 'get', '/admin/payouts/due'],
      ['practitioner', 'post', '/admin/payouts'],
      ['practitioner', 'post', `/bookings/${randomUUID()}/payment`],
    ] as const)('keeps a %s out of %s %s', async (role, method, path) => {
      const { token } = await api.signIn(role);
      const response = await call(method, path, token);
      expect(response.status).toBe(403);
      expectErrorEnvelope(response.body, 'forbidden');
      expect((await call(method, path)).status).toBe(401);
    });

    it('does not let even the API’s own database role rewrite the ledger', async () => {
      const runtime = postgres(inject('runtimeDatabaseUrl'), { max: 1 });
      try {
        for (const table of ['ledger_entries', 'payouts']) {
          await expect(runtime.unsafe(`update app.${table} set amount_minor = 1`)).rejects.toThrow(
            /permission denied/,
          );
          await expect(runtime.unsafe(`delete from app.${table}`)).rejects.toThrow(
            /permission denied/,
          );
        }
      } finally {
        await runtime.end();
      }
    });

    it('never logs a key, a secret or a signature', () => {
      const logs = api.testApp.logs();
      expect(logs).not.toContain(TEST_PAYMENT_SETTINGS.RAZORPAY_KEY_SECRET);
      expect(logs).not.toContain(TEST_PAYMENT_SETTINGS.RAZORPAY_WEBHOOK_SECRET);
      expect(logs).not.toMatch(/razorpay.?signature/i);
    });
  });
});
