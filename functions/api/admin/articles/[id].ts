/**
 * GET    /api/admin/articles/:id → 200 { article } | 404
 * PUT    /api/admin/articles/:id → 200 { id }      | 404
 * DELETE /api/admin/articles/:id → 204             | 404
 *
 * One avis for the editor, draft or published — which is the whole reason this
 * exists next to the public `/api/articles/:id`: that one refuses anything
 * unpublished, and the editor's form is precisely where a draft is opened.
 *
 * Behind the admin JWT.
 */
import { requireAdminDb } from '../../../_lib/admin';
import { hasMissingRelated, updateArticle } from '../../../_lib/article-write';
import { BodyError, MalformedBody, readJson } from '../../../_lib/body';
import { requireBucket, testSendsEnabled } from '../../../_lib/env';
import {
  badRequest,
  dbUnavailable,
  json,
  noContent,
  notFound,
  route,
  unprocessable,
} from '../../../_lib/http';
import { ARTICLE_MAX_BYTES, readArticleInput } from '../../../_lib/inputs';
import { forget } from '../../../_lib/media';
import { rowToArticle, type Row } from '../../../_lib/rows';
import {
  critiqueStatus,
  datesBefore,
  publishSections,
  rowToAdminSection,
  sectionDates,
  type ExistingArticle,
} from '../../../_lib/sections';
import { changes, now } from '../../../_lib/write';
import { ARTICLE_COLUMNS_FULL } from '../../../_lib/articles';
import type { Handler } from '../../../types';

export const onRequestGet: Handler = async ({ request, env, params }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const id = typeof params?.id === 'string' ? params.id : '';
  if (!id) return notFound();

  try {
    const row = await db
      .prepare(`SELECT ${ARTICLE_COLUMNS_FULL}, a.critique_held FROM articles a WHERE a.id = ?`)
      .bind(id)
      .first();

    if (!row) return notFound();

    // Which sections were already mailed out, and when — the editor shows the date
    // instead of the checkbox. A section never sent has no key.
    const announced = await db
      .prepare('SELECT kind, sent_at FROM article_announcements WHERE article_id = ?')
      .bind(id)
      .all<{ kind: string; sent_at: string }>();

    const sections = await db
      .prepare('SELECT kind, status, excerpt, body FROM article_sections WHERE article_id = ? ORDER BY kind')
      .bind(id)
      .all();

    // "À lire ensuite", titled: the form shows them. Drafts included — its PUT
    // replaces the list, so what is missing here would be erased on the next save.
    const related = await db
      .prepare(
        `SELECT ar.related_id AS id, ar.note, a.title, a.cover
           FROM article_related ar
           JOIN articles a ON a.id = ar.related_id
          WHERE ar.article_id = ?
          ORDER BY ar.position`,
      )
      .bind(id)
      .all<{ id: string; note: string; title: string; cover: string }>();

    return json({
      article: rowToArticle(row as Row),
      related: related.results,
      critiqueStatus: critiqueStatus(row as Row),
      sections: sections.results.map(rowToAdminSection),
      announcedAt: Object.fromEntries(announced.results.map((row) => [row.kind, row.sent_at])),
      // Whether the "Envoyer un test" field shows — local and Preview only.
      testSends: testSendsEnabled(env),
    });
  } catch {
    return dbUnavailable();
  }
};

/**
 * Replaces an avis wholesale — every column the form owns, plus its related
 * links. A PUT rather than a PATCH because the form always holds the complete
 * avis: sending a partial one would make "the editor cleared this field" and
 * "the editor did not touch this field" the same request.
 *
 * The current row is read first for two things it alone knows: the existing
 * `published_at`, so re-saving a live avis does not restamp it, and the previous
 * cover, so a replaced image can be swept up.
 */
export const onRequestPut: Handler = async ({ request, env, params }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const id = typeof params?.id === 'string' ? params.id : '';
  if (!id) return notFound();

  let input: ReturnType<typeof readArticleInput>;
  try {
    input = readArticleInput(await readJson(request, ARTICLE_MAX_BYTES));
  } catch (error) {
    if (error instanceof BodyError) return unprocessable(error.field);
    if (error instanceof MalformedBody) return badRequest('corps');
    throw error;
  }

  try {
    const existing = await db
      .prepare('SELECT published_at, critique_held, cover FROM articles WHERE id = ?')
      .bind(id)
      .first<ExistingArticle & { cover: string }>();
    if (!existing) return notFound();

    if (await hasMissingRelated(db, id, input)) return unprocessable('related');

    const previous = await db
      .prepare('SELECT kind, published_at FROM article_sections WHERE article_id = ?')
      .bind(id)
      .all();
    const dates = sectionDates(previous.results);
    const publication = publishSections(input, existing, dates);

    await db.batch(updateArticle(db, id, input, publication, now()));

    // After the write, and never in its way: an image nobody points at is a
    // fraction of a cent, a failed save is the editor's work.
    try {
      await forget(db, requireBucket(env), existing.cover, input.cover);
    } catch {
      /* no bucket configured, or R2 refused — see `forget` */
    }

    return json({ id, dates: datesBefore(existing, dates) });
  } catch {
    return dbUnavailable();
  }
};

/**
 * Removes an avis. `bilan_avis` and `article_related` cascade, so a month that
 * featured it simply loses that card rather than breaking.
 *
 * The comments do not cascade — `comments.target_id` carries no foreign key,
 * since it points at two tables — so the thread is cleared explicitly. Missing
 * that would leave rows nothing can ever reach or delete.
 */
export const onRequestDelete: Handler = async ({ request, env, params }) => {
  const check = await requireAdminDb(request, env);
  if (check instanceof Response) return check;
  const { db } = check;

  const id = typeof params?.id === 'string' ? params.id : '';
  if (!id) return notFound();

  try {
    const existing = await db
      .prepare('SELECT cover FROM articles WHERE id = ?')
      .bind(id)
      .first<{ cover: string }>();
    if (!existing) return notFound();

    const [removal] = await db.batch([
      db.prepare('DELETE FROM articles WHERE id = ?').bind(id),
      db
        .prepare("DELETE FROM comments WHERE target_type = 'article' AND target_id = ?")
        .bind(id),
      db.prepare("DELETE FROM likes WHERE target_type = 'article' AND target_id = ?").bind(id),
    ]);

    // The row was there a moment ago; if nothing changed, something else removed
    // it in between, and 404 is the honest answer.
    if (changes(removal?.meta ?? {}) === 0) return notFound();

    try {
      await forget(db, requireBucket(env), existing.cover, '');
    } catch {
      /* see above */
    }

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
