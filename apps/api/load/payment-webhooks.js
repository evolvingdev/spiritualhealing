/* global __ENV, __ITER, __VU */
/*
 * Load test (k6, ADR 0011): a burst of signed Razorpay webhooks, half of them repeats.
 *
 *   k6 run -e BASE_URL=http://localhost:3001 -e WEBHOOK_SECRET=<secret> \
 *     apps/api/load/payment-webhooks.js
 *
 * The events name payments that do not exist, so nothing calls Razorpay. Never against production.
 */
import { check } from 'k6';
import { hmac } from 'k6/crypto';
import http from 'k6/http';

const { BASE_URL, WEBHOOK_SECRET, DURATION = '20s' } = __ENV;
/** Below the endpoint's limit of 600 a minute from one address. */
const EVENTS_PER_SECOND = 8;

export const options = {
  scenarios: {
    burst: {
      executor: 'constant-arrival-rate',
      rate: EVENTS_PER_SECOND,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: 10,
    },
  },
  thresholds: { checks: ['rate==1'], http_req_duration: ['p(95)<300'] },
};

export default function deliver() {
  const eventId = `evt_load_${__VU}_${Math.floor(__ITER / 2)}`;
  const body = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: `pay_${eventId}`, order_id: `order_${eventId}` } } },
  });
  const response = http.post(`${BASE_URL}/api/v1/webhooks/razorpay`, body, {
    headers: {
      'Content-Type': 'application/json',
      'X-Razorpay-Signature': hmac('sha256', WEBHOOK_SECRET, body, 'hex'),
      'X-Razorpay-Event-Id': eventId,
    },
  });
  check(response, { accepted: ({ status }) => status === 204 });
}
