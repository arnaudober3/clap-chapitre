/** The brèves, written inside the preview of "Courrier du mois". */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestBucket, useTestDb } from './api-server';
import { breakWrites, dialog, openAdmin } from './openAdmin';
import type { TestBucket } from './r2';
import type { D1Database } from '../../functions/types';

// jsdom has no canvas: the file goes up as it is.
vi.mock('../image', () => ({ toCoverWebp: async (file: File) => file }));

const PNG = new Uint8Array([1, 2, 3]);
const pngFile = () => new File([PNG], 'a.png', { type: 'image/png' });

const THREE = `
INSERT INTO bilan_breves (id,bilan_id,medium,title,body,cover,position) VALUES
  ('b1','2026-07','film','Alpha','Texte alpha','',1),
  ('b2','2026-07','livre','Bravo','Texte bravo','',2),
  ('b3','2026-07','serie','Charlie','Texte charlie','',3);
`;

let db: D1Database;
let bucket: TestBucket;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-08-03T10:00:00Z') });
  bucket = useTestBucket();
});
afterEach(() => {
  vi.useRealTimers();
});

const stored = async () =>
  (
    await db
      .prepare(
        "SELECT medium, title, body, cover FROM bilan_breves WHERE bilan_id = '2026-07' ORDER BY position",
      )
      .all<{ medium: string; title: string; body: string; cover: string }>()
  ).results;
const titles = async () => (await stored()).map((row) => row.title);

async function open(sql = '') {
  db = await useTestDb(SEED + sql);
  const { user } = openAdmin('/admin/courrier-du-mois');
  await screen.findByRole('button', { name: 'Ajouter une brève' });
  return user;
}
type User = Awaited<ReturnType<typeof open>>;

async function menu(user: User, title: string, entry: string) {
  await user.click(screen.getByRole('button', { name: `Déplacer ou retirer ${title}` }));
  await user.click(screen.getByRole('button', { name: entry }));
}

describe('AN-6 writing a brève', () => {
  it('starts from an empty box, and adds the first one', async () => {
    const user = await open();
    expect(within(screen.getByTestId('breves-none')).getByText(/^Seulement dans ce courrier\./))
      .toBeInTheDocument();
    expect(screen.queryByTestId('breves')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ajouter une brève' }));
    expect(screen.queryByTestId('breves-none')).toBeNull();
    expect(screen.getByLabelText('Titre')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Médium : Film' }));
    await user.click(screen.getByRole('button', { name: 'Livre' }));
    await user.type(screen.getByLabelText('Titre'), 'Une brève');
    await user.type(screen.getByLabelText(/^Texte/), 'Deux lignes.');
    await user.upload(screen.getByLabelText('Image de la brève'), pngFile());
    await screen.findByRole('button', { name: 'Remplacer' });
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    const row = await screen.findByTestId('breve');
    expect(row).toHaveTextContent('Une brève');
    expect(await stored()).toEqual([
      {
        medium: 'livre',
        title: 'Une brève',
        body: 'Deux lignes.',
        cover: expect.stringMatching(/^cover-[0-9a-f]{64}\.png$/),
      },
    ]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Modifier Une brève' })).toHaveFocus(),
    );
  });

  it('edits one in its place, and forgets what was typed on Annuler', async () => {
    const user = await open(THREE);
    await user.click(screen.getByRole('button', { name: 'Modifier Bravo' }));
    await user.type(screen.getByLabelText('Titre'), ' bis');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByRole('button', { name: 'Modifier Bravo bis' });
    expect(await titles()).toEqual(['Alpha', 'Bravo bis', 'Charlie']);

    await user.click(screen.getByRole('button', { name: 'Modifier Alpha' }));
    await user.type(screen.getByLabelText('Titre'), ' perdu');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: 'Modifier Alpha' })).toHaveFocus();
    expect(await titles()).toEqual(['Alpha', 'Bravo bis', 'Charlie']);
  });

  it('names what is missing, on the first field at fault', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Ajouter une brève' }));
    await user.type(screen.getByLabelText('Titre'), '   ');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const title = screen.getByLabelText('Titre');
    const body = screen.getByLabelText(/^Texte/);
    expect(title).toHaveFocus();
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title).toHaveAccessibleDescription('Il manque le titre.');
    expect(body).toHaveAccessibleDescription('Il manque le texte.');

    await user.type(title, 'Un titre');
    expect(title).not.toHaveAttribute('aria-invalid');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(body).toHaveFocus();
    expect(await stored()).toEqual([]);
  });

  it('keeps the text when the save fails', async () => {
    const user = await open(THREE);
    await user.click(screen.getByRole('button', { name: 'Modifier Alpha' }));
    await user.type(screen.getByLabelText('Titre'), ' bis');
    const repair = breakWrites();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('La brève n’est pas enregistrée. Réessayez.')).toBeVisible();
    repair();
    expect(screen.getByLabelText('Titre')).toHaveValue('Alpha bis');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByRole('button', { name: 'Modifier Alpha bis' });
  });

  it('holds the e-mail back, and asks before another card takes its place', async () => {
    const user = await open(THREE);
    await user.click(screen.getByRole('button', { name: 'Modifier Alpha' }));
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Programmer' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'M’envoyer un test' })).toBeNull();
    expect(screen.getByText('Enregistrez d’abord la brève.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Titre'), ' bis');
    await user.click(screen.getByRole('button', { name: 'Modifier Bravo' }));
    await user.click((await dialog()).getByRole('button', { name: 'Enregistrer et quitter' }));
    await waitFor(() => expect(screen.getByLabelText('Titre')).toHaveValue('Bravo'));
    expect(await titles()).toEqual(['Alpha bis', 'Bravo', 'Charlie']);

    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'M’envoyer un test' })).toBeEnabled();
  });

  it('asks before another month, too', async () => {
    const user = await open(`${THREE}
      INSERT INTO bilans (id,year,month,month_label,title,status,published_at)
      VALUES ('2026-06',2026,6,'Juin','Un mois plus calme','published','2026-07-02');`);
    await user.click(screen.getByRole('button', { name: 'Modifier Alpha' }));
    await user.type(screen.getByLabelText('Titre'), ' bis');
    await user.click(screen.getByRole('button', { name: 'Mois : Juillet 2026' }));
    await user.click(screen.getByRole('button', { name: 'Juin 2026' }));
    await dialog();
    expect(screen.getByLabelText('Titre')).toHaveValue('Alpha bis');
  });
});

