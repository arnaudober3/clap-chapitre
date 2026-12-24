/**
 * POST /api/admin/newsletter/announce/:articleId { section }
 *   → 201 { recipientCount, failureCount, sentAt } | 404 | 409 | 422 | 502
 *
 * Mails one section of an article — critique, opinion or résumé — to every
 * subscribed address: its Accroche and its whole text. Never fired by a save:
 * the editor ticks the box and the form calls this *after* the section is stored
 * and published — so a misclick on Publier mails nobody, and a failed send never
 * fails a save.
 *
 * At most once per section, unpublish/republish included. The slot is claimed
 * before anything leaves (`INSERT OR IGNORE` on `article_announcements`'s
 * primary key), so two tabs racing get one send and one 409. Only a send where
 * *nothing* went out gives the slot back, so the editor can retry; a partial
 * one keeps it — re-sending would mail twice everyone who already got it.
 *
 * Behind the admin JWT.
 */
import { loadAnnouncement } from '../../../../_lib/announcement';
import { BodyError, MalformedBody, readJson } from '../../../../_lib/body';
import { sendBatch } from '../../../../_lib/email';
import {
  badRequest,
  conflict,
  created,
  dbUnavailable,
  json,
  notFound,
  postOnly,
  unprocessable,
} from '../../../../_lib/http';
import { readAnnounceInput } from '../../../../_lib/inputs';
import { requireNewsletterSendContext } from '../../../../_lib/newsletter-context';
import { renderAnnouncementHtml, unsubscribeToken } from '../../../../_lib/newsletter-email';
import { changes, now } from '../../../../_lib/write';
import type { SectionKind } from '../../../../../shared/content';
import type { Handler } from '../../../../types';

export const onRequestPost: Handler = async ({ request, env, params }) => {
  const ctx = await requireNewsletterSendContext(request, env, params, 'articleId');
  if (ctx instanceof Response) return ctx;
  const { id: articleId, db, apiKey, from, unsubSecret } = ctx;

  let section: SectionKind;
  try {
    section = readAnnounceInput(await readJson(request)).section;
  } catch (error) {
    if (error instanceof BodyError) return unprocessable(error.field);
    if (error instanceof MalformedBody) return badRequest('corps');
    throw error;
  }

  try {
    const siteOrigin = new URL(request.url).origin;
    const announcement = await loadAnnouncement(db, articleId, section, siteOrigin, {
      publishedOnly: true,
    });
    if (!announcement) return notFound();

    const sentAt = now();

    const claim = await db
      .prepare(
        `INSERT OR IGNORE INTO article_announcements (article_id, kind, subject, title, sent_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(articleId, section, announcement.subject, announcement.title, sentAt)
      .run();
    if (changes(claim.meta ?? {}) === 0) return conflict('Cette section a déjà été envoyée.');

    const subscribers = await db
      .prepare(`SELECT email FROM newsletter_subscribers WHERE status = 'subscribed'`)
      .all<{ email: string }>();

    const messages = await Promise.all(
      subscribers.results.map(async (row) => {
        const token = await unsubscribeToken(row.email, unsubSecret);
        return {
          to: row.email,
          subject: announcement.subject,
          html: renderAnnouncementHtml(announcement, `${siteOrigin}/desinscription?token=${token}`),
        };
      }),
    );

    const { sent, failed } = await sendBatch(apiKey, from, messages);

    if (sent === 0 && failed > 0) {
      await db
        .prepare('DELETE FROM article_announcements WHERE article_id = ? AND kind = ?')
        .bind(articleId, section)
        .run();
      return json({ error: "L'annonce n'a pu être envoyée à personne." }, 502);
    }

    await db
      .prepare(
        `UPDATE article_announcements SET recipient_count = ?, failure_count = ?
          WHERE article_id = ? AND kind = ?`,
      )
      .bind(sent, failed, articleId, section)
      .run();

    return created({ recipientCount: sent, failureCount: failed, sentAt });
  } catch {
    return dbUnavailable();
  }
};

export const onRequest = postOnly(onRequestPost);
