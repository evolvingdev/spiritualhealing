import type { CalendarDate } from '@spiritualhealing/domain';
import { decodeCursor, encodeCursor } from '../common/http/instant-cursor.js';

/** Where a page ended, in a list ordered by date and then by ID. */
export interface DateCursor {
  readonly date: CalendarDate;
  readonly id: string;
}

/** A calendar date travels as its UTC midnight, so the same checked cursor format serves both. */
export function encodeDateCursor({ date, id }: DateCursor): string {
  return encodeCursor({ at: new Date(`${date}T00:00:00Z`), id });
}

export function decodeDateCursor(cursor: string | undefined): DateCursor | null {
  if (cursor === undefined) {
    return null;
  }
  const { at, id } = decodeCursor(cursor);
  return { date: at.toISOString().slice(0, 10), id };
}
