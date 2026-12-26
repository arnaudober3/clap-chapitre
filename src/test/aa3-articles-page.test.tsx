/** The articles' listing: what a row says, and what the toolbar asks the server. */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { openAdmin } from './openAdmin';

const FILLER = Array.from({ length: 11 }, (_, index) => {
  const day = String(index + 1).padStart(2, '0');
  return `('avis-${index}','Numéro ${index}','film','Résumé.','','Marie-Zoé','published','2026-06-${day}',${index},${index})`;
}).join(',\n');

const CATALOGUE = `${SEED}
INSERT INTO articles (id,title,medium,excerpt,cover,author,status,published_at,likes,views)
VALUES ${FILLER};
INSERT INTO article_sections (article_id, kind, excerpt, body, status, published_at) VALUES
  ('un-dernier-ete', 'opinion', 'A', 'Texte.', 'published', '2026-07-20'),
  ('l-annee-de-la-pluie', 'resume', 'A', 'Texte.', 'draft', NULL);
`;
const TOTAL = 14;

const rows = () => screen.findAllByTestId('article-row');
const row = (title: string) =>
  screen.getAllByTestId('article-row').find((node) => within(node).queryByText(title))!;

describe('AA-3 the articles listing', () => {
  beforeEach(async () => {
    await useTestDb(CATALOGUE);
  });

  it('opens on eight rows, drafts first, and shows the rest on demand', async () => {
    const { user } = openAdmin('/admin/articles');
    expect(await rows()).toHaveLength(8);
    expect((await rows())[0]).toHaveAttribute('href', '/admin/articles/contre-champs');
    expect(screen.getByText(`8 sur ${TOTAL}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nouvel article' })).toHaveAttribute(
      'href',
      '/admin/articles/nouveau',
    );

    await user.click(screen.getByRole('button', { name: 'Afficher plus' }));
    await waitFor(async () => expect(await rows()).toHaveLength(TOTAL));
    expect(screen.queryByRole('button', { name: 'Afficher plus' })).toBeNull();
  });

  it('says where each section stands, and gives figures to what is online only', async () => {
    openAdmin('/admin/articles');
    await rows();
    expect(row('Un dernier été')).toHaveTextContent('Film · 18 juillet 2026');
    expect(within(row('Un dernier été')).getAllByRole('img', { name: 'En ligne' })).toHaveLength(2);
    expect(within(row('L’année de la pluie')).getByText('Brouillon')).toBeInTheDocument();
    expect(row('Contre-champs')).not.toHaveTextContent('vues');
    expect(row('Un dernier été')).toHaveTextContent(/2\s180\svues/);
    expect(row('Numéro 10')).toHaveTextContent(/10\svues/);
  });

  it('writes one view in the singular', async () => {
    await useTestDb(`${SEED} UPDATE articles SET views = 1 WHERE id = 'un-dernier-ete';`);
    openAdmin('/admin/articles');
    await rows();
    expect(row('Un dernier été')).toHaveTextContent(/1\svue(?!s)/);
  });

  it('filters on the state, and counts the drafts whatever the filter', async () => {
    const { user } = openAdmin('/admin/articles');
    await rows();
    // Two articles have something unfinished: a whole one, and a résumé.
    await user.click(await screen.findByRole('button', { name: 'Brouillons 2' }));
    await waitFor(async () => expect(await rows()).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'En ligne' }));
    await waitFor(async () => expect(await rows()).toHaveLength(8));
    expect(screen.queryByText('Contre-champs')).toBeNull();
    expect(screen.getByRole('button', { name: 'Brouillons 2' })).toBeInTheDocument();
  });

  it('filters on the medium and sorts from their menus', async () => {
    const { user } = openAdmin('/admin/articles');
    await rows();
    await user.click(screen.getByRole('button', { name: 'Médium : Médium' }));
    await user.click(screen.getByRole('button', { name: 'Livres' }));
    await waitFor(async () => expect(await rows()).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Médium : Livres' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tri : Plus récents' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Plus vus' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tri : Plus récents' }));
    await user.click(screen.getByRole('button', { name: 'Plus vus' }));
    expect(screen.getByRole('button', { name: 'Tri : Plus vus' })).toBeInTheDocument();
  });

  it('searches titles, accents aside, and offers a way out of an empty result', async () => {
    const { user } = openAdmin('/admin/articles');
    await rows();
    const search = screen.getByRole('searchbox', { name: 'Chercher un titre' });
    await user.type(search, 'ete');
    await waitFor(async () => expect(await rows()).toHaveLength(1));

    await user.type(search, 'zzz');
    expect(await screen.findByText('Aucun article ne correspond.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(await rows()).toHaveLength(8);
    expect(search).toHaveValue('');
  });
});

describe('AA-3 the listing without content', () => {
  it('says so on an empty site', async () => {
    await useTestDb();
    openAdmin('/admin/articles');
    expect(await screen.findByText('Aucun article pour l’instant.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).toBeNull();
  });

  it('offers to try again when it cannot load', async () => {
    const { user } = openAdmin('/admin/articles'); // no database at all
    expect(await screen.findByText('Les articles n’ont pas pu se charger.')).toBeInTheDocument();
    await useTestDb(SEED);
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await rows()).toHaveLength(3);
  });
});
