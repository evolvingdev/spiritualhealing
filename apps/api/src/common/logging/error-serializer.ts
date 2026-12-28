import { DrizzleQueryError } from 'drizzle-orm';

const WITHHELD_MESSAGE = '[message withheld: may contain data]';
const MAX_CAUSE_DEPTH = 3;
const STACK_FRAME_PATTERN = /^\s+at /;

export interface SerializedError {
  readonly type: string;
  readonly message: string;
  readonly stack: string;
  readonly code?: string;
  readonly constraint?: string;
  readonly table?: string;
  readonly cause?: SerializedError;
}

/**
 * Describes an error for the logs without the data it was handling. Database drivers and parsers
 * put query parameters, column values and input fragments into error messages, so those messages
 * are replaced by what identifies the failure: the SQL text with placeholders, the Postgres error
 * code, the constraint and the table. Changes here are a security change (ADR 0012).
 */
export function serializeError(error: Error, depth = 0): SerializedError {
  const cause = depth < MAX_CAUSE_DEPTH && error.cause instanceof Error ? error.cause : undefined;
  return {
    type: error.constructor.name,
    message: describeMessage(error),
    // The first lines of a stack repeat the message, so only the frames are kept.
    stack: (error.stack ?? '')
      .split('\n')
      .filter((line) => STACK_FRAME_PATTERN.test(line))
      .join('\n'),
    ...optional('code', readString(error, 'code')),
    ...optional('constraint', readString(error, 'constraint_name', 'constraint')),
    ...optional('table', readString(error, 'table_name', 'table')),
    ...(cause === undefined ? {} : { cause: serializeError(cause, depth + 1) }),
  };
}

/** For pino: `pino-http` passes its own flattened copy, with the original error on `raw`. */
export function errorLogSerializer(value: unknown): unknown {
  if (value instanceof Error) {
    return serializeError(value);
  }
  const raw: unknown =
    typeof value === 'object' && value !== null ? Reflect.get(value, 'raw') : undefined;
  return raw instanceof Error ? serializeError(raw) : { type: typeof value };
}

function describeMessage(error: Error): string {
  if (error instanceof DrizzleQueryError) {
    return `Failed query: ${error.query}`;
  }
  return isDatabaseError(error) || error instanceof SyntaxError ? WITHHELD_MESSAGE : error.message;
}

/** Both Postgres drivers in use (`postgres` and pg-boss's `pg`) set the server's severity. */
function isDatabaseError(error: Error): boolean {
  return readString(error, 'severity') !== undefined;
}

function readString(error: Error, ...keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value: unknown = Reflect.get(error, key);
    if (typeof value === 'string') {
      return value;
    }
  }
  return undefined;
}

function optional<Key extends string>(
  key: Key,
  value: string | undefined,
): Partial<Record<Key, string>> {
  // The computed key widens to `string`; it is exactly `Key` by construction.
  return value === undefined ? {} : ({ [key]: value } as Partial<Record<Key, string>>);
}
