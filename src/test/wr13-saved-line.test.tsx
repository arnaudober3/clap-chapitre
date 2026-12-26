/**
 * What is typed while a save is on its way is not in it: the form must go on
 * saying there is something to save — and a creation must not remount on top of it.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { useTestDb } from './api-server';
import { SEED } from './fixtures';
import { holdNextWrite, openAdmin, saved } from './openAdmin';
import type { D1Database } from '../../functions/types';

let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(SEED);
});

const button = () => screen.findByRole('button', { name: /^(Enregistrer|Mettre à jour)$/ });

describe('WR-13 an edit made during the save', () => {
  it.each([
    ['article', '/admin/articles/un-dernier-ete', 'Accroche'],
    ['month', '/admin/coups-de-coeur/2026-07', 'Humeur du mois'],
    ['À propos', '/admin/a-propos', 'Titre'],
  ])('%s: is still to be saved, then is', async (_name, path, label) => {
    const { user } = openAdmin(path);
    await user.type(await screen.findByLabelText(label), ' un');
    const release = holdNextWrite();
    await user.click(await button());
    expect(screen.getByRole('button', { name: 'Enregistrement…' })).toBeDisabled();
    await user.type(screen.getByLabelText(label), ' deux');
    await act(async () => release());

    expect(await button()).toBeEnabled();
    expect(screen.queryByText(/^Enregistré à/)).toBeNull();
    expect((screen.getByLabelText(label) as HTMLInputElement).value).toMatch(/ un deux$/);
    await user.click(await button());
    await saved();
  });

  it('stays in the article being created, and is stored in that same one', async () => {
    const { user } = openAdmin('/admin/articles/nouveau');
    await user.type(await screen.findByLabelText('Titre'), 'Tout neuf');
    await user.click(screen.getByRole('button', { name: 'Film' }));
    const release = holdNextWrite();
    await user.click(await button());
    await user.type(screen.getByLabelText('Accroche'), 'Et si ?');
    await act(async () => release());
    expect(await button()).toBeEnabled();
    expect(screen.getByLabelText('Accroche')).toHaveValue('Et si ?');
    await user.click(await button());
    await waitFor(async () =>
      expect(
        (await db.prepare("SELECT id, hook FROM articles WHERE title = 'Tout neuf'").all()).results,
      ).toEqual([{ id: 'tout-neuf', hook: 'Et si ?' }]),
    );
  });
});
