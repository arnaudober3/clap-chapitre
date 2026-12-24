/** The editor's three tabs, each published on its own. */
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminArticleFormPage from '../pages/AdminArticleForm';
import { useTestDb } from './api-server';
import { SEED } from './fixtures';
import type { D1Database } from '../../functions/types';

let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(SEED);
});

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/articles/nouveau" element={<AdminArticleFormPage />} />
        <Route path="/admin/articles/:id" element={<AdminArticleFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const tab = (name: RegExp) => screen.findByRole('tab', { name });

/** jsdom has no contentEditable typing: set the nodes, then say so. */
function write(html: string) {
  const box = screen.getByRole('textbox', { name: 'Texte' });
  box.innerHTML = html;
  fireEvent.input(box);
}

const stored = (id = 'un-dernier-ete') =>
  db
    .prepare('SELECT kind, status, excerpt, body FROM article_sections WHERE article_id = ?')
    .bind(id)
    .all()
    .then(({ results }) => results);

describe('AA-7 section tabs', () => {
  it('says where each section stands', async () => {
    renderAt('/admin/articles/un-dernier-ete');
    expect(await tab(/^Critique\s*Publiée$/)).toHaveAttribute('aria-selected', 'true');
    expect(await tab(/^Opinion\s*Vide$/)).toBeInTheDocument();
    expect(await tab(/^Résumé\s*Vide$/)).toBeInTheDocument();
  });

  it('publishes the opinion alone, leaving the critique as it was', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/contre-champs');
    await user.click(await tab(/^Opinion/));

    await user.click(screen.getByRole('button', { name: 'Publier l’opinion' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Il manque le texte de l’opinion.');

    write('<p>Une série <b>brillante</b>.</p>');
    await user.click(screen.getByRole('button', { name: 'Publier l’opinion' }));
    expect(await screen.findByRole('button', { name: 'Dépublier l’opinion' })).toBeInTheDocument();
    expect(await tab(/^Opinion\s*Publiée$/)).toBeInTheDocument();
    expect(await tab(/^Critique\s*Brouillon$/)).toBeInTheDocument();

    expect(await stored('contre-champs')).toEqual([
      {
        kind: 'opinion',
        status: 'published',
        // No sentence typed: the opening of the text stands in for it.
        excerpt: 'Une série brillante.',
        body: 'Une série **brillante**.',
      },
    ]);
  });

  it('saves a résumé as a draft and finds it again', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/un-dernier-ete');
    await user.click(await tab(/^Résumé/));
    await user.type(screen.getByLabelText('Accroche'), 'Toute l’histoire.');
    write('<h2>La maison</h2><p>Il était une fois.</p>');
    await user.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    await waitFor(async () =>
      expect(await stored()).toEqual([
        {
          kind: 'resume', status: 'draft', excerpt: 'Toute l’histoire.',
          body: '## La maison\n\nIl était une fois.',
        },
      ]),
    );

    // Leaving the tab unmounts its text box; coming back reads the same text.
    await user.click(await tab(/^Critique/));
    await user.click(await tab(/^Résumé/));
    const box = screen.getByRole('textbox', { name: 'Texte' });
    expect(within(box).getByRole('heading', { name: 'La maison' })).toBeInTheDocument();
  });

  it('offers the Accroche and the same formatting bar on the three tabs', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/un-dernier-ete');
    for (const name of [/^Critique/, /^Opinion/, /^Résumé/]) {
      await user.click(await tab(name));
      expect(screen.getByLabelText('Accroche')).toBeInTheDocument();
      expect(screen.queryByLabelText('Phrase de présentation')).toBeNull();
      const bar = screen.getByRole('toolbar', { name: 'Mise en forme' });
      expect(within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
        'Gras', 'Italique', 'Citation', 'Séparateur',
      ]);
    }
  });

  it('takes an older avis’ sentence as its Accroche', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/contre-champs');
    expect(await screen.findByLabelText('Accroche')).toHaveValue('Notes en cours.');
    await user.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    await waitFor(async () =>
      expect(
        await db.prepare("SELECT hook, excerpt FROM articles WHERE id = 'contre-champs'").first(),
      ).toEqual({ hook: 'Notes en cours.', excerpt: 'Notes en cours.' }),
    );
  });

  it('never shows the opening of a text as if it were an Accroche', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/contre-champs');
    await user.clear(await screen.findByLabelText('Accroche'));
    await user.type(screen.getByPlaceholderText('Écrivez l’avis…'), 'Une *belle* série.');
    await user.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    await waitFor(async () =>
      expect(
        await db.prepare("SELECT hook, excerpt FROM articles WHERE id = 'contre-champs'").first(),
      ).toEqual({ hook: null, excerpt: 'Une belle série.' }),
    );
    cleanup();
    renderAt('/admin/articles/contre-champs');
    expect(await screen.findByLabelText('Accroche')).toHaveValue('');
  });

  it('does not call it a draft save when live edits go along', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/un-dernier-ete');
    await user.type(await screen.findByLabelText('Accroche'), ' !');
    await user.click(await tab(/^Opinion/));
    expect(screen.getByRole('button', { name: 'Enregistrer les modifications' })).toBeInTheDocument();
  });

  it('stays on the tab a new article was created from', async () => {
    const user = userEvent.setup();
    renderAt('/admin/articles/nouveau');
    await user.type(screen.getByLabelText('Titre'), 'Tout neuf');
    await user.click(screen.getByRole('button', { name: 'Film' }));
    await user.click(await tab(/^Résumé/));
    write('<p>Il était une fois.</p>');
    await user.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));

    expect(await tab(/^Résumé\s*Brouillon$/)).toHaveAttribute('aria-selected', 'true');
    expect(await tab(/^Critique\s*Vide$/)).toBeInTheDocument();
    await waitFor(async () => expect(await stored('tout-neuf')).toHaveLength(1));
  });
});
