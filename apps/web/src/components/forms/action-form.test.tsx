// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useActionState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { actionError, IDLE, type ActionState } from '@/lib/forms/action-state';
import { renderWithIntl } from '@/test/render';
import { ActionForm } from './action-form';
import { FormError } from './form-message';
import { SubmitButton } from './submit-button';

type Send = (previous: ActionState, formData: FormData) => Promise<ActionState>;

function Example({ send }: { readonly send: Send }) {
  const [state, action, isPending] = useActionState(send, IDLE);
  return (
    <ActionForm action={action} isPending={isPending}>
      <FormError state={state} />
      <Input name="name" aria-label="Name" />
      <Select name="colour" aria-label="Colour" defaultValue="red">
        <option value="red">Red</option>
        <option value="blue">Blue</option>
      </Select>
      <SubmitButton>Save</SubmitButton>
    </ActionForm>
  );
}

describe('ActionForm', () => {
  afterEach(cleanup);

  it('keeps what was typed and chosen when the action fails', async () => {
    const send = vi.fn<Send>(() => Promise.resolve(actionError('network_error')));
    renderWithIntl(<Example send={send} />);
    await userEvent.type(screen.getByLabelText('Name'), 'Asha');
    await userEvent.selectOptions(screen.getByLabelText('Colour'), 'blue');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/could not reach/);
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Asha');
    expect(screen.getByLabelText<HTMLSelectElement>('Colour').value).toBe('blue');
    const formData = send.mock.calls[0]?.[1];
    expect([...(formData?.entries() ?? [])]).toEqual([
      ['name', 'Asha'],
      ['colour', 'blue'],
    ]);
  });

  it('sends once, however often it is pressed, and says that it is busy', async () => {
    let finish: (state: ActionState) => void = () => undefined;
    const send = vi.fn<Send>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    renderWithIntl(<Example send={send} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const busy = await screen.findByRole<HTMLButtonElement>('button', { name: 'Please wait…' });
    expect(busy.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Name'), '{Enter}');
    expect(send).toHaveBeenCalledTimes(1);

    finish({ status: 'success', message: 'saved' });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeDefined();
    });
  });
});
