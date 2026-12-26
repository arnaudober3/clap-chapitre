/**
 * The heart of an avis.
 *
 * Two pieces of state that have to agree: the count, which is the server's, and
 * whether *this* visitor is in it, which the server also knows — it dedupes on a
 * hashed address. The hook hydrates "liked" by checking the server on mount.
 *
 * A press shows at once and is taken back if the request fails, with `failed`
 * for the page to say so: a heart that lies is worse than one that waits, but
 * one that owns up is better than both.
 *
 * The final count is the response's, not the local guess. The endpoint
 * recomputes it from the `likes` table on every toggle, so a second click, a
 * stale tab or a retry all converge on the same number instead of drifting one
 * apart each time.
 */
import { useEffect, useRef, useState } from 'react';
import { toggleLike } from './mutations';

export interface Like {
  likes: number;
  liked: boolean;
  pending: boolean;
  /** The last press did not register, and was taken back. */
  failed: boolean;
  toggle(): void;
}

export function useLike(
  targetType: 'article' | 'bilan' | 'comment',
  targetId: string,
  initial: number,
): Like {
  const [likes, setLikes] = useState(initial);
  const [liked, setLiked] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  // A press made before the hydration answers is the newer truth.
  const touched = useRef(false);

  useEffect(() => {
    if (!targetId) return;
    // Check the server on mount to hydrate the initial liked state.
    void fetch(`/api/likes?targetType=${encodeURIComponent(targetType)}&targetId=${encodeURIComponent(targetId)}`)
      .then((res) => res.json() as Promise<{ liked: boolean }>)
      .then((data) => {
        if (!touched.current) setLiked(data.liked);
      })
      .catch(() => {
        // If the check fails, leave liked as false — better than a stale UI.
      });
  }, [targetType, targetId]);

  // The page can open on the count its card carried, before the server's arrives.
  useEffect(() => {
    if (!touched.current) setLikes(initial);
  }, [initial]);

  function toggle() {
    // Guarded rather than queued: a double click is one intent, and letting the
    // second request race the first would show whichever answered last.
    if (pending || !targetId) return;
    touched.current = true;
    setPending(true);
    setFailed(false);
    setLiked(!liked);
    setLikes(Math.max(0, likes + (liked ? -1 : 1)));
    void toggleLike(targetType, targetId)
      .then((result) => {
        setLikes(result.likes);
        setLiked(result.liked);
      })
      .catch(() => {
        setLikes(likes);
        setLiked(liked);
        setFailed(true);
      })
      .finally(() => setPending(false));
  }

  return { likes, liked, pending, failed, toggle };
}
