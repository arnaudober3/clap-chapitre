import { useCallback, useRef, useState } from 'react';

export interface Draft {
  /** Something on screen is not stored yet. */
  dirty: boolean;
  /** When the last save landed, for "Enregistré à 14:32". */
  savedAt?: Date;
  /** Anything the editor types or toggles. */
  touch(): void;
  /**
   * Call before sending: the function it returns records the save, and tells
   * whether nothing was typed while it was on its way. What was typed meanwhile
   * is still to be saved, and the form still says so.
   */
  watch(): () => boolean;
}

/** Where an editor's form stands against what is stored. */
export function useDraft(): Draft {
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<Date>();
  const edits = useRef(0);

  const touch = useCallback(() => {
    edits.current += 1;
    setDirty(true);
  }, []);

  const watch = useCallback(() => {
    const sent = edits.current;
    return () => {
      const unchanged = edits.current === sent;
      setSavedAt(new Date());
      if (unchanged) setDirty(false);
      return unchanged;
    };
  }, []);

  return { dirty, savedAt, touch, watch };
}
