/**
 * POST /api/admin/newsletter/announce-test/:articleId { section, email }
 *   → 200 { sent: true } | 404 | 422 | 502
 *
 * A proof of one section's e-mail to one private address. Writes nothing: it
 * neither appears in "Derniers envois" nor uses up the section's one real send.
 * It carries the Accroche as last saved. A draft can be proofed too — checking the e-mail before
 * publishing is the point. Same footer caveat as `test/[bilanId].ts`.
 *
 * Local and Preview only: without `NEWSLETTER_TEST_SENDS=1` the route answers
 * 404, as if it did not exist — production has no proof copies.
 *
 * Behind the admin JWT.
 */
import { loadAnnouncement } from '../../../../_lib/announcement';
import { BodyError, MalformedBody, readJson } from '../../../../_lib/body';
import { sendOne } from '../../../../_lib/email';
import { testSendsEnabled } from '../../../../_lib/env';
import { dbUnavailable, json, notFound, postOnly, unprocessable } from '../../../../_lib/http';
import { readAnnounceTestInput } from '../../../../_lib/inputs';
import { requireNewsletterSendContext } from '../../../../_lib/newsletter-context';
import { renderAnnouncementHtml, unsubscribeToken } from '../../../../_lib/newsletter-email';
import type { Handler } from '../../../../types';

export const onRequestPost: Handler = async ({ request, env, params }) => {
  if (!testSendsEnabled(env)) return notFound();

  const ctx = await requireNewsletterSendContext(request, env, params, 'articleId');
  if (ctx instanceof Response) return ctx;
  const { id: articleId, db, apiKey, from, unsubSecret } = ctx;

  let input: ReturnType<typeof readAnnounceTestInput>;
  try {
    input = readAnnounceTestInput(await readJson(request));
  } catch (error) {
    if (error instanceof BodyError) return unprocessable(error.field);
    if (error instanceof MalformedBody) return unprocessable('corps');
    throw error;
  }

  try {
    const siteOrigin = new URL(request.url).origin;
    const announcement = await loadAnnouncement(db, articleId, input.section, siteOrigin, {
      publishedOnly: false,
    });
    if (!announcement) return notFound();
    const token = await unsubscribeToken(input.email, unsubSecret);

    const ok = await sendOne(apiKey, from, {
      to: input.email,
      subject: announcement.subject,
      html: renderAnnouncementHtml(announcement, `${siteOrigin}/desinscription?token=${token}`),
    });
    if (!ok) return json({ error: "L'envoi du test a échoué." }, 502);

    return json({ sent: true });
  } catch {
    return dbUnavailable();
  }
};

export const onRequest = postOnly(onRequestPost);
