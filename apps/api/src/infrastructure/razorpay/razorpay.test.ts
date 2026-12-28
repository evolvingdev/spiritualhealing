import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import { loadConfig } from '../../config/app-config.js';
import { isValidCheckoutSignature, isValidWebhookSignature } from './razorpay-signatures.js';
import { RazorpayClient } from './razorpay.client.js';

const RECEIPT = '3f2b8c1e-7d4a-4b6e-9c1f-2a5d8e7b9c01';
const ORDER = { receipt: RECEIPT, amountMinor: 150_000, currency: 'INR' };
const ORDER_BODY = { id: 'order_1', amount: 150_000, currency: 'INR', receipt: RECEIPT };

const config = (payments: Record<string, string>) =>
  loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://app_runtime:x@db.example.test/postgres',
    SUPABASE_URL: 'https://project.supabase.test',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
    ...payments,
  });
const CONFIGURED = config({
  RAZORPAY_KEY_ID: 'rzp_test_abc',
  RAZORPAY_KEY_SECRET: 'key-secret',
  RAZORPAY_WEBHOOK_SECRET: 'webhook-secret',
  PLATFORM_COMMISSION_PERCENT: '15',
});

describe('RazorpayClient', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const client = new RazorpayClient(CONFIGURED);
  const respond = (status: number, body: unknown) =>
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
  const requests = () =>
    fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? ''} ${url as string}`);

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('creates an order for our amount, authenticated with the key', async () => {
    respond(200, { items: [] });
    respond(200, ORDER_BODY);
    expect(await client.openOrder(ORDER)).toEqual({
      id: 'order_1',
      amountMinor: 150_000,
      currency: 'INR',
    });
    const [, init] = fetchMock.mock.calls[1] ?? [];
    expect(JSON.parse(init?.body as string)).toEqual({
      receipt: RECEIPT,
      amount: 150_000,
      currency: 'INR',
    });
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      `Basic ${Buffer.from('rzp_test_abc:key-secret').toString('base64')}`,
    );
  });

  it('reuses the order a receipt already has, without creating another', async () => {
    respond(200, { items: [ORDER_BODY] });
    expect((await client.openOrder(ORDER)).id).toBe('order_1');
    expect(requests()).toEqual([`GET https://api.razorpay.com/v1/orders?receipt=${RECEIPT}`]);
  });

  it('uses the other request’s order when two race and Razorpay refuses the second', async () => {
    respond(200, { items: [] });
    respond(400, { error: { code: 'BAD_REQUEST_ERROR' } });
    respond(200, { items: [ORDER_BODY] });
    expect((await client.openOrder(ORDER)).id).toBe('order_1');
  });

  it('asks for a refund once, under our refund ID', async () => {
    respond(200, { items: [] });
    respond(200, { id: 'rfnd_1', status: 'pending', receipt: RECEIPT });
    const refund = { providerPaymentId: 'pay_1', refundId: RECEIPT, amountMinor: 500 };
    expect(await client.refund(refund)).toEqual({ id: 'rfnd_1', status: 'pending' });
    const [, init] = fetchMock.mock.calls[1] ?? [];
    expect(new Headers(init?.headers).get('X-Refund-Idempotency')).toBe(RECEIPT);

    respond(200, { items: [{ id: 'rfnd_1', status: 'processed', receipt: RECEIPT }] });
    expect(await client.refund(refund)).toEqual({ id: 'rfnd_1', status: 'processed' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['an error', () => respond(500, { error: { description: 'card 4111' } })],
    ['an unexpected body', () => respond(200, { surprise: true })],
    ['no connection', () => fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'))],
  ])('reports %s as unavailable, without quoting it', async (_case, arrange) => {
    arrange();
    const failure = await client.listOrderPayments('order_1').catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ServiceUnavailableError);
    expect(String(failure)).not.toContain('4111');
  });

  it('is unavailable, and calls nobody, when payments are not configured', async () => {
    const unconfigured = new RazorpayClient(config({}));
    await expect(unconfigured.openOrder(ORDER)).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Razorpay signatures', () => {
  const sign = (content: string, secret: string) =>
    createHmac('sha256', secret).update(content).digest('hex');
  const body = Buffer.from('{"event":"payment.captured"}');

  it('accepts only the exact body, signed with the webhook secret', () => {
    const signature = sign(body.toString(), 'webhook-secret');
    expect(isValidWebhookSignature(body, signature, 'webhook-secret')).toBe(true);
    expect(
      isValidWebhookSignature(Buffer.from(`${body.toString()} `), signature, 'webhook-secret'),
    ).toBe(false);
    expect(isValidWebhookSignature(body, signature, 'another-secret')).toBe(false);
    for (const forged of ['', 'zz', signature.slice(2), `${signature}00`]) {
      expect(isValidWebhookSignature(body, forged, 'webhook-secret')).toBe(false);
    }
  });

  it('ties a checkout result to our own order', () => {
    const signature = sign('order_1|pay_1', 'key-secret');
    const result = { orderId: 'order_1', paymentId: 'pay_1', signature };
    expect(isValidCheckoutSignature(result, 'key-secret')).toBe(true);
    expect(isValidCheckoutSignature({ ...result, orderId: 'order_2' }, 'key-secret')).toBe(false);
  });
});
