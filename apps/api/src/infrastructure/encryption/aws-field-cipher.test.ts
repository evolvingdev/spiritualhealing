import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import { loadConfig } from '../../config/app-config.js';
import { AwsFieldCipher } from './aws-field-cipher.js';

const cipherWith = (settings: Record<string, string>) =>
  new AwsFieldCipher(
    loadConfig({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://app_runtime:x@db.example.test/postgres',
      SUPABASE_URL: 'https://project.supabase.test',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
      ...settings,
    }),
  );
const newKey = () => ({ FIELD_ENCRYPTION_LOCAL_KEY: randomBytes(32).toString('base64') });

const LOCATION = {
  table: 'journal_entries',
  column: 'content',
  recordId: 'record-1',
  ownerId: 'person-1',
};
const TEXT = 'आज मन शांत था — private 🙏';

describe('AwsFieldCipher', () => {
  const cipher = cipherWith(newKey());

  it('returns exactly what was encrypted, and stores none of it in clear', async () => {
    const ciphertext = await cipher.encrypt(LOCATION, TEXT);
    expect(ciphertext.includes(Buffer.from('private'))).toBe(false);
    expect(await cipher.decrypt(LOCATION, ciphertext)).toBe(TEXT);
  });

  it('encrypts the same text differently each time', async () => {
    const [first, second] = await Promise.all([
      cipher.encrypt(LOCATION, TEXT),
      cipher.encrypt(LOCATION, TEXT),
    ]);
    expect(first.equals(second)).toBe(false);
  });

  it.each([
    ['record', { recordId: 'record-2' }],
    ['owner', { ownerId: 'person-2' }],
    ['column', { column: 'title' }],
    ['table', { table: 'mood_checkins' }],
  ])('refuses ciphertext moved to another %s', async (name, change) => {
    const ciphertext = await cipher.encrypt(LOCATION, TEXT);
    await expect(cipher.decrypt({ ...LOCATION, ...change }, ciphertext)).rejects.toThrow(
      `Ciphertext does not belong to this ${name}`,
    );
  });

  it('refuses altered ciphertext, and ciphertext from another key', async () => {
    const ciphertext = await cipher.encrypt(LOCATION, TEXT);
    const altered = Buffer.from(ciphertext);
    altered.writeUInt8(altered.readUInt8(altered.length - 120) ^ 1, altered.length - 120);
    await expect(cipher.decrypt(LOCATION, altered)).rejects.toBeInstanceOf(ServiceUnavailableError);
    await expect(cipherWith(newKey()).decrypt(LOCATION, ciphertext)).rejects.toBeInstanceOf(
      ServiceUnavailableError,
    );
  });

  it('is unavailable without a key, rather than storing anything in clear', async () => {
    await expect(cipherWith({}).encrypt(LOCATION, TEXT)).rejects.toBeInstanceOf(
      ServiceUnavailableError,
    );
  });
});
