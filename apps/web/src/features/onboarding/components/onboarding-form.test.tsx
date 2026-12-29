// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionError, type ActionState } from '@/lib/forms/action-state';
import { renderWithIntl } from '@/test/render';

const completeOnboarding =
  vi.fn<(previous: ActionState, formData: FormData) => Promise<ActionState>>();
vi.mock('../actions', () => ({ completeOnboarding }));
vi.mock('@/i18n/navigation', () => ({ Link: () => null }));

// Radix measures its checkbox; jsdom has no layout to measure.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe(): void {
      return undefined;
    }
    unobserve(): void {
      return undefined;
    }
    disconnect(): void {
      return undefined;
    }
  },
);

const { OnboardingForm } = await import('./onboarding-form');

describe('OnboardingForm', () => {
  afterEach(cleanup);

  it('starts unticked, and keeps the ticks when one is missing', async () => {
    completeOnboarding.mockResolvedValue(
      actionError('validation_error', { fieldErrors: { privacy_notice: 'mustAccept' } }),
    );
    renderWithIntl(<OnboardingForm next="/start" />);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((box) => box.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'false',
    ]);
    for (const box of boxes.slice(0, 2)) {
      await userEvent.click(box);
    }
    await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
    await screen.findByText('Please confirm this to continue.');
    expect(boxes.map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'true', 'false']);
  });
});
