/**
 * Small shared pieces for the real audience measurements: view/share
 * recording and the admin dashboard's period math.
 */

/**
 * A heuristic, not a registry. Catches the common crawlers by their own
 * User-Agent conventions (`bot`, `spider`, `crawl`…) plus the named
 * social-preview fetchers `functions/_middleware.ts` already lists — several
 * of them (`facebookexternalhit`, `Slackbot`'s ImgProxy variant) carry no
 * "bot" substring of their own. Misses anything that disguises itself — same
 * known-gap shape as the login endpoint's throttle-only rate limiting.
 */
const CRAWLER_UA = /bot|spider|crawl|slurp|preview|monitor|facebookexternalhit|whatsapp/i;

export function isCrawler(userAgent: string | null): boolean {
  return !!userAgent && CRAWLER_UA.test(userAgent);
}

/** The dashboard's three reporting periods, and how many days each spans. */
export const WINDOWS = {
  '7j': 7,
  '30j': 30,
  '12m': 365,
} as const;

export type Period = keyof typeof WINDOWS;

export function isPeriod(value: string): value is Period {
  return Object.prototype.hasOwnProperty.call(WINDOWS, value);
}

/**
 * Variation against the immediately preceding window of equal length, in
 * whole percentage points. A previous window of zero has no ratio — treated
 * as +100% if something happened at all, 0% if nothing did on either side,
 * rather than an undefined or infinite jump.
 */
export function deltaPct(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

/** The last `count` days, `AAAA-MM-JJ`, oldest first, today included. */
export function lastDays(count: number, from = new Date()): string[] {
  return Array.from({ length: count }, (_, index) => {
    const day = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() - count + 1 + index);
    return new Date(day).toISOString().slice(0, 10);
  });
}

/**
 * The last `count` calendar months, oldest first, as `'AAAA-MM'` keys —
 * including the current one. Used to walk a continuous trend series even for
 * months `view_hits` has no row for.
 */
export function lastMonths(count: number, from = new Date()): string[] {
  const months: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - offset, 1));
    months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}
