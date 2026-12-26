/** The editor's three tabs, each published on its own, and its text box. */
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useTestDb } from './api-server';
import { SEED } from './fixtures';
import { openAdmin, saved } from './openAdmin';
import type { D1Database } from '../../functions/types';

let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(SEED);
});

const tab = (name: RegExp) => screen.findByRole('tab', { name });

/** jsdom has no contentEditable typing: set the nodes, then say so. */
function write(html: string) {
  const box = screen.getByRole('textbox', { name: 'Texte' });
  box.innerHTML = html;
  fireEvent.input(box);
}

const sections = async (id = 'un-dernier-ete') =>
  (
    await db
      .prepare('SELECT kind, status, excerpt, body FROM article_sections WHERE article_id = ?')
      .bind(id)
      .all()
  ).results;
const critique = (id: string) =>
  db.prepare('SELECT hook, excerpt, body FROM articles WHERE id = ?').bind(id).first();

describe('AA-7 section tabs', () => {
  it('says where each section stands, and nothing of an empty one', async () => {
    openAdmin('/admin/articles/un-dernier-ete');
    expect(await tab(/^Critique\s*en ligne$/)).toHaveAttribute('aria-selected', 'true');
    expect(await tab(/^Opinion$/)).toBeInTheDocument();
    cleanup();
    openAdmin('/admin/articles/contre-champs');
    expect(await tab(/^Critique\s*Brouillon$/)).toBeInTheDocument();
  });

  it('publishes the opinion alone, leaving the critique as it was', async () => {
    const { user } = openAdmin('/admin/articles/contre-champs');
    await user.click(await tab(/^Opinion/));
    await user.click(screen.getByRole('button', { name: 'Publier l’opinion' }));
    expect(screen.getByText('Il manque le texte.')).toBeInTheDocument();

    write('<p>Une série <b>brillante</b>.</p>');
    await user.click(screen.getByRole('button', { name: 'Publier l’opinion' }));
    expect(await screen.findByText('L’opinion est en ligne.')).toBeInTheDocument();
    expect(await tab(/^Opinion\s*en ligne$/)).toBeInTheDocument();
    expect(await tab(/^Critique\s*Brouillon$/)).toBeInTheDocument();
    expect(await sections('contre-champs')).toEqual([
      {
        kind: 'opinion',
        status: 'published',
        // No Accroche typed: the opening of the text stands in for it.
        excerpt: 'Une série brillante.',
        body: 'Une série **brillante**.',
      },
    ]);
  });

  it('saves a résumé as a draft and finds it again under its tab', async () => {
    const { user } = openAdmin('/admin/articles/contre-champs');
    await user.click(await tab(/^Résumé/));
    await user.type(screen.getByLabelText('Accroche'), 'Toute l’histoire.');
    write('<h2>La maison</h2><p>Il était une fois.</p>');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    expect(await sections('contre-champs')).toEqual([
      {
        kind: 'resume',
        status: 'draft',
        excerpt: 'Toute l’histoire.',
        body: '## La maison\n\nIl était une fois.',
      },
    ]);
    await user.click(await tab(/^Critique/));
    await user.click(await tab(/^Résumé/));
    expect(
      within(screen.getByRole('textbox', { name: 'Texte' })).getByRole('heading', {
        name: 'La maison',
      }),
    ).toBeInTheDocument();
  });

  it('offers the same bar on the three tabs, and stores the critique in its own dialect', async () => {
    const { user } = openAdmin('/admin/articles/contre-champs');
    for (const name of [/^Opinion/, /^Résumé/, /^Critique/]) {
      await user.click(await tab(name));
      const bar = screen.getByRole('toolbar', { name: 'Mise en forme' });
      expect(within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
        'Gras',
        'Italique',
        'Intertitre',
        'Citation',
        'Séparateur',
      ]);
    }
    write('<p>Une <i>belle</i> série.</p><blockquote>Oui.</blockquote><hr>');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    expect(await critique('contre-champs')).toMatchObject({
      body: 'Une *belle* série.\n\n> Oui.\n\n---',
    });
  });

  it('takes an older article’s sentence as its Accroche', async () => {
    const { user } = openAdmin('/admin/articles/contre-champs');
    expect(await screen.findByLabelText('Accroche')).toHaveValue('Notes en cours.');
    await user.type(screen.getByLabelText('Titre'), ' !');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    expect(await critique('contre-champs')).toMatchObject({
      hook: 'Notes en cours.',
      excerpt: 'Notes en cours.',
    });
  });

  it('never shows the opening of a text as if it were an Accroche', async () => {
    const { user } = openAdmin('/admin/articles/contre-champs');
    await user.clear(await screen.findByLabelText('Accroche'));
    write('<p>Une <i>belle</i> série.</p>');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    expect(await critique('contre-champs')).toMatchObject({
      hook: null,
      excerpt: 'Une belle série.',
    });
    cleanup();
    openAdmin('/admin/articles/contre-champs');
    expect(await screen.findByLabelText('Accroche')).toHaveValue('');
  });

  it('stays on the tab a new article was created from', async () => {
    const { user } = openAdmin('/admin/articles/nouveau');
    await user.type(await screen.findByLabelText('Titre'), 'Tout neuf');
    await user.click(screen.getByRole('button', { name: 'Film' }));
    await user.click(await tab(/^Résumé/));
    write('<p>Il était une fois.</p>');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    expect(await tab(/^Résumé\s*Brouillon$/)).toHaveAttribute('aria-selected', 'true');
    await waitFor(async () => expect(await sections('tout-neuf')).toHaveLength(1));
  });
});
