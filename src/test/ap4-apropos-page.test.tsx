import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AProposPage from '../pages/APropos';
import App from '../App';
import { anApropos, SEED } from './fixtures';
import { useTestDb } from './api-server';
import { readSource } from './sourceScan';

const apropos = anApropos();

const pageSource = readSource('src/pages/APropos/index.tsx');
const css = readSource('src/pages/APropos/APropos.module.css');

function renderPage() {
  return render(
    <MemoryRouter>
      <AProposPage />
    </MemoryRouter>,
  );
}

describe('AP-4 À propos page', () => {
  // The counts are the year's, and the seed was written in 2026.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-10T12:00:00Z') });
    useTestDb(SEED);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the title, the bio, the pull quote and the stats', async () => {
    renderPage();
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.textContent).toContain(apropos.greeting);
    expect(heading.textContent).toContain(apropos.name);

    const paragraphs = screen.getAllByTestId('bio-paragraph');
    expect(paragraphs).toHaveLength(apropos.bio.length);

    expect(screen.getByTestId('a-propos-quote').textContent).toBe(apropos.quote);

    const stats = screen.getByTestId('year-stats');
    expect(within(stats).getByText('Cette année')).toBeInTheDocument();
    expect(within(stats).getAllByTestId('year-stat').map((stat) => stat.textContent)).toEqual([
      '1Films & séries',
      '1Livres',
      '2Coups de cœur',
    ]);
  });

  it('never uses dangerouslySetInnerHTML', () => {
    expect(pageSource).not.toContain('dangerouslySetInnerHTML');
  });

  it('keeps the routing test id and renders at /a-propos in the App router', async () => {
    render(
      <MemoryRouter initialEntries={['/a-propos']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('a-propos-page')).toBeInTheDocument();
    expect(await screen.findByTestId('a-propos-portrait')).toBeInTheDocument();
  });

  it('uses tokens only — no raw hex color literal in the page or its CSS module', () => {
    expect(pageSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('AP-4 À propos page empty content', () => {
  it('leaves no trace of empty bio and stats', async () => {
    // A row with no bio and no stats — reachable by hand, so the page has to
    // survive it. No module stubbing needed: it is just a different row.
    await useTestDb(`
      INSERT INTO page_apropos (id,eyebrow,greeting,name,intro,bio,bio_emphasis,quote,stats_title,follow_title,follow_copy,follow_cta,follow_to)
      VALUES (1,'À propos','Bonjour, moi c’est','Marie-Zoé','J’écris.','','','','Cette année','On garde le contact ?','Le bilan du mois.','Me suivre','/me-suivre');
    `);
    expect(() =>
      render(
        <MemoryRouter>
          <AProposPage />
        </MemoryRouter>,
      ),
    ).not.toThrow();

    expect(await screen.findByTestId('a-propos-portrait')).toBeInTheDocument();
    expect(screen.queryByTestId('bio-paragraph')).not.toBeInTheDocument();
    expect(screen.queryByTestId('year-stat')).not.toBeInTheDocument();
    expect(screen.queryByText('Cette année')).not.toBeInTheDocument();
  });

  it('shows the empty-page state, not the load-error panel, when the row was never written', async () => {
    // A fresh database — the row doesn't exist yet, not a fetch failure.
    await useTestDb();
    render(
      <MemoryRouter>
        <AProposPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Rien ici pour l’instant.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('page-error')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
  });
});
