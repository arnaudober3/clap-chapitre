/** "À lire ensuite": two articles at most, each with what brings them together. */
import { expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { useTestDb } from './api-server';
import { SEED } from './fixtures';
import { openAdmin, saved } from './openAdmin';

it('AA-8 keeps the links and their order through a save, a draft included', async () => {
  const db = await useTestDb(`${SEED}
    INSERT INTO article_related (article_id, related_id, note, position)
    VALUES ('un-dernier-ete', 'contre-champs', 'Un brouillon.', 0);`);
  const links = async () =>
    (
      await db
        .prepare(
          "SELECT related_id, note FROM article_related WHERE article_id = 'un-dernier-ete' ORDER BY position",
        )
        .all()
    ).results;

  const { user } = openAdmin('/admin/articles/un-dernier-ete');
  await user.type(await screen.findByLabelText('Titre'), ' !');
  await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
  await saved();
  expect((await links()).map((link) => link.related_id)).toEqual([
    'contre-champs',
    'l-annee-de-la-pluie',
  ]);
  // Two is what the page shows: nothing more to add until one goes.
  expect(screen.queryByRole('button', { name: 'Ajouter un article' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Retirer Contre-champs' }));
  await user.click(screen.getByRole('button', { name: 'Retirer L’année de la pluie' }));
  await user.click(screen.getByRole('button', { name: 'Ajouter un article' }));
  // Neither itself nor a draft.
  await user.click(await screen.findByRole('button', { name: /L’année de la pluie/ }));
  expect(screen.queryByRole('button', { name: /^Contre-champs/ })).toBeNull();
  await user.type(screen.getByLabelText('Ce qui rapproche L’année de la pluie'), 'La pluie.');
  await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
  await saved();
  expect(await links()).toEqual([{ related_id: 'l-annee-de-la-pluie', note: 'La pluie.' }]);
});
