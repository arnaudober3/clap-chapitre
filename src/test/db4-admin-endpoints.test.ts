/**
 * The back-office read endpoints, called directly.
 *
 * The first thing they have to get right is the gate: these are the routes that
 * hand out view counts and unpublished drafts, so an anonymous caller must get
 * nothing at all — not a filtered version. The rest checks that the query
 * parameters really reach the SQL, which is the half a page test cannot see.
 */
import { describe, expect, it, vi } from 'vitest';
import { createTestDb } from './d1';
import { SEED } from './fixtures';
import { signTestToken, TEST_ENV } from './api-server';
import { onRequestGet as adminArticles } from '../../functions/api/admin/articles/index';
import { onRequestGet as adminArticle } from '../../functions/api/admin/articles/[id]';
import { onRequestGet as adminBilans } from '../../functions/api/admin/bilans/index';
import { onRequestGet as adminBilan } from '../../functions/api/admin/bilans/[id]';
import { onRequestGet as dashboard } from '../../functions/api/admin/dashboard';
import { lastDays, lastMonths } from '../../functions/_lib/audience';
import type { Env } from '../../functions/types';

function env(sql = SEED): Env {
  const db = createTestDb();
  if (sql) void db.exec(sql);
  return { ...TEST_ENV, DB: db };
}

