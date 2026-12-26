import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomePage from '../pages/Home';
import { anArticle, SEED } from './fixtures';
import { useTestDb } from './api-server';

/**
 * The page reads `/api/feed`, which the stub serves from a real SQLite database
 * carrying the project's migrations — so these assertions go through the hook,
 * the handler and the SQL, not around them.
 */
function renderPage() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe('HM-6 HomePage', () => {
  beforeEach(() => {
    useTestDb(SEED);
  });

  it('shows the newest avis large and the others as cards, all media mixed', async () => {
    renderPage();
    const hero = within(await screen.findByTestId('home-hero'));
    expect(hero.getByRole('heading', { level: 1, name: 'Un dernier été' })).toBeInTheDocument();
    expect(hero.getByText(/18 juillet 2026/)).toHaveTextContent('Film · 18 juillet 2026');
    expect(hero.getByText(anArticle().hook!)).toBeInTheDocument();
    expect(hero.getByRole('link', { name: 'Lire l’article' })).toHaveAttribute(
      'href',
      '/article/un-dernier-ete',
    );

    const cards = screen.getAllByTestId('review-card');
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent('Livre');
    expect(cards[0]).toHaveTextContent('L’année de la pluie');
    // A draft is not published, so it never reaches the feed.
    expect(screen.queryByText('Contre-champs')).toBeNull();
  });

  it('has no "Articles récents" when there is only one article', async () => {
    await useTestDb(`${SEED} UPDATE articles SET status='draft', published_at=NULL WHERE medium='livre';`);
    renderPage();
    await screen.findByTestId('home-hero');
    expect(screen.queryByRole('heading', { name: 'Articles récents' })).toBeNull();
  });

  it('says the site is empty, without a link to itself', async () => {
    useTestDb();
    renderPage();
    expect(await screen.findByText('Rien ici pour l’instant.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('waits in the shape of the page, without calling it empty', () => {
    renderPage();
    expect(screen.getByRole('status', { name: 'Chargement' })).toBeInTheDocument();
    expect(screen.queryByTestId('page-empty')).toBeNull();
  });

  it('offers to try again when the feed fails', async () => {
    const failing = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    renderPage();
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    failing.mockRestore();
    retry.click();
    expect(await screen.findByTestId('home-hero')).toBeInTheDocument();
  });
});
