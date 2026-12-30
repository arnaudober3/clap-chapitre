/**
 * Every write the site performs, in one place.
 *
 * The mirror of `content.ts` and `admin.ts`, which hold every read. Same reason
 * for existing: a page should not build a URL or decide whether a request
 * carries the admin token. Unlike the reads these are plain functions rather
 * than hooks — a write happens on a click, not on a render — and `useMutation`
 * is what wraps them when a screen needs pending and error state.
 *
 * They take and return wire shapes: ISO in, ISO out. No French display string
 * ever travels up, which is the same contract `map.ts` enforces on the way down.
 */
import { apiSend, apiUpload } from './client';
import { notifyContentChanged, notifyCommentsChanged } from './adminEvents';
import type { AdminSection, Breve, Medium, SectionKind } from '../../shared/content';

const ADMIN = { admin: true } as const;

/* -------------------------------------------------------------------------- *
 * Payload shapes
 *
 * Declared here rather than in `shared/content.ts` because they are not the
 * content vocabulary — they are what the *forms* send, which is a smaller and
 * differently-shaped thing than what the API returns. `WireArticle` carries
 * likes, views and a comment count; none of those are the editor's to set.
 * -------------------------------------------------------------------------- */

/** The publication date of each section that is online. */
export type SectionDates = Partial<Record<SectionKind, string>>;

/** What a save answers: the dates it found on file, for an "Annuler". */
export interface SavedArticle {
  id: string;
  dates?: SectionDates;
}

export interface SavedBilan {
  id: string;
  publishedAt?: string | null;
  /** The booked e-mail that taking the month offline cancelled. */
  cancelled?: { subject: string; scheduledAt: string } | null;
}

export interface ArticlePayload {
  title: string;
  medium: Medium;
  excerpt: string;
  /** R2 key, or '' for "no affiche yet". */
  cover: string;
  /** The critique's own state. */
  status: 'draft' | 'published';
  /** The opinion and the résumé — one left out is removed. */
  sections?: AdminSection[];
  hook?: string;
  forThoseWho?: string;
  body?: string;
  genreMeta?: string;
  readingTime?: string;
  pullQuote?: string;
  relatedToTitle?: string;
  relatedToNote?: string;
  related?: Array<{ id: string; note: string }>;
  /** Gives back the dates an unpublication cleared. */
  dates?: SectionDates;
}

export interface BilanPayload {
  /** 'AAAA-MM'. */
  id: string;
  monthLabel: string;
  title: string;
  mood?: string;
  status: 'draft' | 'published';
  /** The selection, in editorial order — the order is the data. */
  avis: string[];
  /** Gives back the date an unpublication cleared. */
  publishedAt?: string;
}

/* -------------------------------------------------------------------------- *
 * Avis
 * -------------------------------------------------------------------------- */

/** Creates an avis. The id is derived from the title server-side. */
export function createArticle(payload: ArticlePayload): Promise<SavedArticle> {
  return apiSend<SavedArticle>('/api/admin/articles', 'POST', payload, ADMIN).then((result) => {
    notifyContentChanged();
    return result;
  });
}

export function updateArticle(id: string, payload: ArticlePayload): Promise<SavedArticle> {
  return apiSend<SavedArticle>(
    `/api/admin/articles/${encodeURIComponent(id)}`,
    'PUT',
    payload,
    ADMIN,
  );
}

export function deleteArticle(id: string): Promise<void> {
  return apiSend<void>(
    `/api/admin/articles/${encodeURIComponent(id)}`,
    'DELETE',
    undefined,
    ADMIN,
  ).then(() => notifyContentChanged());
}

/** Create or replace, depending on whether the form is editing something. */
export function saveArticle(
  id: string | undefined,
  payload: ArticlePayload,
): Promise<SavedArticle> {
  return id ? updateArticle(id, payload) : createArticle(payload);
}

/* -------------------------------------------------------------------------- *
 * Bilans
 * -------------------------------------------------------------------------- */

export function createBilan(payload: BilanPayload): Promise<SavedBilan> {
  return apiSend<SavedBilan>('/api/admin/bilans', 'POST', payload, ADMIN);
}

/** A PUT can flip `status`, so the published count needs the same nudge as a create. */
export function updateBilan(id: string, payload: BilanPayload): Promise<SavedBilan> {
  return apiSend<SavedBilan>(
    `/api/admin/bilans/${encodeURIComponent(id)}`,
    'PUT',
    payload,
    ADMIN,
  );
}

export function deleteBilan(id: string): Promise<void> {
  return apiSend<void>(
    `/api/admin/bilans/${encodeURIComponent(id)}`,
    'DELETE',
    undefined,
    ADMIN,
  );
}

