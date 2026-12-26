/**
 * GET  /api/admin/bilans → 200 { items, next }
 * POST /api/admin/bilans → 201 { id } | 409
 *
 * Every month, drafts included, newest first — twelve a year, so there is nothing
 * to paginate. Each comes with the covers of its selection, in order, and where
 * its e-mail stands. `next` is the month that can be started, or null.
 *
 * Behind the admin JWT.
 */
import { requireAdminDb } from '../../../_lib/admin';
import { nextBilanMonth } from '../../../_lib/bilan-month';
import { mailOf, mailRows } from '../../../_lib/bilan-mail';
import { insertBilan, mediaOf, selection } from '../../../_lib/bilan-write';
import { BodyError, MalformedBody, readJson } from '../../../_lib/body';
import {
  badRequest,
  conflict,
  created,
  dbUnavailable,
  json,
  route,
  unprocessable,
} from '../../../_lib/http';
import { readBilanInput } from '../../../_lib/inputs';
import { now, publication } from '../../../_lib/write';
import { rowToBilan } from '../../../_lib/rows';
import type { Handler } from '../../../types';

const BILAN_COLUMNS =
  'id, year, month, month_label, title, mood, status, published_at, updated_at, views, likes';

/** The covers a row has room for. */
const COVERS_SHOWN = 5;

export const onRequestGet: Handler = async ({ request, env }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  try {
    const [rows, covers, mail] = await db.batch([
      db.prepare(`SELECT ${BILAN_COLUMNS} FROM bilans ORDER BY id DESC`),
      db
        .prepare(
          `SELECT ba.bilan_id, a.cover
             FROM bilan_avis ba
             JOIN articles a ON a.id = ba.article_id
            WHERE ba.position < ?
            ORDER BY ba.bilan_id, ba.position`,
        )
        .bind(COVERS_SHOWN),
      mailRows(db),
    ]);

    return json({
      items: rows.results.map((row) => ({
        ...rowToBilan(row),
        covers: covers.results.filter((entry) => entry.bilan_id === row.id).map((entry) => entry.cover),
        mail: mailOf(mail.results, String(row.id)),
      })),
      next: await nextBilanMonth(db),
    });
  } catch {
    return dbUnavailable();
  }
};

/**
 * Creates a month. Unlike an avis, the id is not derived — it *is* the month,
 * 'AAAA-MM', and it comes from the form. So a second bilan for the same month is
 * a 409 rather than a silently suffixed id: two "juillet 2026" would be a
 * mistake, not a legitimate pair.
 */
export const onRequestPost: Handler = async ({ request, env }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  let input: ReturnType<typeof readBilanInput>;
  try {
    input = readBilanInput(await readJson(request));
  } catch (error) {
    if (error instanceof BodyError) return unprocessable(error.field);
    if (error instanceof MalformedBody) return badRequest('corps');
    throw error;
  }

  try {
    const clash = await db.prepare('SELECT 1 AS taken FROM bilans WHERE id = ?').bind(input.id).first();
    if (clash) return conflict('Les coups de cœur de ce mois existent déjà.');

    const media = await mediaOf(db, input.avis);
    if (media.size !== input.avis.length) return unprocessable('avis');

    const stamp = now();
    await db.batch([
      insertBilan(db, input, publication(input.status), stamp),
      ...selection(db, input.id, input.avis, media),
    ]);

    return created({ id: input.id });
  } catch {
    return dbUnavailable();
  }
};

export const onRequest = route({ GET: onRequestGet, POST: onRequestPost });
