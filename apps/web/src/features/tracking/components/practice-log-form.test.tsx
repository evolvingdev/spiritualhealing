// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionError, type ActionState } from '@/lib/forms/action-state';
import { renderWithIntl } from '@/test/render';

const logPractice =
  vi.fn<(previous: ActionState<'logged'>, formData: FormData) => Promise<ActionState<'logged'>>>();
vi.mock('../tracking-actions', () => ({ logPractice }));

const { PracticeLogForm } = await import('./practice-log-form');

const notes = () => screen.getByLabelText<HTMLTextAreaElement>('Notes');

describe('PracticeLogForm', () => {
  afterEach(cleanup);

  it('keeps the words while saving fails, and starts empty once it worked', async () => {
    logPractice.mockResolvedValueOnce(actionError('network_error'));
    logPractice.mockResolvedValueOnce({ status: 'success', message: 'logged' });
    renderWithIntl(
      <PracticeLogForm practice={{ id: 'p', targetMinutes: 15 }} today="2027-01-05" />,
    );
    await userEvent.type(notes(), 'Quiet.');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await screen.findByRole('alert');
    expect(notes().value).toBe('Quiet.');

    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    const status = await screen.findByRole('status');
    // Focused, so it is read out and the keyboard stays where the person was.
    expect(document.activeElement).toBe(status);
    expect(notes().value).toBe('');
    expect(screen.getByLabelText<HTMLInputElement>('Minutes').value).toBe('15');
  });
});
