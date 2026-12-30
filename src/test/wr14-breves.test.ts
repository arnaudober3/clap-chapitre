/** The brèves of the monthly e-mail: written from the admin, read by nothing public. */
import { beforeEach, describe, expect, it } from 'vitest';
import { onRequest as brevesRoute } from '../../functions/api/admin/newsletter/breves/[bilanId]';
import { onRequest as bilanRoute } from '../../functions/api/admin/bilans/[id]';
import { onRequest as adminArticleRoute } from '../../functions/api/admin/articles/[id]';
import { onRequest as feed } from '../../functions/api/feed';
import { onRequest as articles } from '../../functions/api/articles/index';
import { onRequest as article } from '../../functions/api/articles/[id]';
import { onRequest as bilans } from '../../functions/api/bilans/index';
import { onRequest as publicBilan } from '../../functions/api/bilans/[id]';
import { onRequest as apropos } from '../../functions/api/pages/apropos';
import { onRequest as meSuivre } from '../../functions/api/pages/me-suivre';
import { onRequest as sitemap } from '../../functions/sitemap.xml';
import { createTestDb } from './d1';
import { createTestBucket, type TestBucket } from './r2';
import { signTestToken, TEST_ENV } from './api-server';
import { SEED } from './fixtures';
import type { Breve } from '../../shared/content';
import type { D1Database, Handler } from '../../functions/types';

let db: D1Database & { close(): void };
let bucket: TestBucket;

const key = (digit: string) => `cover-${digit.repeat(64)}.webp`;
const breve = (title: string, over: object = {}) => ({
  medium: 'livre',
  title,
  body: `Texte de ${title}`,
  cover: '',
  ...over,
});

beforeEach(async () => {
  db = createTestDb();
  db.exec(SEED);
  bucket = createTestBucket();
  for (const digit of ['a', 'b']) await bucket.put(key(digit), new ArrayBuffer(1));
});

