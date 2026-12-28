/* global __ENV, __VU */
/*
 * Load test (k6, ADR 0011): many clients rush for the same practitioner's slots.
 *
 *   k6 run -e BASE_URL=http://localhost:3001 -e SLUG=<slug> -e SERVICE_ID=<id> \
 *     -e TOKENS=<token>,<token>,... apps/api/load/booking-rush.js
 *
 * One token per client, each with a completed profile. Run it against a local or staging API with
 * TRUST_PROXY_HOPS=1, so that each client counts as its own IP address. Never against production.
 */
import { check } from 'k6';
import http from 'k6/http';
import { Counter } from 'k6/metrics';

const { BASE_URL, SLUG, SERVICE_ID, TOKENS, DURATION = '20s' } = __ENV;
const tokens = TOKENS.split(',');
const DAY_MS = 24 * 60 * 60 * 1000;
const HTTP_CREATED = 201;
const EXPECTED_STATUSES = [HTTP_CREATED, 409, 429];

const booked = new Counter('bookings_created');
http.setResponseCallback(http.expectedStatuses(200, ...EXPECTED_STATUSES));

export const options = {
  vus: tokens.length,
  duration: DURATION,
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    'http_req_duration{name:slots}': ['p(95)<500'],
    'http_req_duration{name:book}': ['p(95)<800'],
  },
};

const clientAddress = () => `10.0.${Math.floor(__VU / 250)}.${__VU % 250}`;

export default function rush() {
  const headers = { 'X-Forwarded-For': clientAddress() };
  const from = new Date(Date.now() + DAY_MS).toISOString();
  const to = new Date(Date.now() + 8 * DAY_MS).toISOString();
  const slots = http.get(
    `${BASE_URL}/api/v1/practitioners/${SLUG}/services/${SERVICE_ID}/slots?from=${from}&to=${to}`,
    { headers, tags: { name: 'slots' } },
  );
  check(slots, { 'slots answered': ({ status }) => status === 200 || status === 429 });
  const free = slots.status === 200 ? slots.json('slots') : [];
  if (free.length === 0) {
    return;
  }
  // Everyone prefers the first few slots, which is what makes it a rush.
  const { startsAt } = free[Math.floor(Math.random() * Math.min(3, free.length))];
  const response = http.post(
    `${BASE_URL}/api/v1/bookings`,
    JSON.stringify({ serviceId: SERVICE_ID, startsAt }),
    {
      headers: {
        ...headers,
        Authorization: `Bearer ${tokens[__VU - 1]}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      tags: { name: 'book' },
    },
  );
  check(response, {
    'booked, taken or limited': ({ status }) => EXPECTED_STATUSES.includes(status),
  });
  if (response.status === HTTP_CREATED) {
    booked.add(1);
  }
}
