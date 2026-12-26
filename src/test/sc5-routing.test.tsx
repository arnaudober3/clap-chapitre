import { beforeEach, describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { anArticle, SEED } from './fixtures';

const avis = anArticle();
import { useTestDb } from './api-server';

// The pages these routes render read the API, so the suite needs content.
beforeEach(() => {
  useTestDb(SEED);
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('SC-5 routing', () => {
  // The seed publishes one film and one livre; the other two media hold nothing,
  // which is a state the route has to render just as well.
  const cases: Array<[string, string, string | null]> = [
    ['/films', 'Films', 'Un dernier été'],
    ['/livres', 'Livres', 'L’année de la pluie'],
    ['/series', 'Séries', null],
    ['/docs', 'Documentaires', null],
  ];

  it.each(cases)('renders the list for %s inside the Layout', async (path, heading, avisTitle) => {
    renderAt(path);
    expect(screen.getAllByText('et').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    if (avisTitle) {
      expect(await screen.findByRole('heading', { name: avisTitle })).toBeInTheDocument();
    } else {
      expect(await screen.findByTestId('page-empty')).toBeInTheDocument();
    }
  });

  it('renders the home page at /, with nothing selected in the menu', async () => {
    renderAt('/');
    expect(await screen.findByTestId('home-hero')).toBeInTheDocument();
    const menu = screen.getByRole('navigation', { name: 'Menu' });
    expect(menu.querySelector('[aria-current]')).toBeNull();
  });

  // Addresses the site used to have, still in links and in search results.
  it.each([
    ['/archives', 'medium-list-page'],
    ['/archives/livres', 'medium-list-page'],
    ['/coups-de-coeur/archives', 'bilan-culturel-page'],
    ['/me-suivre', 'a-propos-page'],
  ])('leads %s to the page that took over', (path, testId) => {
    renderAt(path);
    const page = screen.getByTestId(testId);
    expect(page).toBeInTheDocument();
    if (path === '/archives/livres') expect(page).toHaveAttribute('data-medium', 'livre');
  });

  it('answers 404 to an archive that never existed', () => {
    renderAt('/archives/disques');
    expect(screen.getByTestId('not-found-page')).toBeInTheDocument();
  });

  it('renders the article page inside the Layout for /article/:id', async () => {
    // DEV-19-03 replaced the placeholder: a known id renders the real avis,
    // an unknown one the Salon not-found state (no article heading).
    renderAt(`/article/${avis.id}`);
    expect(screen.getAllByText('et').length).toBeGreaterThan(0);
    // Queried after the wait, not before: the page swaps its loading shell for
    // the article itself, so the container found first is no longer on screen.
    const heading = await screen.findByRole('heading', { level: 1, name: avis.title });
    expect(within(screen.getByTestId('article-page')).getByRole('heading', { level: 1 })).toBe(
      heading,
    );
  });

  it('renders the not-found state for an unknown /article/:id', async () => {
    renderAt('/article/42');
    const page = screen.getByTestId('article-page');
    expect(await within(page).findByText('Ce chapitre reste à écrire')).toBeInTheDocument();
  });

  it('renders the Coups de cœur page inside the Layout for /coups-de-coeur', async () => {
    renderAt('/coups-de-coeur');
    expect(screen.getAllByText('et').length).toBeGreaterThan(0);
    const page = screen.getByTestId('bilan-culturel-page');
    expect(await within(page).findByText('Coups de cœur')).toBeInTheDocument();
  });

  it('renders the À propos page inside the Layout for /a-propos', async () => {
    renderAt('/a-propos');
    expect(screen.getAllByText('et').length).toBeGreaterThan(0);
    // Queried after the wait: the page replaces its loading shell wholesale.
    await screen.findByTestId('a-propos-portrait');
    const page = screen.getByTestId('a-propos-page');
    expect(
      within(page).getByRole('heading', { level: 1, name: /Marie-Zoé/ }),
    ).toBeInTheDocument();
  });

  it('renders NotFound for an unknown route', async () => {
    renderAt('/n-existe-pas');
    const page = screen.getByTestId('not-found-page');
    expect(
      within(page).getByRole('heading', { name: /Ce chapitre reste à écrire/ }),
    ).toBeInTheDocument();
    expect(
      within(page).getByRole('link', { name: 'Voir les derniers articles' }),
    ).toBeInTheDocument();
  });
});
