// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionError, IDLE } from '@/lib/forms/action-state';
import { renderWithIntl } from '@/test/render';

vi.mock('@/features/auth/actions/sign-out', () => ({ signInAgain: vi.fn() }));

const { FormOutcome } = await import('./form-outcome');

describe('FormOutcome', () => {
  afterEach(cleanup);

  it('offers to sign in again, and to come back, when the API asks for it', () => {
    const { container } = renderWithIntl(
      <FormOutcome state={actionError('reauthentication_required')} returnTo="/account/privacy" />,
    );
    expect(screen.getByRole('button', { name: 'Sign in again' })).toBeDefined();
    expect(container.querySelector<HTMLInputElement>('input[name=next]')?.value).toBe(
      '/account/privacy',
    );
  });

  it('shows any other problem, and nothing when all is well', () => {
    renderWithIntl(<FormOutcome state={actionError('payout_exceeds_due')} returnTo="/admin" />);
    expect(screen.getByRole('alert').textContent).toMatch(/more than the practitioner is owed/);
    cleanup();
    renderWithIntl(<FormOutcome state={IDLE} returnTo="/admin" />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