/** A signed-in request. */
async function get(url: string): Promise<Request> {
  return new Request(`http://localhost${url}`, {
    headers: { Authorization: `Bearer ${await signTestToken()}` },
  });
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

describe('DB-4 the admin gate', () => {
  const routes = [
    ['articles', adminArticles, '/api/admin/articles'],
    ['bilans', adminBilans, '/api/admin/bilans'],
    ['dashboard', dashboard, '/api/admin/dashboard'],
  ] as const;

  it.each(routes)('refuses %s without a token', async (_name, handler, url) => {
    const response = await handler({ request: new Request(`http://localhost${url}`), env: env() });
    expect(response.status).toBe(401);
    expect(await json<{ error: string }>(response)).toEqual({ error: 'Session invalide.' });
  });

  it.each(routes)('refuses %s with an expired token', async (_name, handler, url) => {
    const expired = await signTestToken(undefined, -1000);
    const response = await handler({
      request: new Request(`http://localhost${url}`, {
        headers: { Authorization: `Bearer ${expired}` },
      }),
      env: env(),
    });
    expect(response.status).toBe(401);
  });

  it('answers 500, not 401, when the server itself is misconfigured', async () => {
    // A broken deployment is not an expired session: getting this backwards
    // would have the editor signing in for ever against a server that cannot
    // accept them.
    const response = await adminArticles({
      request: new Request('http://localhost/api/admin/articles'),
      env: {} as Env,
    });
    expect(response.status).toBe(500);
  });
});

describe('DB-4 /api/admin/articles', () => {
  it('shows drafts first, and counts the whole catalogue separately', async () => {
    const response = await adminArticles({ request: await get('/api/admin/articles'), env: env() });
    const body = await json<{
      items: Array<{ id: string; status: string; views: number }>;
      total: number;
      catalogue: { total: number; drafts: number };
    }>(response);

    expect(body.items[0].status).toBe('draft');
    expect(body.total).toBe(3);
    expect(body.catalogue).toEqual({ total: 3, drafts: 1 });
    // View counts are exactly what makes this route privileged.
    expect(body.items.some((item) => item.views > 0)).toBe(true);
  });

  it('keeps the catalogue totals steady while the filter narrows the rows', async () => {
    const response = await adminArticles({
      request: await get('/api/admin/articles?status=draft'),
      env: env(),
    });
    const body = await json<{ total: number; catalogue: { total: number } }>(response);
    expect(body.total).toBe(1);
    // The subtitle must not move when the editor types in the search box.
    expect(body.catalogue.total).toBe(3);
  });

  it('searches titles without regard for case or accents', async () => {
    for (const term of ['ete', 'ÉTÉ', 'Été']) {
      const response = await adminArticles({
        request: await get(`/api/admin/articles?search=${encodeURIComponent(term)}`),
        env: env(),
      });
      const body = await json<{ items: Array<{ id: string }> }>(response);
      expect(body.items.map((item) => item.id)).toEqual(['un-dernier-ete']);
    }
  });

  it('treats a LIKE wildcard as a character, not as a pattern', async () => {
    const response = await adminArticles({
      request: await get('/api/admin/articles?search=%25'),
      env: env(),
    });
    // '%' matches no title here; unescaped it would have returned the catalogue.
    expect((await json<{ items: unknown[] }>(response)).items).toEqual([]);
  });

  it('sorts by views on request, and refuses a sort it does not know', async () => {
    const sorted = await adminArticles({
      request: await get('/api/admin/articles?status=published&sort=views'),
      env: env(),
    });
    const body = await json<{ items: Array<{ id: string }> }>(sorted);
    expect(body.items.map((item) => item.id)).toEqual(['un-dernier-ete', 'l-annee-de-la-pluie']);

    const rejected = await adminArticles({
      request: await get('/api/admin/articles?sort=alphabetique'),
      env: env(),
    });
    expect(rejected.status).toBe(400);
  });

  it('opens a draft, which the public route refuses', async () => {
    const response = await adminArticle({
      request: await get('/api/admin/articles/contre-champs'),
      env: env(),
      params: { id: 'contre-champs' },
    });
    const body = await json<{ article: { status: string; updatedAt: string } }>(response);
    expect(body.article.status).toBe('draft');
    // The wire carries the ISO edit time; the client words it.
    expect(body.article.updatedAt).toBeTruthy();
  });
});

describe('DB-4 /api/admin/bilans', () => {
  const WITH_DRAFT = `${SEED}
    INSERT INTO bilans (id,year,month,month_label,title,mood,status,updated_at,views,likes)
    VALUES ('2026-08',2026,8,'Août','Le mois en cours','','draft','2026-08-20T09:00:00Z',0,0);
  `;

  it('lists every month, drafts included, with its covers and its e-mail', async () => {
    const response = await adminBilans({
      request: await get('/api/admin/bilans'),
      env: env(`${WITH_DRAFT}
        UPDATE articles SET cover = 'cover-a.webp' WHERE id = 'l-annee-de-la-pluie';
        INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,sent_at)
        VALUES ('x','2026-07','S','T','sent','2026-08-03 08:00:00');`),
    });
    const body = await json<{ items: Array<{ id: string; covers: string[]; mail: unknown }> }>(
      response,
    );
    expect(body.items.map(({ id, covers, mail }) => ({ id, covers, mail }))).toEqual([
      { id: '2026-08', covers: [], mail: null },
      { id: '2026-07', covers: ['', 'cover-a.webp'], mail: { sentAt: '2026-08-03 08:00:00' } },
    ]);
  });

  /** What a new bilan would cover, the clock being at `now`. */
  async function nextAt(now: string, sql: string) {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    try {
      const response = await adminBilan({
        request: await get('/api/admin/bilans/next'),
        env: env(sql),
        params: { id: 'next' },
      });
      return (await json<{ next: { id: string } | null }>(response)).next;
    } finally {
      vi.useRealTimers();
    }
  }

  it('offers the current month, whatever is on file', async () => {
    expect(await nextAt('2026-02-10T12:00:00Z', '')).toEqual({ id: '2026-02', year: 2026, month: 2 });
    expect(await nextAt('2027-01-02T12:00:00Z', '')).toEqual({ id: '2027-01', year: 2027, month: 1 });
    // SEED stops at July: the months since are not made up for, one at a time.
    expect(await nextAt('2026-10-10T12:00:00Z', SEED)).toMatchObject({ id: '2026-10' });
  });

  it('reads the month on the Paris calendar', async () => {
    // Already the 1st of September there.
    expect(await nextAt('2026-08-31T22:30:00Z', '')).toMatchObject({ id: '2026-09' });
    expect(await nextAt('2026-08-31T21:30:00Z', '')).toMatchObject({ id: '2026-08' });
  });

  it('has nothing to offer once the current month has its bilan', async () => {
    expect(await nextAt('2026-07-20T12:00:00Z', SEED)).toBeNull();
  });
});

describe('DB-4 /api/admin/dashboard', () => {
  // Five real view_hits, all within the last few hours — enough to give the
  // KPI and the trend's peak a known, non-zero value instead of asserting on
  // whatever an empty events table happens to compute.
  const WITH_VIEWS = `${SEED}
    INSERT INTO view_hits (target_type, target_id, viewed_at) VALUES
      ('bilan', '2026-07', datetime('now')),
      ('bilan', '2026-07', datetime('now', '-1 hours')),
      ('article', 'un-dernier-ete', datetime('now', '-2 hours')),
      ('article', 'un-dernier-ete', datetime('now', '-3 hours')),
      ('article', 'l-annee-de-la-pluie', datetime('now', '-4 hours'));
  `;

  it('computes the KPIs from real events and derives the ranking from the content tables', async () => {
    const response = await dashboard({
      request: await get('/api/admin/dashboard'),
      env: env(WITH_VIEWS),
    });
    const body = await json<{
      period: string;
      kpis: Array<{ key: string; value: number; deltaPct: number }>;
      leaderboard: Array<{ id: string; kind: string }>;
      series: Array<{ date: string; views: number }>;
    }>(response);

    expect(body.period).toBe('30j');
    // Five views in this window, none in the one before; nothing else happened.
    expect(body.kpis).toEqual([
      { key: 'views', value: 5, deltaPct: 100 },
      { key: 'likes', value: 0, deltaPct: 0 },
      { key: 'comments', value: 0, deltaPct: 0 },
      { key: 'shares', value: 0, deltaPct: 0 },
    ]);
    // Articles and months are ranked together, by their running counters.
    expect(body.leaderboard.map((row) => `${row.kind} ${row.id}`)).toEqual([
      'bilan 2026-07',
      'article un-dernier-ete',
      'article l-annee-de-la-pluie',
    ]);
    // Every day of the window has its point, read or not.
    expect(body.series.map((point) => point.date)).toEqual(lastDays(30));
    expect(body.series.reduce((sum, point) => sum + point.views, 0)).toBe(5);
  });

  it('counts by month over a year', async () => {
    const response = await dashboard({
      request: await get('/api/admin/dashboard?period=12m'),
      env: env(WITH_VIEWS),
    });
    const { series } = await json<{ series: Array<{ date: string; views: number }> }>(response);
    expect(series.map((point) => point.date)).toEqual(lastMonths(12));
    expect(series.reduce((sum, point) => sum + point.views, 0)).toBe(5);
  });

  it('says what waits for the editor', async () => {
    const todo = async (sql: string) =>
      (
        await json<{ todo: Record<string, unknown> }>(
          await dashboard({ request: await get('/api/admin/dashboard'), env: env(sql) }),
        )
      ).todo;

    expect(await todo(SEED)).toMatchObject({
      missed: [],
      comments: { count: 0, oldest: null },
      mail: { bilanId: '2026-07', subscribers: 0 },
      months: [],
      sections: [{ id: 'contre-champs', section: 'critique' }],
    });
    const send = (status: string, scheduledAt = 'NULL', sentAt = 'NULL') =>
      `INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,scheduled_at,sent_at)
       VALUES ('${status}','2026-07','S','T','${status}',${scheduledAt},${sentAt});`;
    // A departure that failed is a matter of its own, until something replaces it.
    expect(await todo(SEED + send('failed'))).toMatchObject({ missed: ['2026-07'], mail: null });
    expect(await todo(SEED + send('failed') + send('sent', 'NULL', "'2026-08-03 08:00:00'"))).toMatchObject({ missed: [], mail: null });
    expect(await todo(SEED + send('scheduled', "'2030-01-01 08:00:00'"))).toMatchObject({ missed: [], mail: null });
  });

  it('falls back to the default period rather than 400ing on a stale bookmark', async () => {
    const response = await dashboard({
      request: await get('/api/admin/dashboard?period=1789'),
      env: env(),
    });
    expect(response.status).toBe(200);
    expect((await json<{ period: string }>(response)).period).toBe('30j');
  });
});
