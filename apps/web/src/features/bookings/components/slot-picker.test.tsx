// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';

interface FakeLinkProps {
  readonly href: { readonly pathname: string; readonly query: Readonly<Record<string, string>> };
  readonly children: ReactNode;
}

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: FakeLinkProps) => (
    <a href={`${href.pathname}?${new URLSearchParams(href.query).toString()}`}>{children}</a>
  ),
}));

const { SlotPicker } = await import('./slot-picker');
const { labelSlots } = await import('../slot-labels');

const START = Date.parse('2027-01-04T06:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const STARTS = [Date.parse('2027-01-05T03:30:00Z'), Date.parse('2027-01-06T19:00:00Z')];

/** As the server hands it over, having assumed India. */
function renderPicker(starts: number[], timeZone: string | null = 'Asia/Kolkata') {
  const window = { startsAt: new Date(START), endsAt: new Date(START + 31 * DAY_MS) };
  return renderWithIntl(
    <SlotPicker
      starts={starts}
      window={{ startsAt: START, endsAt: START + 31 * DAY_MS }}
      page={0}
      timeZone={timeZone}
      serverLabels={labelSlots(starts, {
        locale: 'en-IN',
        timeZone: 'Asia/Kolkata',
        window,
        page: 0,
      })}
      pathname="/book"
    />,
  );
}

describe('SlotPicker', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('begins with the first free day, on the viewer’s clock', () => {
    renderPicker(STARTS);
    expect(screen.getByText('Times are shown in India Standard Time.')).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Tue 5 Jan' }).checked).toBe(true);
    const time = screen.getByRole('link', { name: /^9:00\sam$/ });
    expect(time.getAttribute('href')).toBe('/book?start=2027-01-05T03%3A30%3A00.000Z');
  });

  it('shows the times of the day that is chosen', async () => {
    renderPicker(STARTS);
    // 19:00 UTC on the 6th is half past midnight on the 7th in India.
    await userEvent.click(screen.getByRole('radio', { name: 'Thu 7 Jan' }));
    expect(screen.getByRole('heading', { name: /Thursday,? 7 January/ })).toBeDefined();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /^12:30\sam$/ })).toBeDefined();
  });

  it('moves to the device’s own clock and calendar when it is somewhere else', async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'America/New_York',
    } as Intl.ResolvedDateTimeFormatOptions);
    renderPicker(STARTS, null);
    // 03:30 UTC on the 5th is still the evening of the 4th in New York.
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Mon 4 Jan' }).checked).toBe(true);
    expect(screen.getByRole('link', { name: /^10:30\spm$/ }).getAttribute('href')).toBe(
      '/book?start=2027-01-05T03%3A30%3A00.000Z',
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Wed 6 Jan' }));
    expect(screen.getByRole('link', { name: /^2:00\spm$/ })).toBeDefined();
  });

  it('says so when nothing is free', () => {
    renderPicker([]);
    expect(screen.getByText('There are no free times in this period.')).toBeDefined();
  });
});
