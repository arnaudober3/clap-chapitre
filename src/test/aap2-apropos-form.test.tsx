/** The "À propos" form, and the networks at the foot of every page. */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { anApropos, SEED } from './fixtures';
import { useTestDb } from './api-server';
import { openAdmin, saved } from './openAdmin';
import type { D1Database } from '../../functions/types';

const page = anApropos();
let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(SEED);
});

const networks = () => screen.queryAllByTestId('network');
const names = async () =>
  (
    await db
      .prepare('SELECT name, url FROM mesuivre_socials ORDER BY position')
      .all<{ name: string; url: string }>()
  ).results;
const save = () => screen.getByRole('button', { name: 'Enregistrer' });

async function openForm() {
  const view = openAdmin('/admin/a-propos');
  await screen.findByTestId('admin-apropos-page');
  return view;
}

describe('AAP-2 the page', () => {
  it('fills the fields from what is stored, and has nothing to save yet', async () => {
    await openForm();
    expect(screen.getByLabelText('Titre')).toHaveValue(`${page.greeting} ${page.name}`);
    expect(screen.getByLabelText('Accroche')).toHaveValue(page.intro);
    expect(screen.getByLabelText('Présentation')).toHaveValue(page.bio.join('\n\n'));
    expect(screen.getByLabelText(/^Citation/)).toHaveValue('Un avis n’est jamais qu’une conversation.');
    expect(screen.getByLabelText('Portrait')).toHaveAttribute('type', 'file');
    expect(save()).toBeDisabled();
  });

  it('saves in one go, and keeps what the form no longer shows', async () => {
    const { user } = await openForm();
    const intro = () => db.prepare('SELECT intro FROM page_mesuivre').first();
    const before = await intro();
    await user.type(screen.getByLabelText('Accroche'), ' Et lis.');
    await user.click(save());
    await saved();
    expect(await db.prepare('SELECT intro, quote FROM page_apropos').first()).toEqual({
      intro: 'J’écris sur ce que je regarde. Et lis.',
      quote: page.quote,
    });
    expect((await db.prepare('SELECT label, value FROM apropos_stats ORDER BY position').all()).results).toEqual(page.stats);
    expect(await intro()).toEqual(before);
    expect(await names()).toHaveLength(4);
  });
});

describe('AAP-2 the networks', () => {
  it('reorders, removes and adds them', async () => {
    const { user } = await openForm();
    await user.click(screen.getByRole('button', { name: 'Descendre Threads' }));
    await user.click(screen.getByRole('button', { name: 'Retirer Babelio' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter un réseau' }));
    const added = within(networks()[3]);
    await user.type(added.getByLabelText('Nom'), 'Mastodon');
    await user.type(added.getByLabelText('Adresse'), 'mastodon.social/@mz');
    await user.click(save());
    await saved();
    const stored = await names();
    expect(stored.map((row) => row.name)).toEqual([
      'Letterboxd',
      'Threads',
      'LinkedIn',
      'Mastodon',
    ]);
    expect(stored[3].url).toBe('https://mastodon.social/@mz');
  });

  it('refuses a half-filled one and says what it lacks; an empty one is dropped', async () => {
    const { user } = await openForm();
    await user.click(screen.getByRole('button', { name: 'Ajouter un réseau' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter un réseau' }));
    await user.type(within(networks()[4]).getByLabelText('Nom'), 'Mastodon');
    await user.click(save());
    expect(within(networks()[4]).getByText('Il manque l’adresse.')).toBeInTheDocument();
    expect(await names()).toHaveLength(4);

    await user.type(within(networks()[4]).getByLabelText('Adresse'), 'mastodon.social/@mz');
    expect(screen.queryByText('Il manque l’adresse.')).toBeNull();
    await user.click(save());
    await saved();
    expect(await names()).toHaveLength(5);
  });
});

describe('AAP-2 on an empty database', () => {
  it('opens a blank form that a first save fills', async () => {
    db = await useTestDb();
    const { user } = await openForm();
    expect(screen.getByLabelText('Titre')).toHaveValue('Bonjour, moi c’est ');
    expect(networks()).toHaveLength(0);
    await user.type(screen.getByLabelText('Titre'), 'Marie');
    await user.type(screen.getByLabelText('Accroche'), 'Une phrase.');
    await user.type(screen.getByLabelText('Présentation'), 'Un texte.');
    await user.type(screen.getByLabelText(/^Citation/), 'Un mot.');
    await user.click(save());
    await waitFor(async () =>
      expect(await db.prepare('SELECT name FROM page_apropos').first()).toEqual({ name: 'Marie' }),
    );
    await saved();
  });
});
