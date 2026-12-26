/**
 * `functions/_middleware.ts`, called directly with a stubbed `next()` sentinel
 * standing in for Pages' own dispatch chain (the real chain is only exercised
 * by `npm run preview:cf`, per the module's own doc comment).
 */
import { describe, expect, it } from 'vitest';
import { createTestDb } from './d1';
import { SEED } from './fixtures';
import { TEST_ENV } from './api-server';
import { onRequest as middleware } from '../../functions/_middleware';
import type { Env, FunctionContext } from '../../functions/types';

function env(sql = SEED): Env {
  const db = createTestDb();
  if (sql) db.exec(sql);
  return { ...TEST_ENV, DB: db };
}

const SENTINEL = new Response('spa-fallback');

function context(path: string, userAgent: string, envValue: Env = env()): FunctionContext {
  return {
    request: new Request(`http://localhost${path}`, {
      headers: userAgent ? { 'user-agent': userAgent } : {},
    }),
    env: envValue,
    next: async () => SENTINEL,
  };
}

describe('SEO-2 bot-prerendering middleware', () => {
  it('falls through to the SPA for a normal browser or for Googlebot', async () => {
    const browser = await middleware(context('/article/un-dernier-ete', 'Mozilla/5.0'));
    const googlebot = await middleware(
      context('/article/un-dernier-ete', 'Mozilla/5.0 (compatible; Googlebot/2.1)'),
    );
    expect(browser).toBe(SENTINEL);
    expect(googlebot).toBe(SENTINEL);
  });

  it('serves a real-tag HTML shell to a known social crawler on an avis', async () => {
    const response = await middleware(context('/article/un-dernier-ete', 'facebookexternalhit/1.1'));
    expect(response).not.toBe(SENTINEL);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');

    const body = await response.text();
    expect(body).toContain('<title>Un dernier été · Clap et chapitre</title>');
    expect(body).toContain('Et si le dernier été n’était jamais vraiment le dernier ?');
    // The seed's cover is '' — omitted, not a placeholder.
    expect(body).not.toContain('og:image');
  });

  it('serves the bilan for "latest" and for its own id alike', async () => {
    const latest = await middleware(context('/coups-de-coeur', 'Twitterbot'));
    const byId = await middleware(context('/coups-de-coeur?mois=2026-07', 'LinkedInBot'));

    expect(await latest.text()).toContain('Les longues soirées');
    expect(await byId.text()).toContain('Les longues soirées');
  });

  it('falls through for an unknown id', async () => {
    const response = await middleware(context('/article/inconnu', 'Slackbot'));
    expect(response).toBe(SENTINEL);
  });

  it('falls through outside the two covered routes, even for a known bot', async () => {
    const home = await middleware(context('/', 'facebookexternalhit/1.1'));
    const api = await middleware(context('/api/feed', 'facebookexternalhit/1.1'));
    expect(home).toBe(SENTINEL);
    expect(api).toBe(SENTINEL);
  });

  it('falls through rather than breaking the crawler when the DB binding is missing', async () => {
    const response = await middleware(
      context('/article/un-dernier-ete', 'facebookexternalhit/1.1', TEST_ENV),
    );
    expect(response).toBe(SENTINEL);
  });
});

describe('SEO-2 canonical host redirect', () => {
  function at(origin: string, path: string, method = 'GET'): FunctionContext {
    return {
      request: new Request(`${origin}${path}`, { method }),
      env: env(),
      next: async () => SENTINEL,
    };
  }

  it('sends the production pages.dev host and www to the custom domain, path and query kept', async () => {
    for (const origin of ['https://clap-chapitre.pages.dev', 'https://www.clapchapitre.com']) {
      const res = await middleware(at(origin, '/coups-de-coeur?mois=2026-07'));
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(
        'https://clapchapitre.com/coups-de-coeur?mois=2026-07',
      );
    }
  });

  it('leaves preview deployments, the domain itself and non-GET requests alone', async () => {
    expect(await middleware(at('https://abc123.clap-chapitre.pages.dev', '/films'))).toBe(SENTINEL);
    expect(await middleware(at('https://clapchapitre.com', '/films'))).toBe(SENTINEL);
    expect(
      await middleware(at('https://clap-chapitre.pages.dev', '/api/comments', 'POST')),
    ).toBe(SENTINEL);
  });
});

describe('SEO-2 addresses from when the section was "Bilan culturel"', () => {
  const at = (url: string) =>
    middleware({ request: new Request(url), env: env(), next: async () => SENTINEL });

  it('redirects them for good, query and archives included', async () => {
    for (const [from, to] of [
      ['https://clapchapitre.com/bilan-culturel?mois=2026-07', 'https://clapchapitre.com/coups-de-coeur?mois=2026-07'],
      ['https://abc.clap-chapitre.pages.dev/bilan-culturel/archives', 'https://abc.clap-chapitre.pages.dev/coups-de-coeur'],
      // One hop, not two.
      ['https://www.clapchapitre.com/bilan-culturel', 'https://clapchapitre.com/coups-de-coeur'],
      // The pages that are gone, each to the one that took over.
      ['https://clapchapitre.com/archives', 'https://clapchapitre.com/films'],
      ['https://clapchapitre.com/archives/livres', 'https://clapchapitre.com/livres'],
      ['https://www.clapchapitre.com/archives/series/', 'https://clapchapitre.com/series'],
      ['https://clapchapitre.com/coups-de-coeur/archives', 'https://clapchapitre.com/coups-de-coeur'],
      ['https://clapchapitre.com/me-suivre', 'https://clapchapitre.com/a-propos'],
    ]) {
      const res = await at(from);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(to);
    }
    expect(await at('https://clapchapitre.com/bilan-culturels')).toBe(SENTINEL);
    // Never existed: the site answers with its own 404.
    expect(await at('https://clapchapitre.com/archives/disques')).toBe(SENTINEL);
    expect(await at('https://clapchapitre.com/admin/me-suivre')).toBe(SENTINEL);
  });
});
