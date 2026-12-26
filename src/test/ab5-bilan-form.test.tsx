/** The month's form: its mood, its choices in order, and what leaves with it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { dialog, more, openAdmin, saved } from './openAdmin';
import type { D1Database } from '../../functions/types';

const BOOKED = `INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,scheduled_at)
  VALUES ('dep','2026-07','Mon objet','Les longues soirées','scheduled','2026-09-14 07:00:00');`;

let db: D1Database;

beforeEach(async () => {
  // A new month covers the one that has just ended: in September, August.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-10T12:00:00Z') });
  db = await useTestDb(SEED);
});
afterEach(() => {
  vi.useRealTimers();
});

const month = (id = '2026-07') =>
  db.prepare('SELECT title, mood, status, published_at FROM bilans WHERE id = ?').bind(id).first();
const order = async (id = '2026-07') =>
  (
    await db
      .prepare('SELECT article_id FROM bilan_avis WHERE bilan_id = ? ORDER BY position')
      .bind(id)
      .all<{ article_id: string }>()
  ).results.map((row) => row.article_id);
const booking = () =>
  db.prepare("SELECT subject, scheduled_at FROM newsletter_sends WHERE status = 'scheduled'").first();
const picks = () => screen.queryAllByTestId('bilan-pick').map((row) => within(row).getByRole('link').textContent);

async function pick(user: ReturnType<typeof openAdmin>['user'], title: string) {
  await user.click(screen.getByRole('button', { name: 'Ajouter un article' }));
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${title}`) }));
}

describe('AB-5 starting a month', () => {
  it('is headed by last month, and cannot go online empty', async () => {
    const { user } = openAdmin('/admin/coups-de-coeur/nouveau');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Août 2026');
    expect(screen.getByText('Aucun choix pour l’instant.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publier le mois' }));
    expect(screen.getByText('Il faut au moins un choix.')).toBeInTheDocument();
    expect(await month('2026-08')).toBeNull();
  });

  it('stores a draft, then publishes that same month', async () => {
    const { user } = openAdmin('/admin/coups-de-coeur/nouveau');
    await user.type(await screen.findByLabelText('Humeur du mois'), 'Lumineux.');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    expect(await month('2026-08')).toMatchObject({ status: 'draft', mood: 'Lumineux.' });

    await pick(user, 'L’année de la pluie');
    await user.click(screen.getByRole('button', { name: 'Publier le mois' }));
    expect(await screen.findByText('Août est en ligne.')).toBeInTheDocument();
    expect(await month('2026-08')).toMatchObject({ status: 'published', title: 'Août 2026' });
    expect(await order('2026-08')).toEqual(['l-annee-de-la-pluie']);
    expect(screen.getByRole('link', { name: 'Préparer le courrier' })).toHaveAttribute(
      'href',
      '/admin/courrier-du-mois?mois=2026-08',
    );
  });

  it('goes back to the listing when last month is already on file', async () => {
    vi.setSystemTime(new Date('2026-08-10T12:00:00Z'));
    openAdmin('/admin/coups-de-coeur/nouveau');
    expect(await screen.findByTestId('admin-bilans-page')).toBeInTheDocument();
  });
});

describe('AB-5 editing a month', () => {
  it('moves, removes and adds a choice, and stores them in that order', async () => {
    const { user } = openAdmin('/admin/coups-de-coeur/2026-07');
    await screen.findByTestId('admin-bilan-form');
    expect(picks()).toEqual(['Un dernier été', 'L’année de la pluie']);
    expect(screen.getByRole('button', { name: 'Monter Un dernier été, 1 sur 2' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Descendre L’année de la pluie, 2 sur 2' }),
    ).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Descendre Un dernier été, 1 sur 2' }));
    expect(picks()).toEqual(['L’année de la pluie', 'Un dernier été']);
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await saved();
    expect(await order()).toEqual(['l-annee-de-la-pluie', 'un-dernier-ete']);

    await user.click(screen.getByRole('button', { name: 'Retirer Un dernier été' }));
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await waitFor(async () => expect(await order()).toEqual(['l-annee-de-la-pluie']));
  });

  it('keeps the title it was stored with: the e-mail’s subject starts from it', async () => {
    const { user } = openAdmin('/admin/coups-de-coeur/2026-07');
    await user.type(await screen.findByLabelText('Humeur du mois'), ' Encore.');
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await saved();
    expect(await month()).toEqual({
      title: 'Les longues soirées',
      mood: 'Un mois de lumière rasante. Encore.',
      status: 'published',
      published_at: '2026-08-02',
    });
  });

  it('cancels the booked e-mail with the month, and "Annuler" brings both back', async () => {
    await db.exec(BOOKED);
    const before = await month();
    const { user } = openAdmin('/admin/coups-de-coeur/2026-07');
    await screen.findByTestId('admin-bilan-form');
    await more(user, 'Dépublier le mois');
    expect(
      await screen.findByText('Juillet n’est plus en ligne, son départ est annulé.'),
    ).toBeInTheDocument();
    expect(await month()).toMatchObject({ status: 'draft', published_at: null });
    expect(await booking()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(async () => expect(await month()).toEqual(before));
    await waitFor(async () =>
      expect(await booking()).toEqual({
        subject: 'Mon objet',
        scheduled_at: '2026-09-14 07:00:00',
      }),
    );
  });

  it('offers no e-mail to prepare once it has gone out', async () => {
    await db.exec(`INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,sent_at)
      VALUES ('x','2026-07','S','T','sent','2026-08-03 08:00:00');`);
    openAdmin('/admin/coups-de-coeur/2026-07');
    await screen.findByTestId('admin-bilan-form');
    expect(screen.queryByRole('link', { name: 'Préparer le courrier' })).toBeNull();
  });

  it('asks before deleting, and leaves the articles alone', async () => {
    const { user } = openAdmin('/admin/coups-de-coeur/2026-07');
    await screen.findByTestId('admin-bilan-form');
    await more(user, 'Supprimer le mois');
    await user.click((await dialog()).getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByTestId('admin-bilans-page')).toBeInTheDocument();
    expect(await month()).toBeNull();
    const left = await db.prepare('SELECT count(*) AS n FROM articles').first<{ n: number }>();
    expect(left?.n).toBe(3);
  });
});