export function saveBilan(id: string | undefined, payload: BilanPayload): Promise<SavedBilan> {
  return id ? updateBilan(id, payload) : createBilan(payload);
}

/* -------------------------------------------------------------------------- *
 * Editorial pages
 *
 * PUT only, and no id: both rows are singletons (`CHECK (id = 1)`), so the
 * endpoints upsert and there is nothing for the client to decide.
 * -------------------------------------------------------------------------- */

export function saveApropos(payload: unknown): Promise<{ ok: true }> {
  return apiSend<{ ok: true }>('/api/admin/pages/apropos', 'PUT', payload, ADMIN);
}

export function saveMeSuivre(payload: unknown): Promise<{ ok: true }> {
  return apiSend<{ ok: true }>('/api/admin/pages/me-suivre', 'PUT', payload, ADMIN);
}

/* -------------------------------------------------------------------------- *
 * Images
 * -------------------------------------------------------------------------- */

/**
 * Uploads a file and answers the key to store. The bytes go up raw with the
 * file's own content type — no multipart envelope for a single file.
 */
export function uploadImage(
  file: Blob,
  kind: 'cover' | 'portrait' = 'cover',
): Promise<{ key: string }> {
  return apiUpload<{ key: string }>(`/api/admin/uploads?kind=${kind}`, file, ADMIN);
}

/**
 * The bytes behind a key. Keys are made from the content, so uploading them again
 * gives the same key back: what an "Annuler" needs once the image has been swept.
 * Undefined when there is no such image; throws when it could not be read.
 */
export async function fetchImage(key: string): Promise<Blob | undefined> {
  const response = await fetch(mediaUrl(key));
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error('Image introuvable.');
  return response.blob();
}

/** The URL a stored key renders at. '' stays '' so a caller can test for it. */
export function mediaUrl(key: string): string {
  return key ? `/api/media/${encodeURIComponent(key)}` : '';
}

/**
 * The inline style that paints a cover, wherever one appears.
 *
 * There are seven of these — the hero, the cards, the grids, the newsletter
 * preview — and they all used to be `style={{ background: item.cover }}`, which
 * worked while a cover *was* a CSS gradient. A key is not a gradient, so every
 * one of them would silently paint nothing. Naming the conversion once is what
 * keeps the eighth from getting it wrong.
 *
 * The framing travels with the URL rather than living in six stylesheets: a
 * cover tile that got `background-image` but not `background-size` would show
 * one corner of the poster, and the next place to render one would have to
 * remember all three properties.
 *
 * `undefined` when there is no image, so the tile's own stylesheet supplies the
 * neutral placeholder instead of this inventing one.
 */
export interface CoverStyle {
  backgroundImage: string;
  backgroundSize: 'cover';
  backgroundPosition: 'center';
}

