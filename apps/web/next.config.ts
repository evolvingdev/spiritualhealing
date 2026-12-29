import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { PAYMENT_PAGE_SOURCE, RAZORPAY_FRAME_ORIGIN } from './src/lib/security/payment-page';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Static security headers (CLAUDE.md, Headers). The Content-Security-Policy carries a per-request
 * nonce, so it is set in `src/proxy.ts` instead.
 */
const SECURITY_HEADERS = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

/**
 * What the payment page needs on top: the checkout may use the browser's payment sheet, and a
 * bank's window may report back to the frame that opened it. Later rules win over earlier ones.
 */
const PAYMENT_PAGE_HEADERS = [
  {
    key: 'Permissions-Policy',
    value: `camera=(), microphone=(), geolocation=(), payment=(self "${RAZORPAY_FRAME_ORIGIN}"), usb=()`,
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Development would otherwise print what is passed to server actions, private text included.
  logging: { serverFunctions: false },
  experimental: {
    // Server actions only accept small form posts; anything larger is not a legitimate request.
    serverActions: { bodySizeLimit: '64kb' },
  },
  headers() {
    return Promise.resolve([
      { source: '/:path*', headers: SECURITY_HEADERS },
      { source: PAYMENT_PAGE_SOURCE, headers: PAYMENT_PAGE_HEADERS },
    ]);
  },
};

export default withNextIntl(nextConfig);
