/** Migration 0008: the two default texts the back-office has no field for. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createTestDb } from './d1';
import { SEED } from './fixtures';

it('DB-6 rewords the default texts and spares one written by hand', async () => {
  const db = createTestDb();
  db.exec(`${SEED}
    UPDATE page_apropos SET follow_copy = 'Écrit à la main, avec un bilan.';
    UPDATE page_mesuivre
       SET newsletter_copy = 'Le bilan complet, les coups de cœur et une reco rien que pour vous.';`);
  db.exec(readFileSync('migrations/0008_coups-de-coeur.sql', 'utf8'));

  expect(await db.prepare('SELECT newsletter_copy AS copy FROM page_mesuivre').first()).toEqual({
    copy: 'Tous les coups de cœur du mois et une reco rien que pour vous.',
  });
  expect(await db.prepare('SELECT follow_copy AS copy FROM page_apropos').first()).toEqual({
    copy: 'Écrit à la main, avec un bilan.',
  });
});
