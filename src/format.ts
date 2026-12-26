/**
 * Shared French display formatting. Pure functions — no React, no I/O. Lives
 * next to `media.ts` because both the admin dashboard and the admin article
 * listing format the same figures and dates.
 */

/**
 * Lowercased and stripped of diacritics, so "ete" matches "été". Shared by the
 * admin listings' title search.
 */
export function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * The narrow no-break space and the no-break space fr-FR uses as separators.
 * Written as escapes on purpose: spelled literally they are indistinguishable
 * from a plain space in the source, and an editor that folds them silently
 * turns the normalisation below into a no-op.
 */
const NBSP = /[\u202f\u00a0]/g;

/** French thousands grouping with a plain space ("8940" → "8 940"). */
export function frNumber(value: number): string {
  // fr-FR grouping uses narrow/no-break spaces; normalize to a plain space so
  // markup and tests stay predictable.
  return value.toLocaleString('fr-FR').replace(NBSP, ' ');
}

/** French month name from its 1–12 number, capitalised ("Août"). */
export function monthName(month: number): string {
  // Any year works — only the month part is read.
  const label = new Date(2000, month - 1, 1).toLocaleDateString('fr-FR', { month: 'long' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * A French month name turned into its "de …" complement, elided before a vowel
 * ("Juin" → "de juin", "Août" → "d’août"). Only avril, août and octobre start
 * with a vowel, but the test is written on the letter so it never has to be
 * revisited.
 */
export function ofMonth(monthLabel: string): string {
  const lower = monthLabel.toLowerCase();
  // The month names are known ASCII-vowel starters; fold anyway so an accented
  // first letter would still be caught.
  return /^[aeiouy]/.test(fold(lower)) ? `d’${lower}` : `de ${lower}`;
}

/**
 * Long French date from a sortable ISO day ("2026-07-18" → "18 juillet 2026").
 *
 * The counterpart of `shortDate`, for the places that read as prose rather than
 * as a table: an avis header, a comment. Same manual parsing, for the same
 * reason — `new Date('2026-07-18')` is UTC midnight, which is the day before in
 * any negative offset.
 *
 * An absent or malformed value renders as the empty string, not as a dash: a
 * draft has no publication date, and the layout expects nothing there, not a
 * placeholder.
 */
export function longDate(iso?: string): string {
  const parts = iso?.split('-');
  if (!parts || parts.length !== 3) return '';
  const [year, month, day] = parts.map(Number);
  if (!year || !month || !day) return '';
  return new Date(year, month - 1, day)
    .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    .replace(NBSP, ' ')
    .replace(/^1 /, '1er ');
}

/**
 * "aujourd’hui", "hier", "il y a 5 jours", from a stored UTC timestamp. Calendar
 * days, not elapsed hours: what was written last night was written yesterday.
 */
export function sinceLabel(instant?: string, now: number = Date.now()): string {
  if (!instant) return '';
  const then = new Date(instant.replace(' ', 'T') + (instant.includes('Z') ? '' : 'Z'));
  if (Number.isNaN(then.getTime())) return '';

  const startOfDay = (time: number) => {
    const date = new Date(time);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  };
  const days = Math.round((startOfDay(now) - startOfDay(then.getTime())) / 86_400_000);

  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'hier';
  return `il y a ${days} jours`;
}

/** "Modifié hier", from a stored UTC timestamp. */
export function editedLabel(iso?: string, now: number = Date.now()): string {
  const since = sinceLabel(iso, now);
  return since && `Modifié ${since}`;
}

/** "18 juillet", or "18 juillet 2025" once the year is over. From `AAAA-MM-JJ`. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const label = longDate(iso);
  const year = ` ${now.getFullYear()}`;
  return label.endsWith(year) ? label.slice(0, -year.length) : label;
}

/** "214 abonné·es" */
export function subscribersLabel(count: number): string {
  return `${frNumber(count)} ${count === 1 ? 'abonné·e' : 'abonné·es'}`;
}

/** "de juillet", "d’août", from a month's `AAAA-MM`. */
export function ofMonthId(id: string): string {
  return ofMonth(monthName(Number(id.slice(5, 7))));
}

/**
 * "Drame · 1 h 47 · 2025", with each fact kept whole when the line wraps: the
 * only breaking point left is after a dot.
 */
export function factsLine(facts: string): string {
  return facts
    .split(' · ')
    .map((fact) => fact.trim().replace(/ /g, '\u00a0'))
    .join('\u00a0· ');
}

/** "3 commentaires", "1 commentaire" — and the bare word when there are none. */
export function commentsLabel(count: number): string {
  if (count === 0) return 'Commentaires';
  return `${frNumber(count)} commentaire${count > 1 ? 's' : ''}`;
}
