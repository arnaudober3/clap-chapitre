/**
 * The brèves of a month: mini-articles that exist in the admin and in the monthly
 * e-mail, nowhere else. No public route may read `bilan_breves`.
 */
import type { BreveInput } from './inputs';
import { reorder } from './write';
import type { Breve, Medium } from '../../shared/content';
import type { D1Database, D1PreparedStatement } from '../types';

export function breveRows(db: D1Database, bilanId: string): D1PreparedStatement {
  return db
    .prepare(
      `SELECT id, medium, title, body, cover FROM bilan_breves
        WHERE bilan_id = ? ORDER BY position`,
    )
    .bind(bilanId);
}

export function rowToBreve(row: Record<string, unknown>): Breve {
  return {
    id: String(row.id),
    medium: row.medium as Medium,
    title: String(row.title),
    body: String(row.body),
    cover: String(row.cover ?? ''),
  };
}

/**
 * The list as it will be stored. A brève keeps the id it has in this month;
 * anything else — a new one, or one just removed that comes back — gets the
 * month's next number.
 */
export function withIds(bilanId: string, input: BreveInput[], existing: Breve[]): Breve[] {
  const known = new Set(existing.map((breve) => breve.id));
  let last = Math.max(0, ...existing.map((breve) => Number(breve.id.split('-').pop()) || 0));
  return input.map(({ id, ...breve }) => ({
    id: id && known.has(id) ? id : `${bilanId}-${(last += 1)}`,
    ...breve,
  }));
}

export function replaceBreves(
  db: D1Database,
  bilanId: string,
  breves: Breve[],
): D1PreparedStatement[] {
  return reorder(
    db,
    'bilan_breves',
    'bilan_id',
    bilanId,
    breves.map((breve) => ({ ...breve })),
  );
}
