/**
 * PUT /api/admin/newsletter/breves/:bilanId → 200 { breves } | 404 | 409 | 422
 *
 * Replaces the whole ordered list of a month's brèves and answers it as stored,
 * ids included. Only a published month has an e-mail to compose, and once that
 * e-mail has left there is nothing to edit any more.
 *
 * Behind the admin JWT.
 */
import { requireAdminDb } from '../../../../_lib/admin';
import { BodyError, MalformedBody, readJson } from '../../../../_lib/body';
import { breveRows, replaceBreves, rowToBreve, withIds } from '../../../../_lib/breves';
import { requireBucket } from '../../../../_lib/env';
import {
  badRequest,
  conflict,
  dbUnavailable,
  json,
  notFound,
  route,
  unprocessable,
} from '../../../../_lib/http';
import { BREVES_MAX_BYTES, readBrevesInput, type BreveInput } from '../../../../_lib/inputs';
import { forget } from '../../../../_lib/media';
import type { Handler } from '../../../../types';

export const onRequestPut: Handler = async ({ request, env, params }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const bilanId = typeof params?.bilanId === 'string' ? params.bilanId : '';
  if (!bilanId) return notFound();

  let input: BreveInput[];
  try {
    input = readBrevesInput(await readJson(request, BREVES_MAX_BYTES));
  } catch (error) {
    if (error instanceof BodyError) return unprocessable(error.field);
    if (error instanceof MalformedBody) return badRequest('corps');
    throw error;
  }

  try {
    const [bilan, sent, stored] = await db.batch([
      db.prepare(`SELECT 1 AS found FROM bilans WHERE id = ? AND status = 'published'`).bind(bilanId),
      db
        .prepare(`SELECT 1 AS found FROM newsletter_sends WHERE bilan_id = ? AND status = 'sent'`)
        .bind(bilanId),
      breveRows(db, bilanId),
    ]);
    if (!bilan.results.length) return notFound();
    if (sent.results.length) return conflict('Cette édition a déjà été envoyée.');

    const existing = stored.results.map(rowToBreve);
    const breves = withIds(bilanId, input, existing);
    await db.batch(replaceBreves(db, bilanId, breves));

    // `forget` looks at what is stored now: a cover still in the list stays.
    try {
      const bucket = requireBucket(env);
      for (const { cover } of existing) await forget(db, bucket, cover, '');
    } catch {
      /* no bucket configured — see `forget` */
    }

    return json({ breves });
  } catch {
    return dbUnavailable();
  }
};

export const onRequest = route({ PUT: onRequestPut });
