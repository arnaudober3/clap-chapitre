/**
 * The avis announcement routes, called directly — on the model of NL-4.
 * Resend is stubbed by `installApiStub` (see `setResendOutcome`).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { onRequest as announceRoute } from '../../functions/api/admin/newsletter/announce/[articleId]';
import { onRequest as announceTestRoute } from '../../functions/api/admin/newsletter/announce-test/[articleId]';
import { onRequest as bilanTestRoute } from '../../functions/api/admin/newsletter/test/[bilanId]';
import { onRequest as adminArticleRoute } from '../../functions/api/admin/articles/[id]';
import { onRequest as newsletterIndexRoute } from '../../functions/api/admin/newsletter/index';
import { buildAnnouncement, renderAnnouncementHtml } from '../../functions/_lib/newsletter-email';
import { loadAnnouncement } from '../../functions/_lib/announcement';
import { createTestDb } from './d1';
import { SEED } from './fixtures';
import { signTestToken, TEST_ENV, setResendOutcome } from './api-server';
import type { D1Database, Env, Handler } from '../../functions/types';

let db: D1Database & { close(): void };

beforeEach(() => {
  db = createTestDb();
  db.exec(`${SEED}
    INSERT INTO newsletter_subscribers (email, status, subscribed_at, unsubscribe_token) VALUES
      ('a@exemple.fr', 'subscribed', datetime('now'), 'tok-a'),
      ('b@exemple.fr', 'subscribed', datetime('now'), 'tok-b');
    INSERT INTO newsletter_subscribers (email, status, subscribed_at, unsubscribed_at, unsubscribe_token)
      VALUES ('c@exemple.fr', 'unsubscribed', datetime('now'), datetime('now'), 'tok-c');
  `);
});

afterEach(() => {
  setResendOutcome('ok');
});

async function call(
  route: Handler,
  params: Record<string, string>,
  options: { method?: string; body?: unknown; env?: Env; signed?: boolean } = {},
) {
  const headers: Record<string, string> = {};
  if (options.signed !== false) headers.Authorization = `Bearer ${await signTestToken()}`;
  if (options.body) headers['content-type'] = 'application/json';
  return route({
    request: new Request('http://localhost/api/admin/x', {
      method: options.method ?? 'POST',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    }),
    env: options.env ?? { ...TEST_ENV, DB: db },
    params,
  });
}

const announce = (
  articleId: string,
  { section = 'critique', ...options }: { section?: string } & Parameters<typeof call>[2] = {},
) => call(announceRoute, { articleId }, { body: { section }, ...options });

const announcedKinds = async () =>
  (await db.prepare('SELECT kind FROM article_announcements ORDER BY kind').all<{ kind: string }>())
    .results.map((row) => row.kind);

/** An opinion online and a résumé still being written, beside the critique. */
const SECTIONS = `
  INSERT INTO article_sections (article_id, kind, excerpt, body, status, published_at) VALUES
    ('un-dernier-ete', 'opinion', 'Accroche opinion', 'Le texte **fort** de l’opinion.', 'published', '2026-07-20'),
    ('un-dernier-ete', 'resume', 'Accroche résumé', 'Toute l’histoire.', 'draft', NULL);`;

