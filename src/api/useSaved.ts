/**
 * The "Enregistré" line: true only while what is on screen is what was stored.
 *
 * The fields stay open during a save, so an edit can land between the request
 * and its answer. The answer is about the text that was sent, not that edit:
 * announcing "Enregistré" then would tell the editor she can leave the page.
 */
import { useCallback, useRef, useState } from 'react';

export interface Saved {
  saved: boolean;
  /** Any edit: the line describes the last save, not this. */
  touch(): void;
  /** Called as a save leaves; the returned check says nothing was edited since. */
  watch(): () => boolean;
  setSaved(value: boolean): void;
}

export function useSaved(): Saved {
  const [saved, setSaved] = useState(false);
  const edits = useRef(0);

  const touch = useCallback(() => {
    edits.current += 1;
    setSaved(false);
  }, []);

  const watch = useCallback(() => {
    const sent = edits.current;
    return () => edits.current === sent;
  }, []);

  return { saved, touch, watch, setSaved };
}
