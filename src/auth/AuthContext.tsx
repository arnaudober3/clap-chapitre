import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  checkAuth,
  login as requestLogin,
  logout as clearSession,
  readStoredSession,
  type AuthResult,
  type AuthUser,
} from './auth';
import { setUnauthorizedHandler } from '../api/client';

/**
 * Admin session state for the whole app.
 *
 * The status is resolved *synchronously* on mount from the stored token
 * (`readStoredSession`), so the route guard never flashes the login page for an
 * already-signed-in visitor. A background `checkAuth()` then asks the server —
 * the mock, for now — and downgrades to `anonymous` if the token is rejected.
 *
 * Mounted in `App.tsx` rather than `main.tsx` (where ThemeProvider lives),
 * because routing depends on it: tests render `<App />` and must see the real
 * guard, not a default.
 */
export type AuthStatus = 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  signIn: (username: string, password: string) => Promise<AuthResult>;
  signOut: () => void;
  /** The server refused the session while a page was holding it. */
  expired: boolean;
  /**
   * Keeps the page on screen should the session end: an editor holding an unsaved
   * text would otherwise be swapped for the sign-in page, and the text with it.
   */
  holdSession: (held: boolean) => void;
}

/**
 * Default value so components that read the context outside a provider — the
 * public Header mounted directly in a unit test, say — render as signed out
 * instead of crashing. Real behavior comes from the provider.
 */
const DEFAULT_VALUE: AuthContextValue = {
  status: 'anonymous',
  user: null,
  signIn: async () => ({ ok: false, error: 'Session indisponible.' }),
  signOut: () => {},
  expired: false,
  holdSession: () => {},
};

const AuthContext = createContext<AuthContextValue>(DEFAULT_VALUE);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(readStoredSession);

  // Any admin request answered 401 ends the session here, not just in
  // localStorage: otherwise the shell keeps rendering a signed-in back-office
  // whose every panel quietly fails.
  const held = useRef(false);
  const [expired, setExpired] = useState(false);
  const holdSession = useCallback((next: boolean) => {
    held.current = next;
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => (held.current ? setExpired(true) : setUser(null)));
    return () => setUnauthorizedHandler(undefined);
  }, []);

  // Confirm the optimistic session against the server; drop it if it is stale.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    checkAuth().then((verified) => {
      if (!cancelled && !verified) setUser(null);
    });
    return () => {
      cancelled = true;
    };
    // Runs once per sign-in: re-verifying on every user object would loop.
  }, [user?.username]);

  const signIn = async (username: string, password: string) => {
    const result = await requestLogin(username, password);
    if (result.ok) {
      setUser(result.user);
      setExpired(false);
    } else if (!held.current) {
      setUser(null);
    }
    return result;
  };

  const signOut = () => {
    clearSession();
    setUser(null);
    setExpired(false);
  };

  return (
    <AuthContext.Provider
      value={{
        status: user ? 'authenticated' : 'anonymous',
        user,
        signIn,
        signOut,
        expired,
        holdSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
