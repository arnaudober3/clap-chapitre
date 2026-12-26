/**
 * Whether the footer offers the e-mail subscription.
 *
 * It is there on every page but the ones with nothing to follow yet: an error,
 * an empty page, a 404, the unsubscribe page. Only the page knows which of those
 * it is, and the footer is its sibling, so the page says it here — the same
 * upward signal as `activeMedium.tsx`.
 */
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface FollowFormValue {
  hidden: boolean;
  setHidden(hidden: boolean): void;
}

const FollowFormContext = createContext<FollowFormValue>({ hidden: false, setHidden: () => {} });

export function FollowFormProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const value = useMemo(() => ({ hidden, setHidden }), [hidden]);
  return <FollowFormContext.Provider value={value}>{children}</FollowFormContext.Provider>;
}

/** Read by the footer alone. */
export function useFollowFormHidden(): boolean {
  return useContext(FollowFormContext).hidden;
}

/** Hides the form for as long as the caller is on screen. */
export function useHideFollowForm(): void {
  const { setHidden } = useContext(FollowFormContext);
  // Before the paint, or the form would show for a frame and take the page's
  // height with it.
  useLayoutEffect(() => {
    setHidden(true);
    return () => setHidden(false);
  }, [setHidden]);
}
