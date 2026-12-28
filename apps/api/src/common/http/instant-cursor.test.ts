import { describe, expect, it } from 'vitest';
import { ValidationError } from '../errors/app-error.js';
import { decodeCursor, encodeCursor } from './instant-cursor.js';

describe('instant cursors', () => {
  it('survive the round trip', () => {
    const cursor = {
      at: new Date('2027-01-04T03:30:00.000Z'),
      id: '3f2b8c1e-7d4a-4b6e-9c1f-2a5d8e7b9c01',
    };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it.each([
    ['empty', ''],
    ['not base64url', '%%%'],
    ['other JSON', Buffer.from('{"id":1}').toString('base64url')],
    ['an injected ID', Buffer.from('["2027-01-04T03:30:00Z","x\' or 1=1"]').toString('base64url')],
  ])('are refused when %s', (_case, cursor) => {
    expect(() => decodeCursor(cursor)).toThrow(ValidationError);
  });
});
