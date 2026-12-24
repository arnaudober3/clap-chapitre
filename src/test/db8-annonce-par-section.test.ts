/** Migration 0010: an e-mail already sent goes to the section it introduced. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createTestDb } from './d1';
import { SEED } from './fixtures';

it('DB-8 keeps past announcements, and lets the previous code write meanwhile', async () => {
  const db = createTestDb();
  // Back to the table as 0006 left it.
  db.exec(`${SEED}
    DROP TABLE article_announcements;
    ${readFileSync('migrations/0006_annonce-avis.sql', 'utf8')}
    INSERT INTO article_sections (article_id, kind, body, status, published_at) VALUES
      ('un-dernier-ete', 'opinion', 'T', 'published', '2026-07-20'),
      ('l-annee-de-la-pluie', 'resume', 'T', 'published', '2026-07-20');
    UPDATE articles SET critique_held = 1 WHERE id = 'l-annee-de-la-pluie';
    INSERT INTO article_announcements VALUES
      ('un-dernier-ete', 'S', 'T', '2026-07-18 08:00:00', 2, 0),
      ('l-annee-de-la-pluie', 'S', 'T', '2026-07-19 08:00:00', 3, 1),
      ('supprime', 'S', 'T', '2026-07-20 08:00:00', 4, 0);`);
  db.exec(readFileSync('migrations/0010_annonce-par-section.sql', 'utf8'));
  db.exec(`INSERT OR IGNORE INTO article_announcements (article_id, subject, title, sent_at)
           VALUES ('contre-champs', 'S', 'T', '2026-07-21 08:00:00')`);

  const { results } = await db
    .prepare('SELECT article_id, kind, recipient_count AS n FROM article_announcements ORDER BY sent_at')
    .all();
  expect(results.map((row) => ({ ...row }))).toEqual([
    { article_id: 'un-dernier-ete', kind: 'critique', n: 2 },
    { article_id: 'l-annee-de-la-pluie', kind: 'resume', n: 3 },
    { article_id: 'supprime', kind: 'critique', n: 4 },
    { article_id: 'contre-champs', kind: 'critique', n: 0 },
  ]);
});
