/** Migration 0009: the eyebrow the back-office has no field for. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createTestDb } from './d1';
import { SEED } from './fixtures';

it('DB-7 replaces the default eyebrow and spares one written by hand', async () => {
  const db = createTestDb();
  db.exec(SEED);
  const migrated = async (eyebrow: string) => {
    db.exec(`UPDATE page_mesuivre SET newsletter_eyebrow = '${eyebrow}'`);
    db.exec(readFileSync('migrations/0009_courrier-du-mois.sql', 'utf8'));
    return (await db
      .prepare('SELECT newsletter_eyebrow AS eyebrow FROM page_mesuivre')
      .first<{ eyebrow: string }>())?.eyebrow;
  };
  expect(await migrated('La newsletter')).toBe('Par e-mail');
  expect(await migrated('Ma lettre')).toBe('Ma lettre');
});
