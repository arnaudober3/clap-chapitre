/**
 * Two signals between screens of the back-office. `useApi` caches nothing, so a
 * component that stays on screen — the bar and its badge, a listing whose toast
 * undoes something — learns of a write made elsewhere only through these.
 */

const CONTENT_CHANGED = 'admin:content-changed';
const COMMENTS_CHANGED = 'admin:comments-changed';

/** An article or a month was created, deleted, or put back online. */
export function notifyContentChanged(): void {
  window.dispatchEvent(new Event(CONTENT_CHANGED));
}

/** Returns the unsubscribe function, ready to hand to a `useEffect` cleanup. */
export function onContentChanged(handler: () => void): () => void {
  window.addEventListener(CONTENT_CHANGED, handler);
  return () => window.removeEventListener(CONTENT_CHANGED, handler);
}

/** A comment was published, answered or deleted: the badge in the bar counts them. */
export function notifyCommentsChanged(): void {
  window.dispatchEvent(new Event(COMMENTS_CHANGED));
}

export function onCommentsChanged(handler: () => void): () => void {
  window.addEventListener(COMMENTS_CHANGED, handler);
  return () => window.removeEventListener(COMMENTS_CHANGED, handler);
}
