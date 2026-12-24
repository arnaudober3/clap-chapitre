/** The article page's Critique / Opinion / Résumé tabs. */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ArticlePage from '../pages/Article';
import { useTestDb } from './api-server';
import { SEED } from './fixtures';

const section = (kind: string, status: string, date: string | null) => `
  INSERT INTO article_sections (article_id, kind, excerpt, body, status, published_at)
  VALUES ('un-dernier-ete', '${kind}', 'Phrase ${kind}', 'Texte ${kind}', '${status}', ${date ? `'${date}'` : 'NULL'});`;

function renderPage(query = '') {
  return render(
    <MemoryRouter initialEntries={[`/article/un-dernier-ete${query}`]}>
      <Routes>
        <Route path="/article/:id" element={<ArticlePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ART-10 section tabs', () => {
  it('shows no tabs when the critique is alone, a draft opinion included', async () => {
    await useTestDb(SEED + section('opinion', 'draft', null));
    renderPage();
    expect(await screen.findByTestId('article-body')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });

  it('opens on the critique, and a tab brings its text, date and reading time', async () => {
    await useTestDb(
      SEED + section('opinion', 'published', '2026-07-20') + section('resume', 'published', '2026-07-22'),
    );
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('tablist', { name: 'Sections de l’article' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Critique', 'Opinion', 'Résumé',
    ]);
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Critique');
    expect(screen.getByTestId('article-for-those-who')).toBeInTheDocument();
    expect(screen.getByText(/^Et si le dernier été/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Résumé' }));
    expect(screen.getByRole('tabpanel', { name: 'Résumé' })).toHaveTextContent('Texte resume');
    // Its own Accroche, in place of the critique's.
    expect(screen.getByText('Phrase resume')).toBeInTheDocument();
    expect(screen.queryByText(/^Et si le dernier été/)).toBeNull();
    expect(screen.queryByTestId('article-body')).toBeNull();
    expect(screen.queryByTestId('article-for-those-who')).toBeNull();
    expect(screen.getByText('Publié le 22 juillet 2026 · 1 min de lecture')).toBeInTheDocument();
    // Below the tabs, nothing moves.
    expect(screen.getByTestId('article-social')).toBeInTheDocument();
  });

  it('opens on the tab an e-mail links to, and ignores one that is not online', async () => {
    await useTestDb(SEED + section('opinion', 'published', '2026-07-20') + section('resume', 'draft', null));
    const { unmount } = renderPage('?section=opinion');
    expect(await screen.findByRole('tab', { selected: true })).toHaveTextContent('Opinion');
    unmount();
    renderPage('?section=resume');
    expect(await screen.findByRole('tab', { selected: true })).toHaveTextContent('Critique');
  });

  it('moves with the arrow keys, wrapping around', async () => {
    await useTestDb(SEED + section('opinion', 'published', '2026-07-20'));
    const user = userEvent.setup();
    renderPage();
    (await screen.findByRole('tab', { name: 'Critique' })).focus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Opinion' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Opinion' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens on the opinion when the critique is held back', async () => {
    await useTestDb(
      `${SEED}${section('opinion', 'published', '2026-07-20')}
       UPDATE articles SET critique_held = 1, published_at = '2026-07-20' WHERE id = 'un-dernier-ete';`,
    );
    renderPage();
    expect(await screen.findByText('Texte opinion')).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(1);
  });
});
