import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ArticlePage from '../pages/Article';
import { anArticle, SEED } from './fixtures';
import { useTestDb } from './api-server';

const root = resolve(__dirname, '../..');
const articleDir = resolve(root, 'src/pages/Article');

const avis = anArticle();
/** The month the seed attaches both avis to. */
const juillet = { id: '2026-07', monthLabel: 'Juillet', year: 2026 };
/** The seed's second avis, the one the month also holds. */
const bilanAvis = anArticle({ id: 'l-annee-de-la-pluie', title: 'L’année de la pluie' });

beforeEach(() => {
  useTestDb(SEED);
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/article/:id" element={<ArticlePage />} />
        <Route path="/films" element={<p>Derniers avis</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ART-6 ArticlePage', () => {
  it('assembles the whole avis at /article/un-dernier-ete', async () => {
    const { container } = renderAt(`/article/${avis.id}`);
    // Queried after the wait: the page swaps its loading shell for the article.
    await screen.findByRole('heading', { level: 1, name: avis.title });
    const page = screen.getByTestId('article-page');

    // Medium and facts over the title, the Accroche and the date under it.
    const headline = within(page).getByTestId('article-headline');
    expect(within(headline).getByRole('link', { name: 'Film' })).toHaveAttribute('href', '/films');
    expect(headline.textContent?.replace(/\u00a0/g, ' ')).toContain(avis.genreMeta);
    expect(within(page).getByTestId('article-hook')).toHaveTextContent(avis.hook!);
    expect(within(page).getByTestId('article-date')).toHaveTextContent(
      '18 juillet 2026 · 4 min de lecture',
    );

    // Body + pull quote.
    expect(screen.getAllByTestId('article-paragraph').length).toBeGreaterThan(1);
    expect(screen.getByTestId('article-pull-quote')).toHaveTextContent(
      avis.pullQuote!,
    );

    // What to read next, verdict, actions, comments. The seed gives this avis
    // one neighbour to point at.
    expect(screen.getAllByTestId('related-card')).toHaveLength(1);
    expect(screen.getByTestId('article-for-those-who')).toHaveTextContent(
      avis.forThoseWho!,
    );
    expect(screen.getByTestId('article-actions')).toBeInTheDocument();

    // One entry and its reply.
    expect(
      screen.getByRole('heading', { name: '2 commentaires' }),
    ).toBeInTheDocument();

    expect(container.querySelector('img')).toBeNull();
  });

  it('shows the missing poster for an unknown id', async () => {
    renderAt('/article/ceci-nexiste-pas');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ce chapitre reste à écrire' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir les derniers articles' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.queryByTestId('article-body')).toBeNull();
  });

  it('links to the month an avis was a coup de cœur of', async () => {
    renderAt(`/article/${bilanAvis.id}`);
    expect(
      await screen.findByRole('link', { name: 'Coup de cœur de juillet 2026' }),
    ).toHaveAttribute('href', `/coups-de-coeur?mois=${juillet.id}`);
  });

  it('opens on what the card showed, and waits for the text alone', async () => {
    render(
      <MemoryRouter
        initialEntries={[{ pathname: `/article/${avis.id}`, state: { article: avis } }]}
      >
        <Routes>
          <Route path="/article/:id" element={<ArticlePage />} />
        </Routes>
      </MemoryRouter>,
    );
    // Before any answer.
    expect(screen.getByRole('heading', { level: 1, name: avis.title })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Chargement' })).toBeInTheDocument();
    expect(await screen.findByTestId('article-body')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Chargement' })).toBeNull();
  });

  it('ignores an avis carried along for another address', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/article/autre', state: { article: avis } }]}>
        <Routes>
          <Route path="/article/:id" element={<ArticlePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('counts a ♡ at once, and takes it back when it did not register', async () => {
    renderAt(`/article/${avis.id}`);
    const heart = await screen.findByRole('button', { name: /^J’aime/ });
    const before = heart.textContent;
    expect(heart).toHaveAttribute('aria-pressed', 'false');

    const real = globalThis.fetch;
    const failing = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input, init) =>
        init?.method === 'POST' ? Promise.reject(new TypeError('offline')) : real(input, init),
      );
    fireEvent.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Votre j’aime n’est pas passé. Réessayez.',
    );
    expect(heart).toHaveAttribute('aria-pressed', 'false');
    expect(heart.textContent).toBe(before);

    failing.mockRestore();
    fireEvent.click(heart);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await waitFor(() => expect(heart).toHaveAttribute('aria-pressed', 'true'));
  });

  it('re-renders in place when a related card is clicked', async () => {
    renderAt(`/article/${avis.id}`);
    await screen.findAllByTestId('related-card');
    fireEvent.click(screen.getAllByTestId('related-card')[0]);

    expect(
      await screen.findByRole('heading', { level: 1, name: bilanAvis.title }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('article-page')).toBeInTheDocument();
  });
});

describe('ART-6 tokens', () => {
  it('has no raw hex colour and no image cover anywhere under src/pages/Article', () => {
    const files = readdirSync(articleDir);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(resolve(articleDir, file), 'utf8');
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source, file).not.toMatch(/<img|url\(/);
    }
  });
});
