// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';

vi.mock('@/i18n/navigation', () => ({ Link: () => null }));

const { Initials } = await import('./components');

describe('Initials', () => {
  afterEach(cleanup);

  it.each([
    ['Meera Iyer', 'MI'],
    ['Asha', 'A'],
    ['Dr. Meera Lakshmi Iyer', 'DI'],
    ['किरण शर्मा', 'किश'],
  ])('shortens %s to %s', (name, initials) => {
    expect(renderWithIntl(<Initials name={name} />).container.textContent).toBe(initials);
  });
});
