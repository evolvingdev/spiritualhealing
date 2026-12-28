import { randomUUID } from 'node:crypto';
import type {
  JournalEntry,
  JournalEntryList,
  Practice,
  PracticeLog,
  PracticeLogList,
  PracticeSummary,
} from '@spiritualhealing/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { ApiHarness, DAY_MS } from './support/api-harness.js';
import { expectErrorEnvelope } from './support/error-envelope.js';
import type { SensitiveTable } from './support/identity-fixtures.js';

const TABLES: readonly SensitiveTable[] = [
  'mood_checkins',
  'practices',
  'practice_logs',
  'journal_entries',
];
const MAX_PRACTICES = 20;

const CHECKIN = {
  mood: 8,
  energy: 7,
  stress: 3,
  sleepHours: 7.5,
  activities: ['Morning walk'],
  notes: 'Quietly hopeful today.',
};
const PRACTICE = {
  name: 'Evening prayer',
  type: 'prayer',
  targetMinutes: 10,
  frequency: 'daily',
  description: null,
};
const LOG = {
  durationMinutes: 20,
  mood: 'good',
  clarity: 8,
  peace: 9,
  gratitude: 8,
  insights: 'Thoughts passed like clouds.',
  challenges: null,
  notes: null,
};
const GRATITUDE = {
  kind: 'gratitude',
  items: ['Family', 'बारिश की खुशबू'],
  mood: 'peaceful',
  reflection: null,
};
/** Words that appear above, and must never appear in the database or the logs. */
const SECRET_WORDS = /hopeful|Evening prayer|clouds|Family|Morning walk/;

