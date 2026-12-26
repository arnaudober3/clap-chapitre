/**
 * Which medium the menu should look selected on, when the URL alone cannot say.
 *
 * On `/article/:id` no menu entry matches. The page that has the avis says which
 * medium it is, and the header listens — rather than fetching: it is mounted on
 * every page of the site, and a request behind every navigation is a lot to pay
 * for underlining a word.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Medium } from '../../../shared/content';

interface ActiveMediumValue {
  medium?: Medium;
  setMedium(medium: Medium | undefined): void;
}

const ActiveMediumContext = createContext<ActiveMediumValue>({
  medium: undefined,
  setMedium: () => {},
});

export function ActiveMediumProvider({ children }: { children: ReactNode }) {
  const [medium, setMedium] = useState<Medium>();
  const value = useMemo(() => ({ medium, setMedium }), [medium]);
  return <ActiveMediumContext.Provider value={value}>{children}</ActiveMediumContext.Provider>;
}

/** Read by the header alone. */
export function useActiveMedium(): Medium | undefined {
  return useContext(ActiveMediumContext).medium;
}

/**
 * Publish the medium of whatever the page is showing, and clear it on the way
 * out — otherwise leaving an avis for a standalone page would leave the menu
 * pointing at the medium of the avis before it.
 */
export function useSetActiveMedium(medium: Medium | undefined): void {
  const { setMedium } = useContext(ActiveMediumContext);
  useEffect(() => {
    setMedium(medium);
    return () => setMedium(undefined);
  }, [medium, setMedium]);
}