async function call(
  route: Handler,
  method: string,
  params: Record<string, string>,
  body?: unknown,
  token = true,
) {
  return route({
    request: new Request('http://localhost/x', {
      method,
      headers: token ? { authorization: `Bearer ${await signTestToken()}` } : {},
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env: { ...TEST_ENV, DB: db, MEDIA: bucket },
    params,
  });
}

const put = (breves: unknown, bilanId = '2026-07') =>
  call(brevesRoute, 'PUT', { bilanId }, { breves });
const stored = async (): Promise<Breve[]> =>
  (await (await call(bilanRoute, 'GET', { id: '2026-07' })).json()).breves;
const titles = async () => (await stored()).map((entry) => entry.title);

const MONTH = {
  id: '2026-07',
  monthLabel: 'Juillet',
  title: 'Les longues soirées',
  status: 'published',
  avis: ['un-dernier-ete'],
};

describe('WR-14 PUT /api/admin/newsletter/breves/:bilanId', () => {
  it('needs the admin token', async () => {
    const answer = await call(brevesRoute, 'PUT', { bilanId: '2026-07' }, { breves: [] }, false);
    expect(answer.status).toBe(401);
  });

  it('replaces the whole list, in the order given, and keeps the ids it knows', async () => {
    expect(await stored()).toEqual([]);
    const response = await put([breve('A'), breve('B', { cover: key('a') }), breve('C')]);
    expect(response.status).toBe(200);
    const { breves } = await response.json();
    expect(await stored()).toEqual(breves);
    expect(await titles()).toEqual(['A', 'B', 'C']);

    const [a, b, c] = breves;
    await put([c, breve('D'), a, { ...b, title: 'B bis' }]);
    const after = await stored();
    expect(after.map((entry) => entry.title)).toEqual(['C', 'D', 'A', 'B bis']);
    expect([after[0].id, after[2].id, after[3].id]).toEqual([c.id, a.id, b.id]);
    expect(new Set(after.map((entry) => entry.id)).size).toBe(4);
  });

  it('gives a new id to one that comes back or that belongs to another month', async () => {
    const [a, b] = (await (await put([breve('A'), breve('B')])).json()).breves;
    await put([a]);
    expect((await put([a, b, breve('E', { id: '2020-01-9' })])).status).toBe(200);
    expect(await titles()).toEqual(['A', 'B', 'E']);
    expect((await stored()).every((entry) => entry.id.startsWith('2026-07-'))).toBe(true);
  });

  it('names what is wrong, and changes nothing', async () => {
    await put([breve('A')]);
    const bad: Array<[unknown, string]> = [
      [undefined, 'breves'],
      [[breve('  ')], 'title'],
      [[breve('X', { body: '' })], 'body'],
      [[breve('X', { medium: 'flim' })], 'medium'],
      [[breve('X', { cover: '../secret' })], 'cover'],
      [[breve('X', { id: 'z' }), breve('Y', { id: 'z' })], 'breves'],
    ];
    for (const [breves, field] of bad) {
      const response = await put(breves);
      expect(response.status, field).toBe(422);
      expect((await response.json()).error).toContain(field);
    }
    expect(await titles()).toEqual(['A']);
  });

  it('404s a month that is absent or not published', async () => {
    expect((await put([], '2030-01')).status).toBe(404);
    await db.exec("UPDATE bilans SET status = 'draft', published_at = NULL WHERE id = '2026-07';");
    expect((await put([breve('A')])).status).toBe(404);
  });

  it('409s once the e-mail has left; a booking does not count', async () => {
    await db.exec(`INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,scheduled_at)
      VALUES ('dep','2026-07','O','T','scheduled','2030-01-01 07:00:00');`);
    expect((await put([breve('A')])).status).toBe(200);
    await db.exec(
      "UPDATE newsletter_sends SET status = 'sent', scheduled_at = NULL, sent_at = '2026-08-02 07:00:00';",
    );
    expect((await put([])).status).toBe(409);
    expect(await titles()).toEqual(['A']);
  });
});

describe('WR-14 brèves and their month', () => {
  it('survive a save of the month, whatever its body carries', async () => {
    await put([breve('A')]);
    const saved = await call(bilanRoute, 'PUT', { id: '2026-07' }, { ...MONTH, breves: [] });
    expect(saved.status).toBe(200);
    expect(await titles()).toEqual(['A']);
  });

  it('leave with it, covers included', async () => {
    await put([breve('A', { cover: key('a') })]);
    expect((await call(bilanRoute, 'DELETE', { id: '2026-07' })).status).toBe(204);
    const left = await db.prepare('SELECT count(*) AS n FROM bilan_breves').first<{ n: number }>();
    expect(left?.n).toBe(0);
    expect(bucket.keys()).toEqual([key('b')]);
  });

  it('are returned by no public route', async () => {
    await put([breve('Introuvable', { cover: key('a') })]);
    const routes: Array<[Handler, string, Record<string, string>?]> = [
      [publicBilan, '/api/bilans/2026-07', { id: '2026-07' }],
      [publicBilan, '/api/bilans/latest', { id: 'latest' }],
      [bilans, '/api/bilans'],
      [feed, '/api/feed'],
      [articles, '/api/articles?medium=livre'],
      [article, '/api/articles/un-dernier-ete', { id: 'un-dernier-ete' }],
      [apropos, '/api/pages/apropos'],
      [meSuivre, '/api/pages/me-suivre'],
      [sitemap, '/sitemap.xml'],
    ];
    for (const [route, path, params = {}] of routes) {
      const response = await route({
        request: new Request(`http://localhost${path}`),
        env: { ...TEST_ENV, DB: db },
        params,
      });
      expect(response.status, path).toBe(200);
      const body = await response.text();
      expect(body, path).not.toMatch(/Introuvable|breves/);
      expect(body, path).not.toContain(key('a'));
    }
  });
});

describe('WR-14 covers', () => {
  it('sweeps a cover replaced or removed, and keeps one still in the list', async () => {
    await put([breve('A', { cover: key('a') }), breve('B', { cover: key('a') })]);
    await put([breve('A', { cover: key('a') })]);
    expect(bucket.keys()).toEqual([key('a'), key('b')]);
    await put([breve('A', { cover: key('b') })]);
    expect(bucket.keys()).toEqual([key('b')]);
    await put([]);
    expect(bucket.keys()).toEqual([]);
  });

  it('shares a cover with an article without either losing it', async () => {
    await db.prepare("UPDATE articles SET cover = ? WHERE id = 'un-dernier-ete'").bind(key('a')).run();
    await put([breve('A', { cover: key('a') })]);
    await put([]);
    expect(bucket.keys()).toContain(key('a'));

    await put([breve('A', { cover: key('a') })]);
    expect((await call(adminArticleRoute, 'DELETE', { id: 'un-dernier-ete' })).status).toBe(204);
    expect(bucket.keys()).toContain(key('a'));
  });
});
