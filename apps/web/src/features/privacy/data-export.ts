import { EXPORT_SECTIONS, exportPageSchema, type ExportPage } from '@spiritualhealing/shared';
import type { ApiFailure, UserQuery } from '@/lib/api/api-client';

const RATE_LIMIT_PAUSE_MS = 10_000;
const MAX_RATE_LIMIT_PAUSES = 12;

type Pause = (ms: number) => Promise<void>;

const pauseFor: Pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The export stopped before it was complete; whoever is downloading must not think it is. */
export class ExportInterruptedError extends Error {}

export type ExportStart =
  | { readonly ok: true; readonly file: AsyncGenerator<string, void> }
  | { readonly ok: false; readonly failure: ApiFailure };

/**
 * Everything the API holds about the caller, as one JSON document, written piece by piece: a
 * journal of many years never has to fit in memory. The first piece is fetched before anything is
 * answered, so that a refusal, such as an old sign-in, is a message on the page and not a broken
 * file. The API limits how fast an export is read; past the limit, this waits.
 */
export async function startExport(
  query: UserQuery,
  now: Date,
  pause: Pause = pauseFor,
): Promise<ExportStart> {
  const [firstSection] = EXPORT_SECTIONS;
  const first = await readPage(query, firstSection, null);
  return first.ok
    ? { ok: true, file: writeFile(query, first.data, now, pause) }
    : { ok: false, failure: first };
}

function readPage(query: UserQuery, section: ExportPage['section'], cursor: string | null) {
  const search = cursor === null ? '' : `?${new URLSearchParams({ cursor }).toString()}`;
  return query({
    method: 'GET',
    path: `/me/data-export/${section}${search}`,
    responseSchema: exportPageSchema,
  });
}

async function readPageOrWait(
  query: UserQuery,
  section: ExportPage['section'],
  cursor: string | null,
  pause: Pause,
): Promise<ExportPage> {
  for (let pauses = 0; pauses <= MAX_RATE_LIMIT_PAUSES; pauses += 1) {
    const page = await readPage(query, section, cursor);
    if (page.ok) {
      return page.data;
    }
    if (page.code !== 'rate_limited') {
      throw new ExportInterruptedError(`Section ${section} could not be read: ${page.code}`);
    }
    await pause(RATE_LIMIT_PAUSE_MS);
  }
  throw new ExportInterruptedError(`Section ${section} is still rate limited`);
}

async function* writeFile(
  query: UserQuery,
  firstPage: ExportPage,
  now: Date,
  pause: Pause,
): AsyncGenerator<string, void> {
  yield `{\n"exportedAt": ${JSON.stringify(now.toISOString())}`;
  for (const [index, section] of EXPORT_SECTIONS.entries()) {
    yield `,\n${JSON.stringify(section)}: [`;
    let page = index === 0 ? firstPage : await readPageOrWait(query, section, null, pause);
    let separator = '\n';
    for (;;) {
      for (const item of page.items) {
        yield separator + JSON.stringify(item);
        separator = ',\n';
      }
      if (page.nextCursor === null) {
        break;
      }
      page = await readPageOrWait(query, section, page.nextCursor, pause);
    }
    yield '\n]';
  }
  yield '\n}\n';
}
