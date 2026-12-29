// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionError, type ActionState } from '@/lib/forms/action-state';
import { renderWithIntl } from '@/test/render';

const recordPayout =
  vi.fn<(previous: ActionState<never>, formData: FormData) => Promise<ActionState<never>>>();
const signInAgain = vi.fn<(formData: FormData) => Promise<void>>(() => Promise.resolve());
vi.mock('../moderation-actions', () => ({ recordPayout }));
vi.mock('@/features/auth/actions/sign-out', () => ({ signInAgain }));

const { RecordPayoutForm } = await import('./record-payout-form');

describe('RecordPayoutForm', () => {
  afterEach(cleanup);

  it('can sign in again when the API asks for it, keeping what was typed', async () => {
    recordPayout.mockResolvedValue(actionError('reauthentication_required'));
    renderWithIntl(<RecordPayoutForm practitionerId="p" due="1275" idempotencyKey="k" />);
    await userEvent.type(screen.getByLabelText('Bank reference'), 'UTR-1234');
    await userEvent.click(screen.getByRole('button', { name: 'Record transfer' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in again' }));
    expect(signInAgain).toHaveBeenCalledOnce();
    expect(signInAgain.mock.calls[0]?.[0].get('next')).toBe('/admin/payouts');
    expect(recordPayout).toHaveBeenCalledOnce();
    expect(screen.getByLabelText<HTMLInputElement>('Bank reference').value).toBe('UTR-1234');
  });
});
