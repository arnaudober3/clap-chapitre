/**
 * "Enregistré" describes what was stored: an edit made while a save is on its
 * way is not in it, so the line must not come back over that edit — and a
 * creation must not remount the form on top of it.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminAProposPage from '../pages/AdminAPropos';
import AdminArticleFormPage from '../pages/AdminArticleForm';
import AdminBilanFormPage from '../pages/AdminBilanForm';
import AdminMeSuivrePage from '../pages/AdminMeSuivre';
import { useTestDb } from './api-server';
import { SEED } from './fixtures';
import type { D1Database } from '../../functions/types';

let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(SEED);
});

/** Holds the next write until told to let it through; reads are untouched. */
function holdNextWrite() {
  const real = globalThis.fetch;
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  globalThis.fetch = async (input, init) => {
    if (!init?.method || init.method === 'GET') return real(input, init);
    globalThis.fetch = real;
    await gate;
    return real(input, init);
  };
  return open;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/articles/nouveau" element={<AdminArticleFormPage />} />
        <Route path="/admin/articles/:id" element={<AdminArticleFormPage />} />
        <Route path="/admin/coups-de-coeur/nouveau" element={<AdminBilanFormPage />} />
        <Route path="/admin/coups-de-coeur/:id" element={<AdminBilanFormPage />} />
        <Route path="/admin/a-propos" element={<AdminAProposPage />} />
        <Route path="/admin/me-suivre" element={<AdminMeSuivrePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const saveButton = () => screen.findByRole('button', { name: /^Enregistrer/ });

/** The save has been answered: its button is offered again. */
async function settle(release: () => void) {
  expect(screen.getByRole('button', { name: 'Enregistrement…' })).toBeDisabled();
  await act(async () => release());
  await saveButton();
}

describe('WR-13 the saved line and an edit made during the save', () => {
  it.each([
    ['article', '/admin/articles/un-dernier-ete', 'Accroche'],
    ['bilan', '/admin/coups-de-coeur/2026-07', /Titre du mois/],
    ['À propos', '/admin/a-propos', 'Titre'],
    ['Me suivre', '/admin/me-suivre', /Petit mot d/],
  ])('%s: stays silent, then says so once the edit is stored', async (_name, path, label) => {
    const user = userEvent.setup();
    renderAt(path);
    const button = await saveButton();
    const release = holdNextWrite();
    await user.click(button);
    await user.type(screen.getByLabelText(label), ' encore');
    await settle(release);

    expect(screen.queryByText('Enregistré')).toBeNull();
    expect((screen.getByLabelText(label) as HTMLInputElement).value).toMatch(/ encore$/);

    await user.click(await saveButton());
    expect(await screen.findByText('Enregistré')).toBeInTheDocument();
  });

  it('keeps the edit of an article being created, and stores it in the same one', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/nouveau');
    await user.type(await screen.findByLabelText('Titre'), 'Tout neuf');
    await user.click(screen.getByRole('button', { name: 'Film' }));
    const release = holdNextWrite();
    await user.click(await saveButton());
    await user.type(screen.getByLabelText('Accroche'), 'Et si ?');
    await settle(release);
    expect(screen.getByLabelText('Accroche')).toHaveValue('Et si ?');

    await user.click(await saveButton());
    const rows = () =>
      db.prepare("SELECT id, hook FROM articles WHERE title = 'Tout neuf'").all();
    await waitFor(async () =>
      expect((await rows()).results).toEqual([{ id: 'tout-neuf', hook: 'Et si ?' }]),
    );
    // Nothing waiting any more: the form moves to the article's own address.
    expect(await screen.findByRole('button', { name: 'Supprimer l’article' })).toBeInTheDocument();
  });

  it('keeps the edit of a bilan being created, and stores it in the same month', async () => {
    const user = userEvent.setup();
    renderAt('/admin/coups-de-coeur/nouveau');
    await user.type(await screen.findByLabelText(/Titre du mois/), 'Août');
    const count = () => db.prepare('SELECT count(*) AS n FROM bilans').first<{ n: number }>();
    const before = (await count())!.n;
    const release = holdNextWrite();
    await user.click(await saveButton());
    await user.type(screen.getByLabelText('L’humeur du mois'), 'Lumineux');
    await settle(release);
    expect(screen.getByLabelText('L’humeur du mois')).toHaveValue('Lumineux');

    await user.click(await saveButton());
    await waitFor(async () =>
      expect(await db.prepare("SELECT mood FROM bilans WHERE title = 'Août'").first()).toEqual({
        mood: 'Lumineux',
      }),
    );
    expect((await count())!.n).toBe(before + 1);
  });

  it('still says a draft tab’s save will touch a live section edited meanwhile', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/un-dernier-ete');
    const button = await saveButton();
    const release = holdNextWrite();
    await user.click(button);
    await user.type(screen.getByLabelText('Accroche'), ' encore');
    await settle(release);

    await user.click(screen.getByRole('tab', { name: /^Opinion/ }));
    expect(
      screen.getByRole('button', { name: 'Enregistrer les modifications' }),
    ).toBeInTheDocument();
  });

  it('drops the line when a bilan’s cards are reordered', async () => {
    const user = userEvent.setup();
    renderAt('/admin/coups-de-coeur/2026-07');
    await user.click(await saveButton());
    await screen.findByText('Enregistré');
    screen.getByRole('button', { name: /^Déplacer .* 1 sur/ }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.queryByText('Enregistré')).toBeNull();
  });
});