describe('NL-6 announcing an avis', () => {
  it('mails each section once, on its own', async () => {
    db.exec(SECTIONS);
    expect((await announce('un-dernier-ete', { section: 'opinion' })).status).toBe(201);
    expect((await announce('un-dernier-ete')).status).toBe(201);
    expect((await announce('un-dernier-ete', { section: 'opinion' })).status).toBe(409);
    expect(await announcedKinds()).toEqual(['critique', 'opinion']);
  });

  it('refuses a section that is not online, even on a live article', async () => {
    db.exec(SECTIONS);
    expect((await announce('un-dernier-ete', { section: 'resume' })).status).toBe(404);
    db.exec("UPDATE articles SET critique_held = 1 WHERE id = 'un-dernier-ete'");
    expect((await announce('un-dernier-ete')).status).toBe(404);
    expect(await announcedKinds()).toEqual([]);
  });

  it('names an unknown section', async () => {
    expect((await announce('un-dernier-ete', { section: 'bilan' })).status).toBe(422);
  });

  it('gives back only the slot of the section that failed', async () => {
    db.exec(SECTIONS);
    await announce('un-dernier-ete');
    setResendOutcome('fail');
    expect((await announce('un-dernier-ete', { section: 'opinion' })).status).toBe(502);
    expect(await announcedKinds()).toEqual(['critique']);
  });

  it('mails every subscribed address and records the announcement', async () => {
    const response = await announce('un-dernier-ete');
    expect(response.status).toBe(201);
    const payload = await response.json();
    expect(payload.recipientCount).toBe(2);
    expect(payload.failureCount).toBe(0);
    expect(payload.sentAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    const row = await db
      .prepare("SELECT subject, recipient_count FROM article_announcements WHERE article_id = 'un-dernier-ete'")
      .first<{ subject: string; recipient_count: number }>();
    expect(row?.subject).toBe('Clap et chapitre — Nouvelle critique : Un dernier été');
    expect(row?.recipient_count).toBe(2);
  });

  it('never announces the same avis twice, unpublish and republish included', async () => {
    expect((await announce('un-dernier-ete')).status).toBe(201);
    expect((await announce('un-dernier-ete')).status).toBe(409);

    await db.exec(`
      UPDATE articles SET status = 'draft', published_at = NULL WHERE id = 'un-dernier-ete';
      UPDATE articles SET status = 'published', published_at = '2026-08-01' WHERE id = 'un-dernier-ete';
    `);
    expect((await announce('un-dernier-ete')).status).toBe(409);
  });

  it('404s a draft or an unknown avis, and records nothing', async () => {
    expect((await announce('contre-champs')).status).toBe(404);
    expect((await announce('fantome')).status).toBe(404);
    const count = await db
      .prepare('SELECT count(*) AS n FROM article_announcements')
      .first<{ n: number }>();
    expect(count?.n).toBe(0);
  });

  it('gives the slot back when nothing went out, so a retry can send', async () => {
    setResendOutcome('fail');
    expect((await announce('un-dernier-ete')).status).toBe(502);
    const left = await db
      .prepare('SELECT count(*) AS n FROM article_announcements')
      .first<{ n: number }>();
    expect(left?.n).toBe(0);

    setResendOutcome('ok');
    expect((await announce('un-dernier-ete')).status).toBe(201);
  });

  it('refuses an anonymous caller', async () => {
    expect((await announce('un-dernier-ete', { signed: false })).status).toBe(401);
  });

  it('fails closed without the Resend key', async () => {
    const env = { ...TEST_ENV, DB: db, RESEND_API_KEY: undefined } as unknown as Env;
    expect((await announce('un-dernier-ete', { env })).status).toBe(500);
  });
});

describe('NL-6 proof copy', () => {
  it('sends a test, even for a draft, without recording anything', async () => {
    const response = await call(announceTestRoute, { articleId: 'contre-champs' }, {
      body: { section: 'critique', email: 'moi@exemple.fr' },
    });
    expect(response.status).toBe(200);
    const count = await db
      .prepare('SELECT count(*) AS n FROM article_announcements')
      .first<{ n: number }>();
    expect(count?.n).toBe(0);
  });

  it('names a bad address', async () => {
    const response = await call(announceTestRoute, { articleId: 'un-dernier-ete' }, {
      body: { section: 'critique', email: 'pas-une-adresse' },
    });
    expect(response.status).toBe(422);
  });

  it('does not exist without NEWSLETTER_TEST_SENDS — production has no avis proof copy', async () => {
    for (const flag of [undefined, '', '0', 'true']) {
      const env = { ...TEST_ENV, DB: db, NEWSLETTER_TEST_SENDS: flag };
      const response = await call(announceTestRoute, { articleId: 'un-dernier-ete' }, {
        body: { section: 'critique', email: 'moi@exemple.fr' },
        env,
      });
      expect(response.status).toBe(404);
    }
  });

  it('leaves the bilan proof copy alone, flag or not', async () => {
    const env = { ...TEST_ENV, DB: db, NEWSLETTER_TEST_SENDS: undefined };
    const response = await call(bilanTestRoute, { bilanId: '2026-07' }, {
      body: { subject: 'S', email: 'moi@exemple.fr' },
      env,
    });
    expect(response.status).toBe(200);
  });

  it('tells the avis editor whether its proof copy is on', async () => {
    const off = { ...TEST_ENV, DB: db, NEWSLETTER_TEST_SENDS: undefined };
    const article = await call(adminArticleRoute, { id: 'un-dernier-ete' }, { method: 'GET', env: off });
    expect((await article.json()).testSends).toBe(false);
    const on = await call(adminArticleRoute, { id: 'un-dernier-ete' }, { method: 'GET' });
    expect((await on.json()).testSends).toBe(true);
  });

  it('502s when Resend refuses', async () => {
    setResendOutcome('fail');
    const response = await call(announceTestRoute, { articleId: 'un-dernier-ete' }, {
      body: { section: 'critique', email: 'moi@exemple.fr' },
    });
    expect(response.status).toBe(502);
  });
});

describe('NL-6 what the editor reads back', () => {
  it('tells the avis editor whether the avis was announced', async () => {
    const before = await call(adminArticleRoute, { id: 'un-dernier-ete' }, { method: 'GET' });
    expect((await before.json()).announcedAt).toEqual({});

    await announce('un-dernier-ete');
    const after = await call(adminArticleRoute, { id: 'un-dernier-ete' }, { method: 'GET' });
    expect((await after.json()).announcedAt.critique).toMatch(/^\d{4}-\d{2}-\d{2} /);
  });

  it('lists the announcement among the sends, labelled as an avis', async () => {
    await announce('un-dernier-ete');
    const response = await call(newsletterIndexRoute, {}, { method: 'GET' });
    const { sends } = await response.json();
    expect(sends).toHaveLength(1);
    expect(sends[0]).toMatchObject({
      kind: 'avis',
      articleId: 'un-dernier-ete',
      section: 'critique',
      bilanId: '',
      title: 'Un dernier été',
      recipientCount: 2,
    });
  });
});

describe('NL-6 the e-mail itself', () => {
  const SITE = 'https://site.test';
  const source = {
    id: 'un-ete', medium: 'film', title: 'Un <été>', hook: 'Accroche & co', cover: 'cover-abc.jpg',
  };

  it('carries the critique, formatted like the page and escaped', () => {
    const mail = buildAnnouncement(
      { ...source, kind: 'critique', body: 'Un **grand** *film*.\n\n> Cité\n\n---\n\n<script>x</script>' },
      SITE,
    );
    expect(mail.eyebrow).toBe('Nouvelle critique · Film');
    const html = renderAnnouncementHtml(mail, `${SITE}/desinscription?token=t`);
    expect(html).toContain(`${SITE}/article/un-ete?section=critique`);
    expect(html).toContain(`${SITE}/api/media/cover-abc.jpg`);
    expect(html).toContain('Un &lt;été&gt;');
    expect(html).toContain('Accroche &amp; co');
    expect(html).toContain('Un <strong>grand</strong> <em>film</em>.');
    expect(html).toMatch(/<blockquote[^>]*>Cité<\/blockquote>/);
    expect(html).toContain('<hr');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Se désabonner');
  });

  it('carries an opinion or a résumé, with links that work from an inbox', () => {
    const mail = buildAnnouncement(
      {
        ...source,
        kind: 'resume',
        body: '## Le début\n\n- un\n- deux\n\nVoir _ici_ : [l’avis](/article/x) et [là](https://a.test/?b=1&c=2)',
      },
      SITE,
    );
    expect(mail.subject).toBe('Clap et chapitre — Nouveau résumé : Un <été>');
    expect(mail.bodyHtml).toMatch(/<h2[^>]*>Le début<\/h2>/);
    expect(mail.bodyHtml).toMatch(/<li[^>]*>un<\/li><li[^>]*>deux<\/li>/);
    expect(mail.bodyHtml).toContain('<em>ici</em>');
    expect(mail.bodyHtml).toContain(`href="${SITE}/article/x"`);
    expect(mail.bodyHtml).toContain('href="https://a.test/?b=1&amp;c=2"');
  });

  it('reads the section asked for, and never repeats a text that has no Accroche', async () => {
    db.exec(SECTIONS);
    const load = (kind: 'critique' | 'opinion' | 'resume') =>
      loadAnnouncement(db, 'un-dernier-ete', kind, SITE, { publishedOnly: false });
    expect(await load('opinion')).toMatchObject({
      hook: 'Accroche opinion',
      bodyHtml: expect.stringContaining('Le texte <strong>fort</strong> de l’opinion.'),
    });
    expect((await load('resume'))?.bodyHtml).toContain('Toute l’histoire.');

    db.exec("UPDATE article_sections SET excerpt = 'Toute l’histoire.' WHERE kind = 'resume'");
    expect((await load('resume'))?.hook).toBe('');
  });
});