describe('AN-6 ordering and removing', () => {
  it('moves one, and never offers a move that leads nowhere', async () => {
    const user = await open(THREE);
    await user.click(screen.getByRole('button', { name: 'Déplacer ou retirer Alpha' }));
    expect(screen.queryByRole('button', { name: 'Monter' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Descendre' }));
    await waitFor(async () => expect(await titles()).toEqual(['Bravo', 'Alpha', 'Charlie']));
    await waitFor(() => expect(screen.getAllByTestId('breve')[1]).toHaveTextContent('Alpha'));

    await user.click(screen.getByRole('button', { name: 'Déplacer ou retirer Charlie' }));
    expect(screen.queryByRole('button', { name: 'Descendre' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Monter' }));
    await waitFor(async () => expect(await titles()).toEqual(['Bravo', 'Charlie', 'Alpha']));
  });

  it('removes at once, and Annuler brings it back in its place with its image', async () => {
    const key = `cover-${await digest()}.png`;
    await bucket.put(key, PNG.buffer, { httpMetadata: { contentType: 'image/png' } });
    const user = await open(THREE.replace("'Texte bravo',''", `'Texte bravo','${key}'`));
    await menu(user, 'Bravo', 'Retirer');
    expect(await screen.findByText('Brève retirée.')).toBeInTheDocument();
    expect(await titles()).toEqual(['Alpha', 'Charlie']);
    expect(await bucket.get(key)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await screen.findByRole('button', { name: 'Modifier Bravo' });
    expect(await titles()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect((await stored())[1].cover).toBe(key);
    expect(await bucket.get(key)).not.toBeNull();
  });

  it('says so when it could not be removed', async () => {
    const user = await open(THREE);
    breakWrites();
    await menu(user, 'Alpha', 'Retirer');
    expect(await screen.findByText('La brève n’est pas retirée. Réessayez.')).toBeInTheDocument();
    expect(screen.getAllByTestId('breve')).toHaveLength(3);
  });
});

describe('AN-6 once the e-mail has left', () => {
  const SENT = `INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,sent_at,recipient_count)
    VALUES ('s','2026-07','Objet','T','sent','2026-08-02 07:00:00',2);`;

  it('is read-only', async () => {
    db = await useTestDb(SEED + THREE + SENT);
    openAdmin('/admin/courrier-du-mois');
    expect(await screen.findAllByTestId('breve')).toHaveLength(3);
    for (const name of [/^Modifier/, /^Déplacer/, 'Ajouter une brève']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('shows no box when there was none', async () => {
    db = await useTestDb(SEED + SENT);
    openAdmin('/admin/courrier-du-mois');
    await screen.findAllByTestId('mail-highlight');
    expect(screen.queryByText('En bref')).toBeNull();
  });
});

async function digest(): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', PNG);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
