/**
 * One section of an article, read for its e-mail: its Accroche and its text, as
 * last saved. Shared by the real send and the proof copy, so a proof cannot show
 * something else than what would go out.
 */
import { buildAnnouncement, type Announcement } from './newsletter-email';
import { writtenAccroche } from '../../src/sections';
import type { SectionKind } from '../../shared/content';
import type { D1Database } from '../types';

/**
 * `null` when there is no such section — or, with `publishedOnly`, none online:
 * a held critique must not leave by e-mail when the page does not show it.
 */
export async function loadAnnouncement(
  db: D1Database,
  articleId: string,
  kind: SectionKind,
  siteOrigin: string,
  { publishedOnly }: { publishedOnly: boolean },
): Promise<Announcement | null> {
  const row =
    kind === 'critique'
      ? await db
          .prepare(
            `SELECT id, medium, title, cover, hook, excerpt, body FROM articles
              WHERE id = ?${publishedOnly ? " AND status = 'published' AND critique_held = 0" : ''}`,
          )
          .bind(articleId)
          .first()
      : await db
          .prepare(
            `SELECT a.id, a.medium, a.title, a.cover, NULL AS hook, s.excerpt, s.body
               FROM article_sections s
               JOIN articles a ON a.id = s.article_id
              WHERE s.article_id = ? AND s.kind = ?${publishedOnly ? " AND s.status = 'published'" : ''}`,
          )
          .bind(articleId, kind)
          .first();
  if (!row) return null;

  const title = String(row.title ?? '');
  const body = String(row.body ?? '');
  return buildAnnouncement(
    {
      id: String(row.id),
      kind,
      medium: String(row.medium ?? ''),
      title,
      // A stand-in excerpt is the opening of the text, which follows in full.
      hook: String(row.hook ?? '') || writtenAccroche(String(row.excerpt ?? ''), body, title),
      body,
      cover: String(row.cover ?? ''),
    },
    siteOrigin,
  );
}
