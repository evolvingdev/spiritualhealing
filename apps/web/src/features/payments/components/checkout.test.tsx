// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import type * as actions from '../payment-actions';

const startPayment = vi.fn<typeof actions.startPayment>();
const verifyPayment = vi.fn<typeof actions.verifyPayment>();
const readOutcome = vi.fn<typeof actions.readOutcome>();
const loadPage = vi.fn<(url: string) => void>();
const wasLoadedHere = vi.fn<() => boolean>();
vi.mock('../payment-actions', () => ({ startPayment, verifyPayment, readOutcome }));
vi.mock('@/lib/full-page-load', () => ({ loadPage, wasLoadedHere }));

const { Checkout } = await import('./checkout');

type Options = ConstructorParameters<NonNullable<Window['Razorpay']>>[0];

const BOOKING_ID = '6f1c1a52-1f6a-4f43-9d1e-6a1d2a8c1b11';
const PAID = { razorpay_payment_id: 'pay_ABCDEF123456', razorpay_signature: 'a'.repeat(64) };
const BOOKING_URL = `/bookings/${BOOKING_ID}`;
let opened: Options[] = [];

class FakeRazorpay {
  constructor(options: Options) {
    opened.push(options);
  }
  open(): void {
    return undefined;
  }
}

/** Answers the page's request for Razorpay's script, without any network. */
function scriptAnswers(outcome: 'works' | 'is blocked' | 'is empty'): void {
  vi.spyOn(document.head, 'append').mockImplementation((script) => {
    if (outcome === 'works') {
      window.Razorpay = FakeRazorpay;
    }
    queueMicrotask(() => {
      (script as HTMLScriptElement).dispatchEvent(
        new Event(outcome === 'is blocked' ? 'error' : 'load'),
      );
    });
  });
}

function renderCheckout(holdExpiresAt = new Date(Date.now() + 600_000)): void {
  renderWithIntl(
    <Checkout
      bookingId={BOOKING_ID}
      payLabel="Pay ₹1,500"
      deadlineLabel="Pay by 10:15 pm."
      holdExpiresAt={holdExpiresAt.toISOString()}
      bookingUrl={BOOKING_URL}
    />,
  );
}

const pay = () => userEvent.click(screen.getByRole('button', { name: 'Pay ₹1,500' }));

