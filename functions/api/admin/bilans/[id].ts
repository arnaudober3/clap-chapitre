/**
 * GET    /api/admin/bilans/:id   → 200 { bilan, mail } | 404
 * GET    /api/admin/bilans/next  → 200 { next: { id, year, month } | null }
 * PUT    /api/admin/bilans/:id   → 200 { id, publishedAt, cancelled } | 404
 * DELETE /api/admin/bilans/:id   → 204           | 404
 *
 * One month for the editor, draft or published, with its avis in editorial order
 * — the editor's list is the one it reorders, so it must not be regrouped by
 * medium on the way out.
 *
 * `next` is the odd one: it answers the month a new bilan would cover, which the
 * "nouveau bilan" form needs and which has no row to return — see
 * `_lib/bilan-month.ts`. Null when last month's bilan is already on file.
 *
 * Behind the admin JWT.
 */
import { requireAdminDb } from '../../../_lib/admin';
import { nextBilanMonth } from '../../../_lib/bilan-month';
import { cancelBooking, mailOf, mailRows } from '../../../_lib/bilan-mail';
import { mediaOf, selection, updateBilan } from '../../../_lib/bilan-write';
import { BodyError, MalformedBody, readJson } from '../../../_lib/body';
import {
  badRequest,
  dbUnavailable,
  json,
  noContent,
  notFound,
  route,
  unprocessable,
} from '../../../_lib/http';
import { readBilanInput } from '../../../_lib/inputs';
import { groupCounts, rowToBilan, rowToPublishedArticle, type Row } from '../../../_lib/rows';
import { changes, now, publication } from '../../../_lib/write';
import { ARTICLE_COLUMNS_FULL } from '../../../_lib/articles';
import type { Handler } from '../../../types';

/** The id that means "the month a new bilan would cover". */
const NEXT = 'next';

export const onRequestGet: Handler = async ({ request, env, params }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const id = typeof params?.id === 'string' ? params.id : '';
  if (!id) return notFound();

  try {
    if (id === NEXT) return json({ next: await nextBilanMonth(db) });

    const bilan = await db.prepare('SELECT * FROM bilans WHERE id = ?').bind(id).first();
    if (!bilan) return notFound();

    const [avis, counts, mail] = await db.batch([
      db
        .prepare(
          `SELECT ${ARTICLE_COLUMNS_FULL}
             FROM bilan_avis ba
             JOIN articles a ON a.id = ba.article_id
            WHERE ba.bilan_id = ?
            ORDER BY ba.position`,
        )
        .bind(id),
      db.prepare('SELECT bilan_id, medium, count FROM bilan_counts WHERE bilan_id = ?').bind(id),
      mailRows(db, id),
    ]);

    return json({
      bilan: {
        ...rowToBilan(bilan as Row, groupCounts(counts.results).get(id) ?? {}),
        avis: avis.results.map(rowToPublishedArticle),
      },
      mail: mailOf(mail.results, id),
    });
  } catch {
    return dbUnavailable();
  }
};

/**
 * Replaces a month: its own columns, its ordered selection and its chips — one
 * batch, so the selection and the chips can never end up describing different
 * months' worth of avis. A month saved as a draft loses its booked e-mail.
 *
 * The answer carries what an "Annuler" needs: the publication date found on file
 * and the booking just cancelled, if any.
 *
 * The id in the URL wins over the one in the payload. Letting the body rename a
 * month would turn a save into a move, silently, and `bilans.id` is a primary
 * key that `bilan_avis` points at.
 */
export const onRequestPut: Handler = async ({ request, env, params }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const id = typeof params?.id === 'string' ? params.id : '';
  if (!id || id === NEXT) return notFound();

  let input: ReturnType<typeof readBilanInput>;
  try {
    input = { ...readBilanInput(await readJson(request)), id };
  } catch (error) {
    if (error instanceof BodyError) return unprocessable(error.field);
    if (error instanceof MalformedBody) return badRequest('corps');
    throw error;
  }

  try {
    const existing = await db
      .prepare('SELECT published_at FROM bilans WHERE id = ?')
      .bind(id)
      .first<{ published_at: string | null }>();
    if (!existing) return notFound();

    const media = await mediaOf(db, input.avis);
    if (media.size !== input.avis.length) return unprocessable('avis');

    const offline = input.status === 'draft';
    const booked = offline ? mailOf((await mailRows(db, id).all()).results, id) : null;

    const stamp = now();
    await db.batch([
      updateBilan(
        db,
        input,
        publication(input.status, existing.published_at ?? input.publishedAt),
        stamp,
      ),
      ...selection(db, id, input.avis, media),
      ...(offline ? [cancelBooking(db, id)] : []),
    ]);

    return json({
      id,
      publishedAt: existing.published_at,
      cancelled: booked && 'scheduledAt' in booked ? booked : null,
    });
  } catch {
    return dbUnavailable();
  }
};

/**
 * Removes a month. `bilan_avis` and `bilan_counts` cascade; the avis themselves
 * do not — they are reviews in their own right and stay in the feed. Only the
 * grouping disappears, which is what deleting a bilan means. A booked e-mail goes
 * with it; the history of what was sent stays.
 */
export const onRequestDelete: Handler = async ({ request, env, params }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const id = typeof params?.id === 'string' ? params.id : '';
  if (!id || id === NEXT) return notFound();

  try {
    const [removal] = await db.batch([
      db.prepare('DELETE FROM bilans WHERE id = ?').bind(id),
      // As on an avis: `comments.target_id` carries no foreign key, so the
      // thread has to be cleared by hand or it becomes unreachable rows.
      db.prepare("DELETE FROM comments WHERE target_type = 'bilan' AND target_id = ?").bind(id),
      db.prepare("DELETE FROM likes WHERE target_type = 'bilan' AND target_id = ?").bind(id),
      cancelBooking(db, id),
    ]);

    if (changes(removal?.meta ?? {}) === 0) return notFound();
    return noContent();
  } catch {
    return dbUnavailable();
  }
};

export const onRequest = route({
  GET: onRequestGet,
  PUT: onRequestPut,
  DELETE: onRequestDelete,
});
