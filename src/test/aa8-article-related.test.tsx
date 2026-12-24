/** Saving an avis keeps the « à rapprocher de » links its form does not show. */
import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminArticleFormPage from '../pages/AdminArticleForm';
import { useTestDb } from './api-server';
import { SEED } from './fixtures';

it('AA-8 keeps the links, their order and a draft target through a save', async () => {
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
  const before = await links();
  expect(before.map((link) => link.related_id)).toEqual(['contre-champs', 'l-annee-de-la-pluie']);

  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/admin/articles/un-dernier-ete']}>
      <Routes>
        <Route path="/admin/articles/:id" element={<AdminArticleFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.click(await screen.findByRole('button', { name: 'Enregistrer les modifications' }));
  await screen.findByText('Enregistré');

  expect(await links()).toEqual(before);
});