beforeEach(() => {
  opened = [];
  wasLoadedHere.mockReturnValue(true);
  readOutcome.mockResolvedValue({ ok: true, data: { status: 'pending_payment' } });
  startPayment.mockResolvedValue({
    ok: true,
    data: {
      provider: 'razorpay',
      keyId: 'rzp_test_key',
      orderId: 'order_ABCDEF123456',
      amountMinor: 150_000,
      currency: 'INR',
      payBefore: new Date(Date.now() + 600_000).toISOString(),
    },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const mock of [startPayment, verifyPayment, readOutcome, loadPage, wasLoadedHere]) {
    mock.mockReset();
  }
});

describe('Checkout', () => {
  // First, because a script that has loaded once is not asked for again.
  it.each(['is blocked', 'is empty'] as const)(
    'explains when the script %s, and lets the client try again',
    async (outcome) => {
      scriptAnswers(outcome);
      renderCheckout();
      await pay();
      expect((await screen.findByRole('alert')).textContent).toMatch(/could not open/);
      expect(opened).toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Pay ₹1,500' })).toBeDefined();
    },
  );

  it('opens the checkout with the server’s amount and says nothing about the session', async () => {
    scriptAnswers('works');
    renderCheckout();
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    expect(opened[0]).toMatchObject({
      key: 'rzp_test_key',
      order_id: 'order_ABCDEF123456',
      amount: 150_000,
      description: 'Online session',
    });
    expect(opened[0]?.timeout).toBeGreaterThan(590);
    expect(opened[0]?.timeout).toBeLessThanOrEqual(600);
    expect(opened[0]).not.toHaveProperty('prefill');
  });

  it('goes to the booking once the API confirms it', async () => {
    scriptAnswers('works');
    verifyPayment.mockResolvedValue({ ok: true, data: { status: 'confirmed' } });
    renderCheckout();
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    act(() => {
      opened[0]?.handler(PAID);
    });
    expect(verifyPayment).toHaveBeenCalledWith(BOOKING_ID, {
      razorpayPaymentId: PAID.razorpay_payment_id,
      razorpaySignature: PAID.razorpay_signature,
    });
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith(`/bookings/${BOOKING_ID}?notice=paid`);
    });
  });

  it('never confirms a result the API rejects', async () => {
    scriptAnswers('works');
    verifyPayment.mockResolvedValue({ ok: false, error: 'payment_verification_failed' });
    renderCheckout();
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    act(() => {
      opened[0]?.handler(PAID);
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not verify/);
    expect(loadPage).not.toHaveBeenCalled();
  });

  it('keeps asking while the bank is slow, then stops and says not to pay twice', async () => {
    scriptAnswers('works');
    verifyPayment.mockResolvedValue({ ok: true, data: { status: 'pending_payment' } });
    readOutcome.mockResolvedValue({ ok: true, data: { status: 'pending_payment' } });
    renderCheckout();
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    vi.useFakeTimers();
    act(() => {
      opened[0]?.handler(PAID);
    });
    await act(() => vi.advanceTimersByTimeAsync(3_500));
    expect(screen.getByRole('status').textContent).toMatch(/keep this page open/);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(screen.getByRole('status').textContent).toMatch(/do not need to pay again/);
    expect(screen.queryByRole('button', { name: 'Pay ₹1,500' })).toBeNull();
  });

  it.each(['service_unavailable', 'rate_limited', 'internal_error'] as const)(
    'never offers to pay again once paid, even if the API answers %s',
    async (error) => {
      scriptAnswers('works');
      verifyPayment.mockResolvedValue({ ok: false, error });
      renderCheckout();
      await pay();
      await vi.waitFor(() => {
        expect(opened).toHaveLength(1);
      });
      vi.useFakeTimers();
      act(() => {
        opened[0]?.handler(PAID);
      });
      await act(() => vi.advanceTimersByTimeAsync(40_000));
      expect(screen.getByRole('status').textContent).toMatch(/do not need to pay again/);
      expect(screen.queryByRole('button', { name: 'Pay ₹1,500' })).toBeNull();
      // The result is handed over again each time, until the API has it.
      expect(verifyPayment.mock.calls.length).toBeGreaterThan(5);
    },
  );

  it('survives a dropped connection before and after paying', async () => {
    startPayment.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderCheckout();
    await pay();
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not reach/);

    verifyPayment.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    verifyPayment.mockResolvedValue({ ok: true, data: { status: 'confirmed' } });
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    vi.useFakeTimers();
    act(() => {
      opened[0]?.handler(PAID);
    });
    await act(() => vi.advanceTimersByTimeAsync(3_500));
    expect(loadPage).toHaveBeenCalledOnce();
  });

  it('looks first whether the client paid when the window is closed', async () => {
    scriptAnswers('works');
    readOutcome.mockResolvedValue({ ok: true, data: { status: 'confirmed' } });
    renderCheckout();
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    act(() => {
      opened[0]?.modal.ondismiss();
    });
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith(`${BOOKING_URL}?notice=paid`);
    });
  });

  it('says so when Razorpay’s script fails to open its window', async () => {
    scriptAnswers('works');
    vi.spyOn(FakeRazorpay.prototype, 'open').mockImplementation(() => {
      throw new Error('their mistake');
    });
    renderCheckout();
    await pay();
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not open/);
    expect(screen.getByRole('button', { name: 'Pay ₹1,500' })).toBeDefined();
  });

  it('loads itself anew when it was reached without a page load', () => {
    wasLoadedHere.mockReturnValue(false);
    renderCheckout();
    expect(loadPage).toHaveBeenCalledWith(window.location.href);
  });

  it('leaves with a full page load when the time is up, but not during a payment', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    scriptAnswers('works');
    renderCheckout(new Date(Date.now() + 2_000));
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    await act(() => vi.advanceTimersByTimeAsync(12_000));
    expect(loadPage).not.toHaveBeenCalled();
    act(() => {
      opened[0]?.modal.ondismiss();
    });
    // First the page takes note that the window is closed, then time goes on.
    await act(() => vi.advanceTimersByTimeAsync(0));
    await act(() => vi.advanceTimersByTimeAsync(6_000));
    expect(loadPage).toHaveBeenCalledWith(BOOKING_URL);
  });

  it('invites the client to try again when the window is closed', async () => {
    scriptAnswers('works');
    renderCheckout();
    await pay();
    await vi.waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    act(() => {
      opened[0]?.modal.ondismiss();
    });
    expect((await screen.findByRole('status')).textContent).toMatch(/you can try again/);
    expect(verifyPayment).not.toHaveBeenCalled();
  });

  it('shows why a payment cannot start', async () => {
    scriptAnswers('works');
    startPayment.mockResolvedValue({ ok: false, error: 'service_unavailable' });
    renderCheckout();
    await pay();
    expect((await screen.findByRole('alert')).textContent).toMatch(/temporarily unavailable/);
    expect(opened).toHaveLength(0);
  });
});
