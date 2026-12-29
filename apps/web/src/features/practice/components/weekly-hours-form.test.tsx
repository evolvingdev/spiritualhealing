// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionError, type ActionState } from '@/lib/forms/action-state';
import { renderWithIntl } from '@/test/render';

type Save = (
  previous: ActionState<'hoursSaved'>,
  formData: FormData,
) => Promise<ActionState<'hoursSaved'>>;
const saveWeeklyHours = vi.fn<Save>();
vi.mock('../availability-actions', () => ({ saveWeeklyHours }));

const { WeeklyHoursForm } = await import('./weekly-hours-form');

const day = (name: string) => within(screen.getByRole('group', { name }));
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save hours' }));
function sentHours(): unknown {
  const text = saveWeeklyHours.mock.calls[0]?.[1].get('weeklyHours');
  return JSON.parse(typeof text === 'string' ? text : '');
}

describe('WeeklyHoursForm', () => {
  afterEach(() => {
    cleanup();
    saveWeeklyHours.mockReset();
  });

  it('says which days are free, and saves an empty week', async () => {
    saveWeeklyHours.mockResolvedValue({ status: 'success', message: 'hoursSaved' });
    renderWithIntl(<WeeklyHoursForm hours={[]} />);
    expect(screen.getAllByText('Not available')).toHaveLength(7);
    await save();
    expect((await screen.findByRole('status')).textContent).toBe('Your hours have been saved.');
    expect(sentHours()).toEqual([]);
  });

  it('adds, changes and removes periods', async () => {
    saveWeeklyHours.mockResolvedValue({ status: 'success', message: 'hoursSaved' });
    renderWithIntl(<WeeklyHoursForm hours={[{ weekday: 7, start: '08:00', end: '09:00' }]} />);
    await userEvent.click(day('Sunday').getByRole('button', { name: /^Remove/ }));
    await userEvent.click(day('Saturday').getByRole('button', { name: /^Add hours/ }));
    fireEvent.change(screen.getByLabelText('Saturday, period 1: from'), {
      target: { value: '20:00' },
    });
    fireEvent.change(screen.getByLabelText('Saturday, period 1: until'), {
      target: { value: '00:00' },
    });
    await save();
    expect(sentHours()).toEqual([{ weekday: 6, start: '20:00', end: '24:00' }]);
  });

  it('offers to repeat Monday only once Monday has hours', async () => {
    renderWithIntl(<WeeklyHoursForm hours={[]} />);
    expect(screen.queryByRole('button', { name: /Monday’s hours/ })).toBeNull();
    await userEvent.click(day('Monday').getByRole('button', { name: /^Add hours/ }));
    await userEvent.click(screen.getByRole('button', { name: /Monday’s hours/ }));
    expect(screen.getAllByText('Not available')).toHaveLength(2);
  });

  it('keeps the edited week when saving fails', async () => {
    saveWeeklyHours.mockResolvedValue(actionError('invalid_hours'));
    renderWithIntl(<WeeklyHoursForm hours={[]} />);
    await userEvent.click(day('Friday').getByRole('button', { name: /^Add hours/ }));
    await save();
    expect((await screen.findByRole('alert')).textContent).toMatch(/must not overlap/);
    expect(day('Friday').getAllByLabelText(/period 1/)).toHaveLength(3);
  });

  it('points at the day at fault until it is put right', async () => {
    saveWeeklyHours.mockResolvedValue(actionError('invalid_hours'));
    renderWithIntl(<WeeklyHoursForm hours={[{ weekday: 2, start: '10:00', end: '13:00' }]} />);
    const until = screen.getByLabelText<HTMLInputElement>('Tuesday, period 1: until');
    fireEvent.change(until, { target: { value: '09:00' } });
    await save();
    await day('Tuesday').findByText(/Check this day/);
    expect(until.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByText(/Check this day/)).toHaveLength(1);
    fireEvent.change(until, { target: { value: '12:00' } });
    expect(screen.queryByText(/Check this day/)).toBeNull();
  });

  it('keeps the keyboard on the day when a period is removed', async () => {
    renderWithIntl(<WeeklyHoursForm hours={[{ weekday: 2, start: '10:00', end: '13:00' }]} />);
    await userEvent.click(day('Tuesday').getByRole('button', { name: /^Remove/ }));
    expect(document.activeElement).toBe(day('Tuesday').getByRole('button', { name: /^Add hours/ }));
  });
});
