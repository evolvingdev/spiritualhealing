import { mkdir, mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fingerprint } from './dev-server.js';

describe('fingerprint', () => {
  let root: string;
  let code: string;
  let settings: string;
  const read = (): Promise<string> => fingerprint([code], settings);

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'dev-server-'));
    code = join(root, 'dist');
    settings = join(root, '.env');
    await mkdir(join(code, 'bookings'), { recursive: true });
    await writeFile(join(code, 'main.js'), 'start();');
    await writeFile(join(code, 'bookings', 'slots.js'), 'slots();');
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('stays the same when a file is only read, or written again unchanged', async () => {
    const before = await read();
    const file = join(code, 'main.js');
    await utimes(file, new Date('2020-01-01T00:00:00Z'), (await stat(file)).mtime);
    expect(await read()).toBe(before);
    await writeFile(file, 'start();');
    expect(await read()).toBe(before);
  });

  it('changes with the code, in any folder', async () => {
    const before = await read();
    await writeFile(join(code, 'bookings', 'slots.js'), 'moreSlots();');
    expect(await read()).not.toBe(before);
  });

  it('changes when a file is added or removed', async () => {
    const before = await read();
    await writeFile(join(code, 'empty.js'), '');
    expect(await read()).not.toBe(before);
    await rm(join(code, 'empty.js'));
    expect(await read()).toBe(before);
  });

  it('changes with the settings, which may not exist yet', async () => {
    const before = await read();
    await writeFile(settings, 'PORT=3001');
    expect(await read()).not.toBe(before);
  });

  it('ignores files the API does not run', async () => {
    const before = await read();
    await writeFile(join(code, 'main.js.map'), '{}');
    expect(await read()).toBe(before);
  });
});
