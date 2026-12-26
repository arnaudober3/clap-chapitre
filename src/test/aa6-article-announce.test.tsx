/**
 * "Prévenir les abonné·es": a ticked box mails the section on screen as it goes
 * online — after a question, never on a draft, never twice.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { SEED } from './fixtures';
import { setResendOutcome, useTestDb } from './api-server';
import { dialog, openAdmin, saved } from './openAdmin';
import type { D1Database } from '../../functions/types';

let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(`${SEED}
    UPDATE articles SET body = 'Du texte.' WHERE id = 'contre-champs';
    INSERT INTO newsletter_subscribers (email, status, subscribed_at, unsubscribe_token) VALUES
      ('a@exemple.fr', 'subscribed', datetime('now'), 'tok-a'),
      ('b@exemple.fr', 'subscribed', datetime('now'), 'tok-b');
  `);
});

const announced = async () =>
  (await db.prepare('SELECT kind FROM article_announcements').all<{ kind: string }>()).results.map(
    (row) => row.kind,
  );
const field = async () => within(await screen.findByTestId('article-mail'));

describe('AA-6 announcing a section from its editor', () => {
  it('is never a side effect: unticked, a save mails nobody', async () => {
    const { user } = openAdmin('/admin/articles/un-dernier-ete');
    expect(
      await (await field()).findByRole('checkbox', {
        name: 'Prévenir 2 abonné·es en mettant à jour la critique',
      }),
    ).not.toBeChecked();
    await user.type(screen.getByLabelText('Titre'), ' !');
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await saved();
    expect(await announced()).toEqual([]);
  });

  it('asks before writing to everyone, and does nothing on "Annuler"', async () => {
    const { user } = openAdmin('/admin/articles/contre-champs');
    await user.click(
      await (await field()).findByRole('checkbox', {
        name: 'Prévenir 2 abonné·es en publiant la critique',
      }),
    );
    // A draft save is not a publication: no question, no e-mail.
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await saved();
    expect(await announced()).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Publier la critique' }));
    let box = await dialog();
    expect(box.getByText('Publier et prévenir 2 abonné·es ?')).toBeInTheDocument();
    await user.click(box.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: 'Publier la critique' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Publier la critique' }));
    box = await dialog();
    await user.click(box.getByRole('button', { name: 'Publier et envoyer' }));
    expect(
      await screen.findByText('La critique est en ligne, e-mail parti à 2 abonné·es.'),
    ).toBeInTheDocument();
    expect(await announced()).toEqual(['critique']);
    expect((await field()).getByText(/^La critique est partie le /)).toBeInTheDocument();
    expect((await field()).queryByRole('checkbox')).toBeNull();
  });

  it('goes online even when its e-mail does not leave, and can try again', async () => {
    const { user } = openAdmin('/admin/articles/contre-champs');
    await user.click(await (await field()).findByRole('checkbox'));
    setResendOutcome('fail');
    await user.click(screen.getByRole('button', { name: 'Publier la critique' }));
    await user.click((await dialog()).getByRole('button', { name: 'Publier et envoyer' }));
    expect(
      await screen.findByText('La critique est en ligne, e-mail non parti. Réessayez.'),
    ).toBeInTheDocument();

    setResendOutcome('ok');
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await user.click((await dialog()).getByRole('button', { name: 'Mettre à jour et envoyer' }));
    expect(await screen.findByText('E-mail parti à 2 abonné·es.')).toBeInTheDocument();
    expect(await announced()).toEqual(['critique']);
  });

  it('sends a section from its own tab only', async () => {
    await db.exec(`
      INSERT INTO article_sections (article_id, kind, excerpt, body, status, published_at)
      VALUES ('un-dernier-ete', 'opinion', 'A', 'Texte.', 'published', '2026-07-20');
      INSERT INTO article_announcements (article_id, kind, subject, title, sent_at, recipient_count)
      VALUES ('un-dernier-ete', 'critique', 'S', 'T', '2026-07-18 08:00:00', 2);
    `);
    const { user } = openAdmin('/admin/articles/un-dernier-ete');
    expect((await field()).getByText(/^La critique est partie le 18 juillet/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Opinion/ }));
    await user.click((await field()).getByRole('checkbox'));

    await user.click(screen.getByRole('tab', { name: /Critique/ }));
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));
    await saved();
    expect(await announced()).toEqual(['critique']);
  });

  it('sends a proof copy where test sends are on', async () => {
    const { user } = openAdmin('/admin/articles/un-dernier-ete');
    await user.type(await (await field()).findByLabelText('Adresse de test'), 'pas-une-adresse');
    await user.click((await field()).getByRole('button', { name: 'Envoyer un test' }));
    expect(await (await field()).findByText('Adresse invalide.')).toBeInTheDocument();
    await user.type((await field()).getByLabelText('Adresse de test'), '@exemple.fr');
    await user.click((await field()).getByRole('button', { name: 'Envoyer un test' }));
    await waitFor(async () =>
      expect((await field()).getByText('Test envoyé.')).toBeInTheDocument(),
    );
    expect(await announced()).toEqual([]);
  });
});
