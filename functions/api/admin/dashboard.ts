/**
 * GET /api/admin/dashboard?period=30j → 200 { period, todo, kpis, leaderboard, series }
 *
 * The admin's home page in one request: what waits for the editor, then the
 * audience. Changing the period refetches the lot, which costs one round-trip
 * either way.
 *
 * Every figure is counted from the audience events (`view_hits`, `share_hits`,
 * `likes.created_at`, `comments.created_at`); the ranking alone reads the running
 * counters. An unknown `period` falls back to the default rather than 400: a stale
 * address should show the page, not an error.
 *
 * Behind the admin JWT.
 */
import { requireAdminDb } from '../../_lib/admin';
import { deltaPct, isPeriod, lastDays, lastMonths, WINDOWS, type Period } from '../../_lib/audience';
import { dbUnavailable, getOnly, json } from '../../_lib/http';
import { rowToSectionStates, SECTION_STATE_COLUMNS } from '../../_lib/sections';
import type { Row } from '../../_lib/rows';
import type { D1Database, D1PreparedStatement, Handler } from '../../types';

const LEADERBOARD_SIZE = 5;
const DEFAULT_PERIOD: Period = '30j';

export const onRequestGet: Handler = async ({ request, env }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const requested = new URL(request.url).searchParams.get('period') ?? '';
  const period = isPeriod(requested) ? requested : DEFAULT_PERIOD;

  try {
    const [leaderboard, views, articles, months, comments, missed, latest, subscribers, ...counts] =
      await db.batch([
        db
          .prepare(
            `SELECT id, 'article' AS kind, title, views FROM articles WHERE status = 'published'
             UNION ALL
             SELECT id, 'bilan' AS kind, title, views FROM bilans WHERE status = 'published'
             ORDER BY views DESC, id
             LIMIT ?`,
          )
          .bind(LEADERBOARD_SIZE),
        viewsBy(db, period),
        db.prepare(
          `SELECT a.id, a.title, a.status, a.updated_at, ${SECTION_STATE_COLUMNS}
             FROM articles a ORDER BY a.updated_at DESC, a.id`,
        ),
        db.prepare(`SELECT id, updated_at FROM bilans WHERE status = 'draft' ORDER BY id DESC`),
        db.prepare(
          `SELECT count(*) AS n, min(created_at) AS oldest FROM comments WHERE status = 'pending'`,
        ),
        // A booked departure that never happened, and that nothing replaced since.
        db.prepare(
          `SELECT DISTINCT s.bilan_id FROM newsletter_sends s
             JOIN bilans b ON b.id = s.bilan_id
            WHERE s.status = 'failed'
              AND NOT EXISTS (SELECT 1 FROM newsletter_sends o
                               WHERE o.bilan_id = s.bilan_id AND o.status <> 'failed')
            ORDER BY s.bilan_id DESC`,
        ),
        db.prepare(
          `SELECT b.id, EXISTS (SELECT 1 FROM newsletter_sends s
                                 WHERE s.bilan_id = b.id AND s.status <> 'failed') AS handled
             FROM bilans b WHERE b.status = 'published' ORDER BY b.id DESC LIMIT 1`,
        ),
        db.prepare(`SELECT count(*) AS n FROM newsletter_subscribers WHERE status = 'subscribed'`),
        ...kpiQueries(db, WINDOWS[period]),
      ]);

    const missedMonths = missed.results.map((row) => String(row.bilan_id));
    const month = latest.results[0];
    const toSend = month && !month.handled ? String(month.id) : undefined;
    const byDate = new Map(views.results.map((row) => [String(row.date), Number(row.n)]));

    return json({
      period,
      todo: {
        missed: missedMonths,
        comments: {
          count: Number(comments.results[0]?.n ?? 0),
          oldest: comments.results[0]?.oldest ?? null,
        },
        mail:
          toSend && !missedMonths.includes(toSend)
            ? { bilanId: toSend, subscribers: Number(subscribers.results[0]?.n ?? 0) }
            : null,
        months: months.results.map((row) => ({ id: row.id, updatedAt: row.updated_at })),
        sections: articles.results.flatMap(draftSections),
      },
      kpis: KPIS.map((key, index) => {
        const current = Number(counts[index * 2]?.results[0]?.n ?? 0);
        const previous = Number(counts[index * 2 + 1]?.results[0]?.n ?? 0);
        return { key, value: current, deltaPct: deltaPct(current, previous) };
      }),
      leaderboard: leaderboard.results.map((row) => ({
        id: String(row.id),
        kind: String(row.kind),
        title: String(row.title),
        views: Number(row.views),
      })),
      series: (period === '12m' ? lastMonths(12) : lastDays(WINDOWS[period])).map((date) => ({
        date,
        views: byDate.get(date) ?? 0,
      })),
    });
  } catch {
    return dbUnavailable();
  }
};

/** Views per day, or per month over a year, keyed like `lastDays`/`lastMonths`. */
function viewsBy(db: D1Database, period: Period): D1PreparedStatement {
  const monthly = period === '12m';
  return db
    .prepare(
      `SELECT strftime(?, viewed_at) AS date, count(*) AS n
         FROM view_hits
        WHERE viewed_at >= date('now', ?)
        GROUP BY date`,
    )
    .bind(monthly ? '%Y-%m' : '%Y-%m-%d', monthly ? '-12 months' : `-${WINDOWS[period]} days`);
}

/** One entry per section still in draft; an article with nothing written yet has one. */
function draftSections(row: Row) {
  const states = rowToSectionStates(row);
  const drafts = (['critique', 'opinion', 'resume'] as const).filter(
    (kind) => states[kind] === 'draft',
  );
  if (drafts.length === 0 && row.status === 'draft') drafts.push('critique');
  return drafts.map((section) => ({
    id: row.id,
    title: row.title,
    section,
    updatedAt: row.updated_at,
  }));
}

const KPIS = ['views', 'likes', 'comments', 'shares'] as const;

/** Two counts per card, in the order of `KPIS`: this window, then the one before. */
function kpiQueries(db: D1Database, days: number): D1PreparedStatement[] {
  const sources = [
    ['view_hits', 'viewed_at', ''],
    ['likes', 'created_at', ''],
    ['comments', 'created_at', "AND status = 'approved'"],
    ['share_hits', 'created_at', ''],
  ];
  return sources.flatMap(([table, column, extra]) => [
    db
      .prepare(`SELECT count(*) AS n FROM ${table} WHERE ${column} >= datetime('now', ?) ${extra}`)
      .bind(`-${days} days`),
    db
      .prepare(
        `SELECT count(*) AS n FROM ${table}
          WHERE ${column} >= datetime('now', ?) AND ${column} < datetime('now', ?) ${extra}`,
      )
      .bind(`-${days * 2} days`, `-${days} days`),
  ]);
}

export const onRequest = getOnly(onRequestGet);
