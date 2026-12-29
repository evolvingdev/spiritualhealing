// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MonthChart, type ChartDay } from './month-chart';

const DAYS: ChartDay[] = [
  { date: '2027-01-01', label: 'Fri 1 Jan', value: 8 },
  { date: '2027-01-02', label: 'Sat 2 Jan', value: null },
  { date: '2027-01-03', label: 'Sun 3 Jan', value: 4 },
];

function renderChart() {
  const { container } = render(
    <MonthChart
      title="Mood"
      summary="Average 6"
      description="Mood in January: 6 on average, over 2 days."
      days={DAYS}
      max={10}
    />,
  );
  return [...container.querySelectorAll<HTMLElement>('[style]')];
}

describe('MonthChart', () => {
  afterEach(cleanup);

  it('draws a bar for each recorded day, and a gap for the others', () => {
    expect(renderChart().map(({ style }) => style.height)).toEqual(['80%', '40%']);
    expect(screen.getByRole('img', { name: /6 on average, over 2 days/ })).toBeDefined();
  });

  it('names the day that is pointed at, then goes back to the average', () => {
    const [first] = renderChart();
    const column = first?.parentElement;
    if (column === null || column === undefined) {
      throw new Error('The chart has no columns');
    }
    fireEvent.pointerEnter(column);
    expect(screen.getByText('Fri 1 Jan', { exact: false }).textContent).toBe('8 Fri 1 Jan');
    fireEvent.pointerLeave(column.parentElement ?? column);
    expect(screen.getByText('Average 6')).toBeDefined();
  });
});
