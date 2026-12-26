/** The article's form: what it opens on, what it stores, and what it asks first. */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { useTestDb } from './api-server';
import { anArticle, SEED } from './fixtures';
import { breakWrites, dialog, more, openAdmin, saved } from './openAdmin';
import type { D1Database } from '../../functions/types';

const avis = anArticle();
let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(SEED);
});

const stored = (id = avis.id) =>
  db.prepare('SELECT status, published_at FROM articles WHERE id = ?').bind(id).first();

async function openArticle(id = avis.id) {
  const view = openAdmin(`/admin/articles/${id}`);
  await screen.findByTestId('admin-article-form');
  return view;
}

describe('AA-4 writing a new article', () => {
  it('opens empty, with nothing to save and no menu', async () => {
    openAdmin('/admin/articles/nouveau');
    expect(await screen.findByLabelText('Titre')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Autres actions' })).toBeNull();
    for (const name of ['Film', 'Série', 'Livre']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('says everything that is missing at once, and takes each back when filled', async () => {
    const { user } = openAdmin('/admin/articles/nouveau');
    await user.click(await screen.findByRole('button', { name: 'Publier la critique' }));
    expect(screen.getByText('Il manque le titre.')).toBeInTheDocument();
    expect(screen.getByText('Il manque le médium.')).toBeInTheDocument();
    expect(screen.getByText('Il manque le texte.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Titre'), 'Une nuit blanche');
    await user.click(screen.getByRole('button', { name: 'Film' }));
    expect(screen.queryByText('Il manque le titre.')).toBeNull();
    expect(screen.queryByText('Il manque le médium.')).toBeNull();
    expect(screen.getByText('Il manque le texte.')).toBeInTheDocument();
  });

  it('stores a draft, then goes on as that article', async () => {
    const { user } = openAdmin('/admin/articles/nouveau');
    await user.type(await screen.findByLabelText('Titre'), 'Une nuit blanche');
    await user.click(screen.getByRole('button', { name: 'Série' }));
    // The medium names the length: a series has episodes.
    await user.type(screen.getByLabelText('Épisodes'), '8 épisodes');
    await user.type(screen.getByLabelText('Année'), '2025');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();

    await user.type(screen.getByLabelText('Accroche'), 'Et si ?');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    const { results } = await db
      .prepare("SELECT id, medium, status, published_at, hook, genre_meta FROM articles WHERE title = 'Une nuit blanche'")
      .all();
    expect(results).toEqual([
      {
        id: 'une-nuit-blanche',
        medium: 'serie',
        status: 'draft',
        published_at: null,
        hook: 'Et si ?',
        genre_meta: '8 épisodes · 2025',
      },
    ]);
  });
});

describe('AA-4 editing an article', () => {
  it('fills every field from what is stored', async () => {
    await openArticle();
    expect(screen.getByLabelText('Titre')).toHaveValue(avis.title);
    expect(screen.getByLabelText('Accroche')).toHaveValue(avis.hook);
    expect(screen.getByLabelText('Pour ceux qui…')).toHaveValue(avis.forThoseWho);
    expect(screen.getByRole('textbox', { name: 'Texte' })).toHaveTextContent('Il y a des films');
    expect(screen.getByLabelText('Genre')).toHaveValue('Comédie dramatique');
    expect(screen.getByLabelText('Durée')).toHaveValue('2 h 04');
    expect(screen.getByLabelText('Année')).toHaveValue('2026');
    expect(screen.getByRole('button', { name: 'Film' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Retirer L’année de la pluie' })).toBeInTheDocument();
  });

  it('updates a live article without moving its date, nor its text', async () => {
    const { user } = await openArticle();
    const before = await stored();
    await user.type(screen.getByLabelText('Titre'), ', revu');
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await saved();
    expect(await stored()).toEqual(before);
    expect(
      await db.prepare('SELECT title, body FROM articles WHERE id = ?').bind(avis.id).first(),
    ).toEqual({ title: 'Un dernier été, revu', body: avis.body });
  });

  it('keeps the text and says so when a save does not go through', async () => {
    const { user } = await openArticle();
    await user.type(screen.getByLabelText('Titre'), ' !');
    const repair = breakWrites();
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    expect(
      await screen.findByText('Pas enregistré. Le texte est toujours là, réessayez.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Titre')).toHaveValue('Un dernier été !');
    repair();
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await saved();
  });

  it('takes the critique offline, and "Annuler" puts it back at its own date', async () => {
    const { user } = await openArticle();
    const before = await stored();
    await more(user, 'Dépublier la critique');
    expect(await screen.findByText('La critique n’est plus en ligne.')).toBeInTheDocument();
    expect(await stored()).toEqual({ status: 'draft', published_at: null });

    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(async () => expect(await stored()).toEqual(before));
  });

  it('can still undo it from another page', async () => {
    const { user } = await openArticle();
    const before = await stored();
    await more(user, 'Dépublier la critique');
    await screen.findByText('La critique n’est plus en ligne.');
    await user.click(screen.getByRole('link', { name: 'Articles', current: 'page' }));
    await screen.findAllByTestId('article-row');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(async () => expect(await stored()).toEqual(before));
  });

  it('asks before deleting, and can be told no', async () => {
    const { user } = await openArticle();
    await more(user, 'Supprimer l’article');
    let box = await dialog();
    expect(box.getByText('Supprimer « Un dernier été » ?')).toBeInTheDocument();
    await user.click(box.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await stored()).not.toBeNull();

    await more(user, 'Supprimer l’article');
    box = await dialog();
    await user.click(box.getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByTestId('admin-articles-page')).toBeInTheDocument();
    expect(screen.getByText('Article supprimé.')).toBeInTheDocument();
    expect(await stored()).toBeNull();
  });

  it('sends an unknown address back to the listing', async () => {
    openAdmin('/admin/articles/nope');
    expect(await screen.findByTestId('admin-articles-page')).toBeInTheDocument();
  });
});
