// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionError, type ActionState } from '@/lib/forms/action-state';
import { renderWithIntl } from '@/test/render';

const saveProfile =
  vi.fn<(previous: ActionState<'saved'>, formData: FormData) => Promise<ActionState<'saved'>>>();
vi.mock('../profile-actions', () => ({ saveProfile }));
vi.mock('next/navigation', () => ({}));

const { ProfileForm } = await import('./profile-form');

const TIME_ZONES = [
  {
    region: 'Asia',
    zones: [
      { value: 'Asia/Dubai', label: 'Dubai' },
      { value: 'Asia/Kolkata', label: 'Kolkata' },
    ],
  },
];

function renderForm(profile: { displayName: string | null; timeZone: string | null }) {
  renderWithIntl(
    <ProfileForm
      profile={{ ...profile, locale: null }}
      timeZones={TIME_ZONES}
      timeZoneAliases={{ 'Asia/Calcutta': 'Asia/Kolkata' }}
      displayNameMaxLength={80}
    />,
  );
}

const timeZone = () => screen.getByLabelText<HTMLSelectElement>('Time zone');

describe('ProfileForm', () => {
  beforeEach(() => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'Asia/Calcutta',
    } as Intl.ResolvedDateTimeFormatOptions);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    saveProfile.mockReset();
  });

  it('suggests the device’s time zone, under its current name', () => {
    renderForm({ displayName: null, timeZone: null });
    expect(timeZone().value).toBe('Asia/Kolkata');
  });

  it('keeps a saved time zone, wherever the device is', () => {
    renderForm({ displayName: 'Asha', timeZone: 'Asia/Dubai' });
    expect(timeZone().value).toBe('Asia/Dubai');
  });

  it('links a problem to its field and keeps the choices', async () => {
    saveProfile.mockResolvedValue(
      actionError('validation_error', { fieldErrors: { displayName: 'required' } }),
    );
    renderForm({ displayName: null, timeZone: null });
    await userEvent.selectOptions(timeZone(), 'Asia/Dubai');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('This field is required.');
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe('true');
    expect(timeZone().value).toBe('Asia/Dubai');
  });

  it('confirms once saved', async () => {
    saveProfile.mockResolvedValue({ status: 'success', message: 'saved' });
    renderForm({ displayName: 'Asha', timeZone: 'Asia/Kolkata' });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('status')).textContent).toBe('Your details have been saved.');
  });
});
