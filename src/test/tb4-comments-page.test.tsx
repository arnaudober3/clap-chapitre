/** Moderation: publish, answer, delete — the last one only once its toast is gone. */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { breakWrites, openAdmin } from './openAdmin';
import type { D1Database } from '../../functions/types';

const pending = (count: number) =>
  Array.from(
    { length: count },
    (_, i) => `INSERT INTO comments
      (id,target_type,target_id,author,is_author,body,likes,position,status,created_at)
      VALUES ('p${i}','article','un-dernier-ete','Lecteur ${i}',0,'Message ${i}.',0,${i + 5},'pending','2026-08-0${i + 1} 10:00:00');`,
  ).join('\n');

let db: D1Database;

const status = async (id: string) =>
  (await db.prepare('SELECT status FROM comments WHERE id = ?').bind(id).first<{ status: string }>())
    ?.status;
const messages = () => screen.findAllByTestId('moderation-comment');
const message = (body: string) =>
  within(
    screen.getAllByTestId('moderation-comment').find((node) => within(node).queryByText(body))!,
  );

async function open(count = 2) {
  db = await useTestDb(SEED + pending(count));
  const view = openAdmin('/admin/commentaires');
  await messages();
  return view;
}

describe('TB-4 what waits to be read', () => {
  beforeEach(async () => {
    await useTestDb(SEED);
  });

  it('shows five at a time, with where each was written', async () => {
    const { user } = await open(7);
    expect(await messages()).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'À relire 7' })).toBeInTheDocument();
    expect(message('Message 6.').getByRole('link', { name: 'Un dernier été' })).toHaveAttribute(
      'href',
      '/admin/articles/un-dernier-ete',
    );
    await user.click(screen.getByRole('button', { name: 'Afficher plus' }));
    await waitFor(async () => expect(await messages()).toHaveLength(7));
  });

  it('publishes one, and "Annuler" puts it back in the queue', async () => {
    const { user } = await open();
    await user.click(message('Message 0.').getByRole('button', { name: 'Publier' }));
    expect(await screen.findByText('Commentaire en ligne.')).toBeInTheDocument();
    expect(await status('p0')).toBe('approved');
    await waitFor(() => expect(screen.queryByText('Message 0.')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(await screen.findByText('Message 0.')).toBeInTheDocument();
    expect(await status('p0')).toBe('pending');
  });

  it('deletes only once the way back is gone', async () => {
    const { user } = await open();
    await user.click(message('Message 0.').getByRole('button', { name: 'Supprimer' }));
    expect(screen.queryByText('Message 0.')).toBeNull();
    expect(await status('p0')).toBe('pending');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByText('Message 0.')).toBeInTheDocument();

    await user.click(message('Message 0.').getByRole('button', { name: 'Supprimer' }));
    // Another action's toast takes its place: that is the end of its reprieve.
    await user.click(message('Message 1.').getByRole('button', { name: 'Supprimer' }));
    await waitFor(async () => expect(await status('p0')).toBeUndefined());
    expect(await status('p1')).toBe('pending');
    expect(screen.getByText('Rien à relire.')).toBeInTheDocument();
  });

  it('publishes and answers in one go', async () => {
    const { user } = await open();
    await user.click(message('Message 0.').getByRole('button', { name: 'Répondre' }));
    await user.type(screen.getByLabelText('Votre réponse'), 'Merci !');
    await user.click(screen.getByRole('button', { name: 'Publier et répondre' }));
    expect(await screen.findByText('Réponse en ligne.')).toBeInTheDocument();
    expect(await status('p0')).toBe('approved');

    await user.click(screen.getByRole('button', { name: 'En ligne' }));
    await screen.findByText(/Merci !/);
    // One answer each.
    expect(message('Message 0.').queryByRole('button', { name: 'Répondre' })).toBeNull();
  });

  it('says under the message that nothing changed', async () => {
    const { user } = await open();
    const repair = breakWrites();
    await user.click(message('Message 1.').getByRole('button', { name: 'Publier' }));
    expect(await message('Message 1.').findByText('Rien n’a changé. Réessayez.')).toBeInTheDocument();
    expect(message('Message 0.').queryByRole('alert')).toBeNull();
    repair();
  });

  it('shows the thread online with its answers, and an empty queue as such', async () => {
    const { user } = openAdmin('/admin/commentaires');
    expect(await screen.findByText('Rien à relire.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'En ligne' }));
    expect(await messages()).toHaveLength(2);
    expect(screen.getByText(/Merci Camille/)).toBeInTheDocument();
  });
});
