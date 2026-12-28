import { DrizzleQueryError } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { NotFoundError } from '../errors/app-error.js';
import { errorLogSerializer, serializeError } from './error-serializer.js';

const PERSONAL_VALUE = 'asha.private@example.test';

function databaseError(): Error {
  return Object.assign(new Error(`duplicate key: (email)=(${PERSONAL_VALUE})`), {
    severity: 'ERROR',
    code: '23505',
    detail: `Key (email)=(${PERSONAL_VALUE}) already exists.`,
    constraint_name: 'users_email_key',
    table_name: 'users',
  });
}

describe('serializeError', () => {
  it('keeps the SQL and the Postgres facts of a failed query, but none of its values', () => {
    const error = new DrizzleQueryError(
      'insert into users values ($1)',
      [PERSONAL_VALUE],
      databaseError(),
    );
    const serialized = serializeError(error);

    expect(serialized).toMatchObject({
      type: 'DrizzleQueryError',
      message: 'Failed query: insert into users values ($1)',
      cause: { code: '23505', constraint: 'users_email_key', table: 'users' },
    });
    expect(JSON.stringify(serialized)).not.toContain(PERSONAL_VALUE);
  });

  it('withholds parser messages, which quote the input', () => {
    let parseError: unknown;
    try {
      JSON.parse(PERSONAL_VALUE);
    } catch (error) {
      parseError = error;
    }
    expect(JSON.stringify(errorLogSerializer(parseError))).not.toContain('asha');
  });

  it('keeps our own messages, codes and stack frames', () => {
    const serialized = serializeError(new NotFoundError('No user with that ID'));
    expect(serialized).toMatchObject({
      type: 'NotFoundError',
      message: 'No user with that ID',
      code: 'not_found',
    });
    expect(serialized.stack).toMatch(/^\s+at /);
  });

  it('stops at a cause that refers back to itself', () => {
    const error = new Error('outer');
    error.cause = error;
    expect(() => JSON.stringify(serializeError(error))).not.toThrow();
  });
});

describe('errorLogSerializer', () => {
  it('unwraps the copy pino-http makes', () => {
    const flattened = { message: PERSONAL_VALUE, raw: databaseError() };
    const serialized = errorLogSerializer(flattened);
    expect(serialized).toMatchObject({ code: '23505' });
    expect(JSON.stringify(serialized)).not.toContain(PERSONAL_VALUE);
  });

  it('never logs a thrown value that is not an error', () => {
    expect(errorLogSerializer(PERSONAL_VALUE)).toEqual({ type: 'string' });
    expect(errorLogSerializer({ email: PERSONAL_VALUE })).toEqual({ type: 'object' });
  });
});
