/**
 * A month's e-mail from what the database holds at the moment it leaves — shared by
 * `send`, `test` and `dispatch`, so that a proof, a send and a booked departure can
 * never carry different things.
 */
import { breveRows, rowToBreve } from './breves';
import { buildEdition, type EmailEdition } from './newsletter-email';
import type { Row } from './rows';
import type { D1Database } from '../types';

export async function loadEdition(
  db: D1Database,
  bilan: Row,
  siteOrigin: string,
  subject: string,
): Promise<EmailEdition> {
  const id = String(bilan.id);
  const [avis, breves] = await db.batch([
    db
      .prepare(
        `SELECT a.id, a.medium, a.title, a.hook, a.excerpt, a.cover
           FROM bilan_avis ba
           JOIN published_articles a ON a.id = ba.article_id
          WHERE ba.bilan_id = ?
          ORDER BY ba.position`,
      )
      .bind(id),
    breveRows(db, id),
  ]);
  return buildEdition(bilan, avis.results, breves.results.map(rowToBreve), siteOrigin, subject);
}
