/** The monthly e-mail as it leaves: its two sheets, and the three ways it is sent. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as sendRoute } from '../../functions/api/admin/newsletter/send/[bilanId]';
import { onRequest as testRoute } from '../../functions/api/admin/newsletter/test/[bilanId]';
import { onRequest as dispatchRoute } from '../../functions/api/admin/newsletter/dispatch';
import { buildEdition, renderEmailHtml } from '../../functions/_lib/newsletter-email';
import { createTestDb } from './d1';
import { SEED } from './fixtures';
import { signTestToken, TEST_ENV } from './api-server';
import type { Breve } from '../../shared/content';
import type { D1Database, Handler } from '../../functions/types';

const SITE = 'https://site.test';
const BREVE: Breve = {
  id: '1',
  medium: 'doc',
  title: 'Le <dernier> phare',
  body: 'Une mer & un gardien.\nDeux "lignes".',
  cover: 'cover-phare.webp',
};

const render = (breves: Breve[], { year = 2026, month = 7 } = {}) =>
  renderEmailHtml(
    buildEdition(
      { year, month, mood: 'Un mois.' },
      [{ id: 'a', medium: 'film', title: 'Un été', hook: 'Accroche', cover: '' }],
      breves,
      SITE,
      'L’objet',
    ),
    `${SITE}/desinscription?token=t`,
    `${SITE}/coups-de-coeur?mois=2026-07`,
  );

describe('NL-8 the monthly e-mail', () => {
  it('wears the month it covers', () => {
    const july = render([BREVE]);
    expect(july).toContain('background:#f7eed4');
    expect(july).toContain('border-bottom:3px solid #e5d9bf');
    for (const file of ['paysage-07', 'rabat-07', 'timbre-07']) {
      expect(july).toContain(`${SITE}/courrier/${file}.png`);
    }
    const easter = render([BREVE], { year: 2027, month: 3 });
    expect(easter).toContain('paysage-03.png');
    expect(easter).toContain('timbre-04.png');
  });

  it('stops at its first sheet without a brève', () => {
    const html = render([]);
    expect(html).toContain('paysage-07.png');
    expect(html).not.toMatch(/En bref|Seulement dans ce courrier|rabat-|timbre-/);
    expect(html).toContain('Se désabonner');
  });

  it('prints a brève escaped, its line breaks kept', () => {
    const html = render([BREVE]);
    expect(html).toContain('Seulement dans ce courrier');
    expect(html).toContain('Documentaire');
    expect(html).toContain('Le &lt;dernier&gt; phare');
    expect(html).toContain('Une mer &amp; un gardien.<br />Deux &quot;lignes&quot;.');
    expect(html).toContain(`${SITE}/api/media/cover-phare.webp`);
  });

  it('gives the text the whole width without a cover', () => {
    const count = (html: string) => html.split('colspan="2"').length - 1;
    expect(count(render([{ ...BREVE, cover: '' }])) - count(render([BREVE]))).toBe(1);
    expect(render([{ ...BREVE, cover: '' }])).not.toContain('/api/media/');
  });

  it('uses nothing a mail client drops, and sizes every image', () => {
    const html = render([BREVE]);
    expect(html).not.toMatch(/display:\s*(flex|grid)|position:|box-shadow|gradient|var\(|<svg/);
    const images = html.match(/<img[^>]*>/g) ?? [];
    expect(images).toHaveLength(4);
    for (const image of images) {
      expect(image).toMatch(/width="\d+" height="\d+"/);
      expect(image).toContain('alt=""');
      expect(image).toContain('display:block');
    }
  });
});

describe('NL-8 every way out carries the brèves', () => {
  let db: D1Database & { close(): void };
  let mails: string[];
  const stub = globalThis.fetch;

  beforeEach(() => {
    db = createTestDb();
    db.exec(`${SEED}
      INSERT INTO newsletter_subscribers (email, status, subscribed_at, unsubscribe_token)
        VALUES ('a@exemple.fr', 'subscribed', datetime('now'), 'tok-a');
      INSERT INTO bilan_breves (id, bilan_id, position, medium, title, body) VALUES
        ('2026-07-1', '2026-07', 1, 'livre', 'Seconde brève', 'B'),
        ('2026-07-2', '2026-07', 0, 'serie', 'Première brève', 'A');`);
    // What Resend is handed; the stub behind still answers.
    mails = [];
    globalThis.fetch = async (input, init) => {
      if (String(input).includes('api.resend.com')) mails.push(String(init?.body));
      return stub(input, init);
    };
  });

  afterEach(() => {
    globalThis.fetch = stub;
  });

  async function post(route: Handler, body?: unknown, headers: Record<string, string> = {}) {
    return route({
      request: new Request('http://localhost/x', {
        method: 'POST',
        headers: { authorization: `Bearer ${await signTestToken()}`, ...headers },
        body: body ? JSON.stringify(body) : undefined,
      }),
      env: { ...TEST_ENV, DB: db },
      params: { bilanId: '2026-07' },
    });
  }

  function expectBreves() {
    expect(mails).toHaveLength(1);
    expect(mails[0].indexOf('Première brève')).toBeGreaterThan(0);
    expect(mails[0].indexOf('Seconde brève')).toBeGreaterThan(mails[0].indexOf('Première brève'));
  }

  it('send', async () => {
    expect((await post(sendRoute, { subject: 'O' })).status).toBe(201);
    expectBreves();
  });

  it('test', async () => {
    expect((await post(testRoute, { subject: 'O', email: 'moi@exemple.fr' })).status).toBe(200);
    expectBreves();
  });

  it('dispatch, as they are when it leaves', async () => {
    db.exec(`INSERT INTO newsletter_sends (id, bilan_id, subject, title, status, scheduled_at)
      VALUES ('dep', '2026-07', 'O', 'T', 'scheduled', '2020-01-01 07:00:00');`);
    const answer = await post(dispatchRoute, undefined, { 'x-cron-secret': TEST_ENV.CRON_SECRET! });
    expect(await answer.json()).toEqual({ dispatched: 1, failed: 0 });
    expectBreves();
  });
});
