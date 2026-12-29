import { EXPORT_SECTIONS, type ExportPage } from '@spiritualhealing/shared';
import { describe, expect, it, vi } from 'vitest';
import type { ApiFailure, UserQuery } from '@/lib/api/api-client';
import { ExportInterruptedError, startExport } from './data-export';

const NOW = new Date('2027-01-05T10:00:00Z');
const failure = (code: ApiFailure['code']): ApiFailure => ({
  ok: false,
  status: 0,
  code,
  fieldErrors: {},
});

/** Answers each path with what is listed for it, in order; everything else is an empty section. */
function apiWith(answers: Readonly<Record<string, (ExportPage | ApiFailure)[]>>) {
  const paths: string[] = [];
  const query = (({ path }: { path: string }) => {
    paths.push(path);
    const section = path.replace(/^.*data-export\/(\w+).*$/, '$1');
    const answer = answers[path]?.shift() ?? { section, items: [], nextCursor: null };
    return Promise.resolve('ok' in answer ? answer : { ok: true, data: answer });
  }) as UserQuery;
  return { query, paths };
}

async function readAll(file: AsyncGenerator<string, void>): Promise<string> {
  let text = '';
  for await (const piece of file) {
    text += piece;
  }
  return text;
}

describe('startExport', () => {
  it('writes every page of every section into one valid document', async () => {
    const tricky = { text: 'Line one\n"quoted" </script> आज' };
    const { query, paths } = apiWith({
      '/me/data-export/journal': [
        { section: 'journal', items: [tricky, { n: 1 }], nextCursor: '2026-12-01' },
      ],
      '/me/data-export/journal?cursor=2026-12-01': [
        { section: 'journal', items: [{ n: 2 }], nextCursor: null },
      ],
    });
    const start = await startExport(query, NOW);
    const document = JSON.parse(start.ok ? await readAll(start.file) : '') as Record<
      string,
      unknown
    >;
    expect(Object.keys(document)).toEqual(['exportedAt', ...EXPORT_SECTIONS]);
    expect(document.exportedAt).toBe('2027-01-05T10:00:00.000Z');
    expect(document.journal).toEqual([tricky, { n: 1 }, { n: 2 }]);
    expect(document.account).toEqual([]);
    expect(paths).toHaveLength(EXPORT_SECTIONS.length + 1);
  });

  it('says so before starting when a fresh sign-in is needed', async () => {
    const { query } = apiWith({
      '/me/data-export/account': [failure('reauthentication_required')],
    });
    expect(await startExport(query, NOW)).toMatchObject({
      ok: false,
      failure: { code: 'reauthentication_required' },
    });
  });

  it('waits when the API asks it to slow down, then goes on where it was', async () => {
    const { query } = apiWith({
      '/me/data-export/mood': [
        failure('rate_limited'),
        failure('rate_limited'),
        { section: 'mood', items: [{ mood: 7 }], nextCursor: null },
      ],
    });
    const pause = vi.fn(() => Promise.resolve());
    const start = await startExport(query, NOW, pause);
    expect(start.ok ? await readAll(start.file) : '').toContain('{"mood":7}');
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it('breaks off loudly instead of ending early', async () => {
    const { query } = apiWith({ '/me/data-export/bookings': [failure('network_error')] });
    const start = await startExport(query, NOW);
    await expect(start.ok ? readAll(start.file) : null).rejects.toThrow(ExportInterruptedError);
  });
});
