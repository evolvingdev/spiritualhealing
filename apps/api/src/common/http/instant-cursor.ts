import { z } from 'zod';
import { ValidationError } from '../errors/app-error.js';

/** Where a page ended, in a list ordered by an instant and then by ID. */
export interface InstantCursor {
  readonly at: Date;
  readonly id: string;
}

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);

export function encodeCursor({ at, id }: InstantCursor): string {
  return Buffer.from(JSON.stringify([at.toISOString(), id])).toString('base64url');
}

/** Cursors come back from clients, so they are checked like any other input. */
export function decodeCursor(cursor: string): InstantCursor {
  const parsed = cursorSchema.safeParse(parseJson(Buffer.from(cursor, 'base64url').toString()));
  if (!parsed.success) {
    throw new ValidationError('The cursor is not one of ours');
  }
  const [at, id] = parsed.data;
  return { at: new Date(at), id };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON means not one of our cursors, which the schema check reports.
    return undefined;
  }
}
