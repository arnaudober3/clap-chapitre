/**
 * The three sections of an article, published separately: what the writes store,
 * and above all what the public routes refuse to say about the unpublished ones.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { onRequest as articlesRoute } from '../../functions/api/admin/articles/index';
import { onRequest as adminArticle } from '../../functions/api/admin/articles/[id]';
import { onRequest as publicArticle } from '../../functions/api/articles/[id]';
import { onRequest as publicList } from '../../functions/api/articles/index';
import { onRequest as feed } from '../../functions/api/feed';
import { onRequest as publicBilan } from '../../functions/api/bilans/[id]';
import { onRequest as adminBilan } from '../../functions/api/admin/bilans/[id]';
import { onRequest as middleware } from '../../functions/_middleware';
import { TEST_ENV, signTestToken } from './api-server';
import { createTestDb } from './d1';
import { SEED } from './fixtures';
import type { D1Database, Handler } from '../../functions/types';

let db: D1Database & { close(): void };

beforeEach(() => {
  db = createTestDb();
  db.exec(SEED);
});

const ID = 'un-dernier-ete';

async function call(handler: Handler, method: string, id?: string, body?: unknown, admin = true) {
  return handler({
    request: new Request('http://localhost/x', {
      method,
      headers: {
        'content-type': 'application/json',
        ...(admin ? { authorization: `Bearer ${await signTestToken()}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env: { ...TEST_ENV, DB: db },
    params: id ? { id } : undefined,
  });
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
const read = async (response: Response | Promise<Response>): Promise<any> =>
  (await response).json();

const AVIS = {
  title: 'Un dernier été',
  medium: 'film',
  excerpt: 'EXTRAIT-CRITIQUE',
  hook: 'ACCROCHE-CRITIQUE',
  body: 'CORPS-CRITIQUE',
  forThoseWho: 'POURCEUX-CRITIQUE',
  readingTime: '9 min de lecture',
  pullQuote: 'CITATION-CRITIQUE',
  cover: '',
  status: 'draft',
};
const opinion = (status: string) => ({
  kind: 'opinion', status, excerpt: 'Phrase opinion', body: 'Texte opinion',
});
const resume = (status: string) => ({
  kind: 'resume', status, excerpt: 'Phrase résumé', body: 'Texte résumé',
});

const put = (patch: object, id = ID) => call(adminArticle, 'PUT', id, { ...AVIS, ...patch });
const row = () =>
  db
    .prepare('SELECT status, published_at, critique_held FROM articles WHERE id = ?')
    .bind(ID)
    .first<{ status: string; published_at: string | null; critique_held: number }>();

describe('WR-12 publishing one section', () => {
  it('puts the article online through its opinion alone', async () => {
    const created = await call(articlesRoute, 'POST', undefined, {
      title: 'Tout neuf', medium: 'film', excerpt: '', cover: '', status: 'draft',
      sections: [opinion('published')],
    });
    expect(created.status).toBe(201);

    const view = await read(call(publicArticle, 'GET', 'tout-neuf', undefined, false));
    expect(view.hasCritique).toBe(false);
    expect(view.article.excerpt).toBe('Phrase opinion');
    expect(view.sections).toEqual([
      {
        kind: 'opinion',
        excerpt: 'Phrase opinion',
        body: 'Texte opinion',
        publishedAt: view.article.publishedAt,
      },
    ]);
  });

  it('introduces the article by its first published section, date included', async () => {
    await put({ status: 'published', sections: [opinion('published'), resume('published')] });
    // The critique keeps the date it was first published on; the others start today.
    expect((await row())?.published_at).toBe('2026-07-18');
    const { items } = await read(call(feed, 'GET', undefined, undefined, false));
    const card = items.find((item: { id: string }) => item.id === ID);
    expect(card.excerpt).toBe('EXTRAIT-CRITIQUE');
  });

  it('dates a held critique on the day it is released, not from another section', async () => {
    await put({ sections: [opinion('published')] });
    db.exec(`UPDATE article_sections SET published_at = '2020-01-01';
             UPDATE articles SET published_at = '2020-01-01' WHERE id = '${ID}';`);

    await put({ sections: [opinion('published')] });
    expect(await row()).toEqual({ status: 'published', published_at: '2020-01-01', critique_held: 1 });

    await put({ status: 'published', sections: [opinion('published')] });
    const released = await row();
    expect(released?.critique_held).toBe(0);
    expect(released?.published_at).toBe(new Date().toISOString().slice(0, 10));
  });

  it('takes the article offline with its last published section', async () => {
    await put({ sections: [opinion('draft')] });
    expect(await row()).toEqual({ status: 'draft', published_at: null, critique_held: 0 });
    expect((await call(publicArticle, 'GET', ID, undefined, false)).status).toBe(404);
  });

  it('removes an omitted section, as a PUT replaces', async () => {
    await put({ status: 'published', sections: [opinion('draft'), resume('draft')] });
    await put({ status: 'published', sections: [resume('draft')] });
    const { sections } = await read(call(adminArticle, 'GET', ID));
    expect(sections).toEqual([resume('draft')]);
  });
});

describe('WR-12 what stays private', () => {
  it('says nothing public of a critique held back', async () => {
    // Everything that quotes it: the view, the lists, a neighbour, the month, a share card.
    await put({
      sections: [opinion('published')],
      related: [{ id: 'l-annee-de-la-pluie', note: 'NOTE-CRITIQUE' }],
      relatedToTitle: 'RAPPROCHER-CRITIQUE',
      relatedToNote: 'RAPPROCHER-CRITIQUE',
    });

    const answers = await Promise.all([
      call(publicArticle, 'GET', ID, undefined, false),
      call(publicArticle, 'GET', 'l-annee-de-la-pluie', undefined, false),
      call(publicList, 'GET', undefined, undefined, false),
      call(feed, 'GET', undefined, undefined, false),
      call(publicBilan, 'GET', '2026-07', undefined, false),
      middleware({
        request: new Request(`http://localhost/article/${ID}`, {
          headers: { 'user-agent': 'Twitterbot' },
        }),
        env: { ...TEST_ENV, DB: db },
      }),
    ]);
    for (const answer of answers) {
      expect(answer.status).toBe(200);
      const text = await answer.text();
      expect(text).toContain('Phrase opinion');
      expect(text).not.toContain('CRITIQUE');
      expect(text).not.toContain('9 min');
    }
  });

  it('never sends a draft section', async () => {
    await put({ status: 'published', sections: [opinion('draft'), resume('published')] });
    const text = await (await call(publicArticle, 'GET', ID, undefined, false)).text();
    expect(text).toContain('Texte résumé');
    expect(text).not.toContain('opinion');
  });

  it('keeps the held critique whole for the editor — and through a bilan save', async () => {
    await put({ sections: [opinion('published')] });
    const { article, critiqueStatus } = await read(call(adminArticle, 'GET', ID));
    expect(critiqueStatus).toBe('draft');
    expect(article.body).toBe('CORPS-CRITIQUE');

    const { bilan } = await read(call(adminBilan, 'GET', '2026-07'));
    const card = bilan.avis.find((item: { id: string }) => item.id === ID);
    const saved = await call(adminBilan, 'PUT', '2026-07', {
      id: '2026-07', monthLabel: 'Juillet', title: 'T', status: 'published', avis: [ID],
      edits: [{ id: ID, title: card.title, excerpt: card.excerpt, hook: card.hook, body: card.body }],
    });
    expect(saved.status).toBe(200);
    const after = await read(call(adminArticle, 'GET', ID));
    expect(after.article.body).toBe('CORPS-CRITIQUE');
    expect(after.article.excerpt).toBe('EXTRAIT-CRITIQUE');
  });
});

describe('WR-12 the listing and the refusals', () => {
  it('states where each section stands', async () => {
    await put({ sections: [opinion('published'), resume('draft')] });
    await put(
      { excerpt: '', hook: '', body: '', forThoseWho: '', sections: [resume('published')] },
      'contre-champs',
    );
    const { items } = await read(call(articlesRoute, 'GET'));
    const states = Object.fromEntries(
      items.map((item: { id: string; sections: object }) => [item.id, item.sections]),
    );
    expect(states[ID]).toEqual({ critique: 'draft', opinion: 'published', resume: 'draft' });
    expect(states['contre-champs']).toEqual({
      critique: 'empty', opinion: 'empty', resume: 'published',
    });
  });

  it('refuses to publish a section without its text, or a critique without its excerpt', async () => {
    const blank = await put({ sections: [{ ...opinion('published'), body: ' ' }] });
    expect(blank.status).toBe(422);
    expect(await blank.json()).toEqual({ error: 'Champ invalide : body.' });
    expect((await put({ status: 'published', excerpt: '' })).status).toBe(422);
    expect((await put({ sections: [opinion('draft'), opinion('draft')] })).status).toBe(422);
  });
});