describe('self-tracking (API)', () => {
  let api: ApiHarness;
  let call: ApiHarness['call'];
  let fixtures: ApiHarness['fixtures'];

  /** `days` ago on an Indian calendar. */
  const day = (daysAgo: number): string =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
      new Date(api.testApp.clock.now().getTime() - daysAgo * DAY_MS),
    );

  const tracker = async () => {
    const client = await api.signIn('client');
    await api.giveConsent(client.token, 'self_tracking');
    return client;
  };
  const addPractice = async (token: string, overrides: object = {}): Promise<Practice> => {
    const created = await call('post', '/tracking/practices', token, { ...PRACTICE, ...overrides });
    expect(created.status).toBe(201);
    return created.body as Practice;
  };
  const addLog = async (token: string, practiceId: string, date: string): Promise<PracticeLog> => {
    const created = await call('post', `/tracking/practices/${practiceId}/logs`, token, {
      ...LOG,
      date,
    });
    expect(created.status).toBe(201);
    return created.body as PracticeLog;
  };
  const writeEntry = async (token: string, date: string): Promise<JournalEntry> => {
    const created = await call('post', '/tracking/journal', token, { date, entry: GRATITUDE });
    expect(created.status).toBe(201);
    return created.body as JournalEntry;
  };
  /** One record of every kind. */
  const fillIn = async (token: string) => {
    expect((await call('put', `/tracking/mood/${day(0)}`, token, CHECKIN)).status).toBe(200);
    const practice = await addPractice(token);
    const log = await addLog(token, practice.id, day(0));
    const entry = await writeEntry(token, day(0));
    return { practice, log, entry };
  };
  const storedContent = async (userId: string): Promise<string[]> =>
    (await Promise.all(TABLES.map((table) => fixtures.rawContent(table, userId)))).flat();

  beforeAll(async () => {
    api = await ApiHarness.start({
      runtime: inject('runtimeDatabaseUrl'),
      fixtures: inject('fixturesDatabaseUrl'),
    });
    ({ call, fixtures } = api);
  });

  beforeEach(() => {
    api.testApp.clock.reset();
  });

  afterAll(async () => {
    await api.stop();
  });

  it('stores nothing until the user agrees to self-tracking, whatever else they agreed to', async () => {
    const { identity, token } = await api.signIn('client');
    await api.giveConsent(token, 'session_records');
    const attempts = [
      await call('put', `/tracking/mood/${day(0)}`, token, CHECKIN),
      await call('post', '/tracking/practices', token, PRACTICE),
      await call('post', '/tracking/journal', token, { date: day(0), entry: GRATITUDE }),
    ];
    for (const { status, body } of attempts) {
      expect(status).toBe(403);
      expectErrorEnvelope(body, 'consent_required');
    }
    expect(await storedContent(identity.userId)).toEqual([]);
  });

  describe('mood', () => {
    it('keeps one check-in per day, and reads them back by date', async () => {
      const { token } = await tracker();
      await call('put', `/tracking/mood/${day(2)}`, token, CHECKIN);
      await call('put', `/tracking/mood/${day(0)}`, token, { ...CHECKIN, mood: 4 });
      const replaced = await call('put', `/tracking/mood/${day(0)}`, token, {
        ...CHECKIN,
        mood: 9,
      });
      expect(replaced.body).toEqual({ date: day(0), ...CHECKIN, mood: 9 });

      const range = `/tracking/mood?from=${day(6)}&to=${day(0)}`;
      expect((await call('get', range, token)).body).toEqual({
        items: [
          { date: day(2), ...CHECKIN },
          { date: day(0), ...CHECKIN, mood: 9 },
        ],
      });
      expect((await call('delete', `/tracking/mood/${day(2)}`, token)).status).toBe(204);
      expect((await call('delete', `/tracking/mood/${day(2)}`, token)).status).toBe(404);
    });

    it('accepts today where the user is, but not tomorrow', async () => {
      const { token } = await tracker();
      await call('patch', '/me/profile', token, { timeZone: 'Pacific/Kiritimati' });
      const farEast = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Kiritimati' });
      const now = api.testApp.clock.now().getTime();
      const today = farEast.format(now);
      const tomorrow = farEast.format(now + DAY_MS);
      expect((await call('put', `/tracking/mood/${today}`, token, CHECKIN)).status).toBe(200);
      const early = await call('put', `/tracking/mood/${tomorrow}`, token, CHECKIN);
      expect(early.status).toBe(400);
      expectErrorEnvelope(early.body, 'validation_error');
    });

    it.each(['/tracking/mood', '/tracking/mood?from=2027-01-01&to=2027-02-01'])(
      'rejects the range in %s',
      async (path) => {
        const { token } = await tracker();
        expect((await call('get', path, token)).status).toBe(400);
      },
    );
  });

  describe('practices', () => {
    it('keep streaks and totals, by day or by week', async () => {
      const { token } = await tracker();
      const daily = await addPractice(token);
      const weekly = await addPractice(token, { name: 'Temple service', frequency: 'weekly' });
      for (const daysAgo of [0, 1, 2, 5, 6]) {
        await addLog(token, daily.id, day(daysAgo));
      }
      await addLog(token, daily.id, day(0));
      await addLog(token, weekly.id, day(0));
      await addLog(token, weekly.id, day(7));

      const summary = await call('get', '/tracking/practices/summary', token);
      expect((summary.body as PracticeSummary).items).toEqual([
        {
          practiceId: daily.id,
          frequency: 'daily',
          currentStreak: 3,
          longestStreak: 3,
          totalSessions: 6,
          totalMinutes: 120,
          lastPracticedOn: day(0),
        },
        {
          practiceId: weekly.id,
          frequency: 'weekly',
          currentStreak: 2,
          longestStreak: 2,
          totalSessions: 2,
          totalMinutes: 40,
          lastPracticedOn: day(0),
        },
      ]);
    });

    it('can be changed, switched off, and deleted with their sessions', async () => {
      const { identity, token } = await tracker();
      const { id } = await addPractice(token);
      await addLog(token, id, day(0));
      const changed = await call('put', `/tracking/practices/${id}`, token, {
        ...PRACTICE,
        name: 'Night prayer',
        isActive: false,
      });
      expect(changed.body).toEqual({ id, ...PRACTICE, name: 'Night prayer', isActive: false });
      expect((await call('get', '/tracking/practices', token)).body).toEqual({
        items: [changed.body],
      });
      expect((await call('delete', `/tracking/practices/${id}`, token)).status).toBe(204);
      expect(await storedContent(identity.userId)).toEqual([]);
    });

    it('list their sessions page by page, latest first, several a day included', async () => {
      const { token } = await tracker();
      const { id } = await addPractice(token);
      const logs = [];
      for (const daysAgo of [3, 0, 0, 1]) {
        logs.push(await addLog(token, id, day(daysAgo)));
      }
      const seen: PracticeLog[] = [];
      let cursor: string | null = '';
      while (cursor !== null) {
        const query: string = cursor === '' ? '' : `&cursor=${cursor}`;
        const page = await call('get', `/tracking/practices/${id}/logs?limit=1${query}`, token);
        const body = page.body as PracticeLogList;
        seen.push(...body.items);
        cursor = body.nextCursor;
      }
      expect(seen.map(({ date }) => date)).toEqual([day(0), day(0), day(1), day(3)]);
      expect(new Set(seen.map((log) => log.id))).toEqual(new Set(logs.map((log) => log.id)));

      const path = `/tracking/practices/${id}/logs/${logs[0]?.id ?? ''}`;
      expect((await call('delete', path, token)).status).toBe(204);
      expect((await call('delete', path, token)).status).toBe(404);
    });

    it('are capped, even when several are added at once', async () => {
      const { identity, token } = await tracker();
      for (let index = 0; index < MAX_PRACTICES - 1; index += 1) {
        await addPractice(token);
      }
      const last = await Promise.all(
        Array.from({ length: 4 }, () => call('post', '/tracking/practices', token, PRACTICE)),
      );
      expect(last.map(({ status }) => status).toSorted()).toEqual([201, 409, 409, 409]);
      expect(await fixtures.rawContent('practices', identity.userId)).toHaveLength(MAX_PRACTICES);
    });
  });

  describe('journal', () => {
    it('writes, reads, replaces and deletes entries', async () => {
      const { token } = await tracker();
      const written = await writeEntry(token, day(1));
      const path = `/tracking/journal/${written.id}`;
      expect((await call('get', path, token)).body).toEqual(written);

      const freeText = {
        kind: 'free_text',
        text: 'पहली पंक्ति\nSecond line',
        mood: null,
        reflection: 'Slept well.',
      };
      const replaced = await call('put', path, token, { date: day(2), entry: freeText });
      expect(replaced.body).toMatchObject({ id: written.id, date: day(2), entry: freeText });
      expect((await call('delete', path, token)).status).toBe(204);
      expect((await call('get', path, token)).status).toBe(404);
    });

    it('lists entries latest first', async () => {
      const { token } = await tracker();
      for (const daysAgo of [2, 0, 1]) {
        await writeEntry(token, day(daysAgo));
      }
      const first = (await call('get', '/tracking/journal?limit=2', token))
        .body as JournalEntryList;
      expect(first.items.map(({ date }) => date)).toEqual([day(0), day(1)]);
      const second = await call(
        'get',
        `/tracking/journal?limit=2&cursor=${first.nextCursor ?? ''}`,
        token,
      );
      expect(second.body).toMatchObject({ items: [{ date: day(2) }], nextCursor: null });
      expect((await call('get', '/tracking/journal?cursor=forged', token)).status).toBe(400);
    });
  });

  describe('privacy', () => {
    it('leaves nothing readable in the database', async () => {
      const { identity, token } = await tracker();
      await fillIn(token);
      const stored = await storedContent(identity.userId);
      expect(stored).toHaveLength(4);
      for (const raw of stored) {
        expect(raw).not.toMatch(SECRET_WORDS);
        expect(raw).not.toMatch(/"mood"|"type"/);
      }
    });

    it('stays closed even if someone with database access changes its owner', async () => {
      const [owner, thief] = await Promise.all([tracker(), tracker()]);
      const { entry } = await fillIn(owner.token);
      await fixtures.reassignJournalEntry(entry.id, thief.identity.userId);
      const response = await call('get', `/tracking/journal/${entry.id}`, thief.token);
      expect(response.status).toBe(500);
      expect(JSON.stringify(response.body)).not.toMatch(SECRET_WORDS);
    });

    it('answers 404 for another person’s records, changing nothing', async () => {
      const [owner, stranger] = await Promise.all([tracker(), tracker()]);
      const { practice, log, entry } = await fillIn(owner.token);
      const { token } = stranger;
      const practicePath = `/tracking/practices/${practice.id}`;
      const attempts = [
        await call('put', practicePath, token, PRACTICE),
        await call('delete', practicePath, token),
        await call('get', `${practicePath}/logs`, token),
        await call('post', `${practicePath}/logs`, token, { ...LOG, date: day(0) }),
        await call('delete', `${practicePath}/logs/${log.id}`, token),
        await call('get', `/tracking/journal/${entry.id}`, token),
        await call('put', `/tracking/journal/${entry.id}`, token, {
          date: day(0),
          entry: GRATITUDE,
        }),
        await call('delete', `/tracking/journal/${entry.id}`, token),
        await call('delete', `/tracking/mood/${day(0)}`, token),
      ];
      expect(attempts.map(({ status }) => status)).toEqual(attempts.map(() => 404));
      const range = `/tracking/mood?from=${day(0)}&to=${day(0)}`;
      expect((await call('get', range, token)).body).toEqual({ items: [] });
      expect(await storedContent(owner.identity.userId)).toHaveLength(4);
    });

    it.each(['practitioner', 'admin'] as const)('gives a %s no way in', async (role) => {
      const { token } = await api.signIn(role);
      for (const path of [
        '/tracking/practices',
        '/tracking/journal',
        `/tracking/journal/${randomUUID()}`,
        `/tracking/mood?from=${day(1)}&to=${day(0)}`,
      ]) {
        const response = await call('get', path, token);
        expect(response.status).toBe(403);
        expectErrorEnvelope(response.body, 'forbidden');
        expect((await call('get', path)).status).toBe(401);
      }
    });

    it('deletes everything when consent is withdrawn, and only for that person', async () => {
      const [leaving, staying] = await Promise.all([tracker(), tracker()]);
      await Promise.all([fillIn(leaving.token), fillIn(staying.token)]);
      const withdrawn = await call('delete', '/me/consents/self_tracking', leaving.token);
      expect(withdrawn.status).toBe(204);
      expect(await storedContent(leaving.identity.userId)).toEqual([]);
      expect(await storedContent(staying.identity.userId)).toHaveLength(4);
      const again = await call('post', '/tracking/practices', leaving.token, PRACTICE);
      expect(again.status).toBe(403);
    });

    it('deletes everything with the identity, and never logs any of it', async () => {
      const { identity, token } = await tracker();
      await fillIn(token);
      await fixtures.deleteUser(identity.userId);
      expect(await storedContent(identity.userId)).toEqual([]);
      expect(api.testApp.logs()).not.toMatch(SECRET_WORDS);
    });
  });
});
