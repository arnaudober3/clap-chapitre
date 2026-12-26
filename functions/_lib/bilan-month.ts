/**
 * The month a new bilan covers: always last month. A bilan looks back, so the one
 * written in February is January's — whatever is, or is not, already on file.
 *
 * Last month in *Paris*: on the evening of the 31st the server's UTC clock and
 * the editor's calendar can disagree on which month it is.
 */
import type { D1Database } from '../types';

export interface BilanMonth {
  /** 'AAAA-MM'. */
  id: string;
  year: number;
  month: number;
}

/** The year it is in Paris. */
export function currentYear(from = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', year: 'numeric' }).format(from),
  );
}

export function lastMonth(from = new Date()): BilanMonth {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(from);
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);

  const january = part('month') === 1;
  const year = january ? part('year') - 1 : part('year');
  const month = january ? 12 : part('month') - 1;
  return { id: `${year}-${String(month).padStart(2, '0')}`, year, month };
}

/** Last month, or null when its bilan exists already — a month is written once. */
export async function nextBilanMonth(db: D1Database): Promise<BilanMonth | null> {
  const month = lastMonth();
  const taken = await db.prepare('SELECT 1 AS taken FROM bilans WHERE id = ?').bind(month.id).first();
  return taken ? null : month;
}