export function coverStyle(key: string): CoverStyle | undefined {
  const url = mediaUrl(key.trim());
  if (!url) return undefined;
  return {
    backgroundImage: `url(${url})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}

/* -------------------------------------------------------------------------- *
 * Moderation
 * -------------------------------------------------------------------------- */

export function setCommentStatus(
  id: string,
  status: 'approved' | 'pending',
): Promise<{ id: string }> {
  return apiSend<{ id: string }>(
    `/api/admin/comments/${encodeURIComponent(id)}`,
    'PUT',
    { status },
    ADMIN,
  ).then((result) => {
    notifyCommentsChanged();
    return result;
  });
}

export function deleteComment(id: string): Promise<void> {
  return apiSend<void>(
    `/api/admin/comments/${encodeURIComponent(id)}`,
    'DELETE',
    undefined,
    ADMIN,
  ).then(notifyCommentsChanged);
}

export interface CommentReplyResult {
  id: string;
  author: string;
  body: string;
  isAuthor: true;
  likes: number;
}

/**
 * Posts the editor's reply to a root comment. Approved immediately — the
 * author's own voice needs no moderation — so the row comes back whole rather
 * than as a bare `{ queued: true }`, and the thread can render it without a refetch.
 */
export function replyToComment(commentId: string, body: string): Promise<CommentReplyResult> {
  return apiSend<CommentReplyResult>(
    `/api/admin/comments/${encodeURIComponent(commentId)}/reply`,
    'POST',
    { body },
    ADMIN,
  );
}

/* -------------------------------------------------------------------------- *
 * Public writes — no token, and the only two anonymous callers can reach
 * -------------------------------------------------------------------------- */

export interface CommentPayload {
  targetType: 'article' | 'bilan';
  targetId: string;
  author: string;
  body: string;
  parentId?: string;
  /** The honeypot. Always sent, always empty when a human filled the form. */
  trap: string;
  /** When the composer mounted — the server refuses anything faster than 3 s. */
  openedAt: number;
}

/**
 * Posts a comment. Answers `{ queued: true }` and nothing else: the comment is
 * in moderation and there is no row anyone may render yet.
 */
export function postComment(payload: CommentPayload): Promise<{ queued: true }> {
  return apiSend<{ queued: true }>('/api/comments', 'POST', payload);
}

/** Toggles a ♡. Answers the recomputed count and whether this caller is in it. */
export function toggleLike(
  targetType: 'article' | 'bilan' | 'comment',
  targetId: string,
): Promise<{ likes: number; liked: boolean }> {
  return apiSend<{ likes: number; liked: boolean }>('/api/likes', 'POST', {
    targetType,
    targetId,
  });
}

export interface NewsletterSubscribePayload {
  email: string;
  /** The honeypot. Always sent, always empty when a human filled the form. */
  trap: string;
  /** When the form mounted — the server refuses anything faster than 3 s. */
  openedAt: number;
}

/** Subscribes an address. Answers `{ subscribed: true }` and nothing else — same "queued, not the row" rule as `postComment`. */
export function subscribeNewsletter(payload: NewsletterSubscribePayload): Promise<{ subscribed: true }> {
  return apiSend<{ subscribed: true }>('/api/newsletter/subscribe', 'POST', payload);
}

/** Unsubscribes by token — idempotent, so a link clicked twice is still a success. */
export function unsubscribeNewsletter(token: string): Promise<{ unsubscribed: true }> {
  return apiSend<{ unsubscribed: true }>('/api/newsletter/unsubscribe', 'POST', { token });
}

/* -------------------------------------------------------------------------- *
 * Newsletter — admin
 * -------------------------------------------------------------------------- */

/** Sends the edition generated from `bilanId` to every subscribed address. */
export function sendNewsletter(
  bilanId: string,
  subject: string,
): Promise<{ id: string; recipientCount: number; failureCount: number }> {
  return apiSend(`/api/admin/newsletter/send/${encodeURIComponent(bilanId)}`, 'POST', { subject }, ADMIN);
}

/** Sends a proof of the edition to one private address. Not logged as a real send. */
export function sendNewsletterTest(
  bilanId: string,
  subject: string,
  email: string,
): Promise<{ sent: true }> {
  return apiSend(
    `/api/admin/newsletter/test/${encodeURIComponent(bilanId)}`,
    'POST',
    { subject, email },
    ADMIN,
  );
}

/**
 * Mails one published section of an article to every subscriber — at most once
 * per section (a second call is a 409). Called by the editor *after* a save, never by it.
 */
export function announceSection(
  articleId: string,
  section: SectionKind,
): Promise<{ recipientCount: number; failureCount: number; sentAt: string }> {
  return apiSend(
    `/api/admin/newsletter/announce/${encodeURIComponent(articleId)}`,
    'POST',
    { section },
    ADMIN,
  );
}

/** Sends a proof of a section's e-mail to one private address. Writes nothing. */
export function sendAnnouncementTest(
  articleId: string,
  section: SectionKind,
  email: string,
): Promise<{ sent: true }> {
  return apiSend(
    `/api/admin/newsletter/announce-test/${encodeURIComponent(articleId)}`,
    'POST',
    { section, email },
    ADMIN,
  );
}

/** Replaces a month's brèves, and answers them as stored: a new one has no id yet. */
export function saveBreves(
  bilanId: string,
  breves: Array<Omit<Breve, 'id'> & { id?: string }>,
): Promise<{ breves: Breve[] }> {
  return apiSend(
    `/api/admin/newsletter/breves/${encodeURIComponent(bilanId)}`,
    'PUT',
    { breves },
    ADMIN,
  );
}

/** Books a future send — the date/time are Europe/Paris local, converted server-side. */
export function scheduleNewsletter(
  bilanId: string,
  subject: string,
  date: string,
  time: string,
): Promise<{ scheduledAt: string }> {
  return apiSend(
    `/api/admin/newsletter/schedule/${encodeURIComponent(bilanId)}`,
    'POST',
    { subject, date, time },
    ADMIN,
  );
}

/** Cancels a booked send. */
export function cancelNewsletterSchedule(bilanId: string): Promise<void> {
  return apiSend<void>(
    `/api/admin/newsletter/schedule/${encodeURIComponent(bilanId)}`,
    'DELETE',
    undefined,
    ADMIN,
  );
}
