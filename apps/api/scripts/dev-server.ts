import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { watch } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Runs the compiled API for `pnpm dev`, and restarts it when its code or settings change.
 *
 * `node --watch` restarts too often on Windows: reading a file can update its "last access" time,
 * which counts as a change. The first request with a body loads more library files, so the API
 * went down while answering it. Comparing contents avoids that.
 */
const API_DIRECTORY = join(import.meta.dirname, '..');
const SETTINGS_FILE = join(API_DIRECTORY, '.env');
const CODE_DIRECTORIES = [
  'dist',
  '../../packages/domain/dist',
  '../../packages/shared/dist',
  '../../packages/db/dist',
].map((path) => join(API_DIRECTORY, path));
/** The compiler writes many files in a row: wait until it has finished. */
const SETTLE_MS = 300;

/** Differs only when the content or the names of the files differ. */
export async function fingerprint(
  codeDirectories: readonly string[],
  settingsFile: string,
): Promise<string> {
  const code = await Promise.all(codeDirectories.map(listCode));
  const files = [...code.flat().sort(), settingsFile];
  const contents = await Promise.all(files.map(readIfPresent));
  const hash = createHash('sha256');
  for (const [index, file] of files.entries()) {
    const content = contents[index] ?? '';
    hash.update(`${file}\0${content.length}\0`).update(content);
  }
  return hash.digest('hex');
}

async function listCode(directory: string): Promise<string[]> {
  const names = await readdir(directory, { recursive: true });
  return names.filter((name) => name.endsWith('.js')).map((name) => join(directory, name));
}

async function readIfPresent(file: string): Promise<string> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return '';
    }
    throw error;
  }
}

function startApi(): ChildProcess {
  const api = spawn(process.execPath, ['--env-file-if-exists=.env', 'dist/main.js'], {
    cwd: API_DIRECTORY,
    stdio: 'inherit',
  });
  api.once('exit', () => {
    if (!api.killed) {
      console.log('The API stopped. It starts again after the next change.');
    }
  });
  return api;
}

async function stopApi(api: ChildProcess): Promise<void> {
  if (api.exitCode !== null || api.signalCode !== null) {
    return;
  }
  const stopped = once(api, 'exit');
  api.kill();
  await stopped;
}

async function main(): Promise<void> {
  const readCurrent = (): Promise<string> => fingerprint(CODE_DIRECTORIES, SETTINGS_FILE);
  let running = await readCurrent();
  let api = startApi();
  process.once('exit', () => api.kill());
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => process.exit());
  }

  async function restartIfChanged(): Promise<void> {
    const current = await readCurrent();
    if (current === running) {
      return;
    }
    running = current;
    console.log('The code or settings changed: restarting the API.');
    await stopApi(api);
    api = startApi();
  }

  let settled: NodeJS.Timeout | undefined;
  // One check at a time, so that two changes in a row never start two servers.
  let checks = Promise.resolve();
  const checkSoon = (): void => {
    clearTimeout(settled);
    settled = setTimeout(() => {
      checks = checks.then(restartIfChanged);
    }, SETTLE_MS);
  };
  for (const directory of CODE_DIRECTORIES) {
    watch(directory, { recursive: true }, checkSoon);
  }
  // The folder, not the file: an editor may replace `.env`, or it may not exist yet.
  watch(API_DIRECTORY, checkSoon);
  // Whatever changed before the watching began.
  checkSoon();
}

if (import.meta.main) {
  await main();
}
