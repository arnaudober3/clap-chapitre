import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import MediumListPage from '../pages/MediumList';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';

/** Ten more films: with the seed's own, a full page of eight and three more. */
const MANY = Array.from(
  { length: 10 },
  (_, i) =>
    `INSERT INTO articles (id,title,medium,excerpt,cover,author,status,published_at,likes,views)
     VALUES ('film-${i}','Film ${i}','film','Un excerpt.','','Marie-Zoé','published','2026-06-${10 + i}',0,0);`,
).join('\n');

function renderPage(medium: 'film' | 'doc' = 'film') {
  return render(
    <MemoryRouter>
      <MediumListPage medium={medium} />
    </MemoryRouter>,
  );
}

describe('AV-1 the page of a medium', () => {
  beforeEach(() => {
    useTestDb(SEED + MANY);
  });

  it('lists its avis newest first, with their facts, and no other medium', async () => {
    renderPage();
    await screen.findByTestId('avis-grid');
    const cards = screen.getAllByTestId('review-card');
    expect(cards).toHaveLength(8);
    expect(cards[0]).toHaveTextContent('Un dernier été');
    expect(cards[0].textContent?.replace(/\u00a0/g, ' ')).toContain(
      'Comédie dramatique · 2 h 04 · 2026',
    );
    expect(screen.queryByText('L’année de la pluie')).toBeNull();
  });

  it('adds the next page under the first, then has nothing more to offer', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Afficher plus' }));
    expect(await screen.findByText('Film 0')).toBeInTheDocument();
    const ids = screen.getAllByTestId('review-card').map((card) => card.getAttribute('href'));
    expect(ids).toHaveLength(11);
    expect(new Set(ids).size).toBe(11);
    expect(screen.queryByRole('button', { name: 'Afficher plus' })).toBeNull();
  });

  it('keeps what is there when the next page fails, and tries again', async () => {
    const user = userEvent.setup();
    renderPage();
    const more = await screen.findByRole('button', { name: 'Afficher plus' });
    const failing = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    await user.click(more);
    expect(await screen.findByRole('alert')).toHaveTextContent('La suite n’a pas pu se charger.');
    expect(screen.getAllByTestId('review-card')).toHaveLength(8);

    failing.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Film 0')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('names an empty medium in full and leads elsewhere', async () => {
    renderPage('doc');
    expect(screen.getByRole('heading', { level: 1, name: 'Documentaires' })).toBeInTheDocument();
    expect(await screen.findByText('Rien ici pour l’instant.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir les derniers articles' })).toHaveAttribute(
      'href',
      '/',
    );
  });
});
