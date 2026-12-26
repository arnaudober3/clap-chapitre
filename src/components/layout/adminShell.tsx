import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import Dialog from '../ui/Dialog';
import site from '../ui/site.module.css';
import styles from '../ui/admin.module.css';

/** How long a toast, and the "Annuler" it may carry, stays. */
export const TOAST_MS = 6000;

export interface ToastOptions {
  undo?: () => void;
  /** Runs once the toast is gone without having been undone. */
  onExpire?: () => void;
}

export interface Question {
  title: string;
  text: string;
  /** The button that goes ahead. */
  ok: string;
  danger?: boolean;
  onOk(): void;
}

/** What the open editor would lose, and how to save it. */
interface Unsaved {
  /** Resolves to false when nothing was saved. */
  save(): Promise<boolean>;
}

interface AdminShell {
  toast(text: string, options?: ToastOptions): void;
  ask(question: Question): void;
  /** Runs `then` at once, or after the editor's answer when there is something to lose. */
  leave(then: () => void): void;
  setUnsaved(unsaved: Unsaved | undefined): void;
}

const NOTHING: AdminShell = {
  toast: () => {},
  ask: () => {},
  leave: (then) => then(),
  setUnsaved: () => {},
};

const Context = createContext<AdminShell>(NOTHING);

/**
 * What outlives a page of the back-office: the toast that says how the last
 * action went, the question asked before one that cannot be undone, and the guard
 * around an unsaved text — against a link, the browser's back button, a closed
 * tab, and a session that ends while writing.
 */
export function AdminShellProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { holdSession } = useAuth();
  const [message, setMessage] = useState<{ id: number; text: string } & ToastOptions>();
  const [question, setQuestion] = useState<Question>();
  const [leaving, setLeaving] = useState<{ then: () => void }>();
  const [saving, setSaving] = useState(false);
  const unsaved = useRef<Unsaved>();

  /* ---- Toast ---- */
  const count = useRef(0);
  const latest = useRef(message);
  latest.current = message;
  const settle = useCallback((undone = false) => {
    const current = latest.current;
    latest.current = undefined;
    setMessage(undefined);
    if (undone) current?.undo?.();
    else current?.onExpire?.();
  }, []);

  const toast = useCallback(
    (text: string, options: ToastOptions = {}) => {
      settle();
      count.current += 1;
      setMessage({ id: count.current, text, ...options });
    },
    [settle],
  );

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => settle(), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [message, settle]);

  // Leaving counts as time running out: what was announced as done is done.
  useEffect(() => {
    const onHide = () => settle();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      settle();
    };
  }, [settle]);

  /* ---- Unsaved text ---- */
  const setUnsaved = useCallback(
    (next: Unsaved | undefined) => {
      unsaved.current = next;
      holdSession(next !== undefined);
    },
    [holdSession],
  );

  const leave = useCallback(
    (then: () => void) => {
      settle();
      if (unsaved.current) setLeaving({ then });
      else then();
    },
    [settle],
  );

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const index = useRef(historyIndex());
  useEffect(() => {
    index.current = historyIndex();
  }, [location]);

  // The browser's own back and forward: the address has already moved when this
  // runs, so it is put back until the question is answered. react-router numbers
  // its history entries, which is what says how far to go.
  useEffect(() => {
    let ignore = 0;
    const onPopState = (event: PopStateEvent) => {
      if (ignore > 0) {
        ignore -= 1;
        event.stopImmediatePropagation();
        return;
      }
      const delta = historyIndex() - index.current;
      if (!unsaved.current || delta === 0) return;
      event.stopImmediatePropagation();
      ignore += 1;
      window.history.go(-delta);
      setLeaving({
        then: () => {
          setUnsaved(undefined);
          window.history.go(delta);
        },
      });
    };
    window.addEventListener('popstate', onPopState, true);
    return () => window.removeEventListener('popstate', onPopState, true);
  }, [setUnsaved]);

  function onLinkClick(event: MouseEvent) {
    if (!unsaved.current || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link || link.target === '_blank' || link.origin !== window.location.origin) return;
    event.preventDefault();
    event.stopPropagation();
    leave(() => navigate(link.pathname + link.search + link.hash));
  }

  async function answerLeave(save: boolean) {
    if (save && unsaved.current) {
      setSaving(true);
      const saved = await unsaved.current.save();
      setSaving(false);
      if (!saved) {
        setLeaving(undefined);
        return;
      }
    }
    setUnsaved(undefined);
    const then = leaving?.then;
    setLeaving(undefined);
    then?.();
  }

  const value = useMemo<AdminShell>(
    () => ({ toast, ask: setQuestion, leave, setUnsaved }),
    [toast, leave, setUnsaved],
  );

  return (
    <Context.Provider value={value}>
      <div className={styles.guard} onClickCapture={onLinkClick}>
        {children}
      </div>

      {message && (
        <div className={styles.toast} role="status" key={message.id}>
          {message.text}
          {message.undo && (
            <button type="button" onClick={() => settle(true)}>
              Annuler
            </button>
          )}
        </div>
      )}

      {question && (
        <Dialog
          title={question.title}
          text={question.text}
          onCancel={() => setQuestion(undefined)}
          actions={
            <>
              <button
                type="button"
                className={`${site.btn} ${site.btnLine}`}
                onClick={() => setQuestion(undefined)}
              >
                Annuler
              </button>
              <button
                type="button"
                className={question.danger ? `${site.btn} ${styles.danger}` : site.btn}
                onClick={() => {
                  setQuestion(undefined);
                  question.onOk();
                }}
              >
                {question.ok}
              </button>
            </>
          }
        />
      )}

      {leaving && (
        <Dialog
          title="Quitter sans enregistrer ?"
          text="Vos dernières modifications seront perdues."
          onCancel={() => setLeaving(undefined)}
          actions={
            <>
              <button
                type="button"
                className={`${site.btn} ${site.btnLine}`}
                disabled={saving}
                onClick={() => setLeaving(undefined)}
              >
                Rester
              </button>
              <button
                type="button"
                className={`${site.btn} ${site.btnLine}`}
                disabled={saving}
                onClick={() => void answerLeave(false)}
              >
                Quitter
              </button>
              <button
                type="button"
                className={site.btn}
                disabled={saving}
                onClick={() => void answerLeave(true)}
              >
                {saving ? 'Enregistrement…' : 'Enregistrer et quitter'}
              </button>
            </>
          }
        />
      )}

      <ExpiredSession onBack={() => void unsaved.current?.save()} />
    </Context.Provider>
  );
}

/** The session ended under an unsaved text: signing in again happens on top of it. */
function ExpiredSession({ onBack }: { onBack: () => void }) {
  const { expired, user, signIn } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  if (!expired || !user) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setPending(true);
    setError(undefined);
    const result = await signIn(user.username, password);
    setPending(false);
    setPassword('');
    if (result.ok) onBack();
    else setError(result.error);
  }

  return (
    <Dialog
      title="Session expirée"
      text="Votre texte est toujours là. Reconnectez-vous pour l’enregistrer."
      actions={
        <button type="submit" form="session-form" className={site.btn} disabled={pending}>
          {pending ? 'Connexion…' : 'Se reconnecter'}
        </button>
      }
    >
      <form id="session-form" className={styles.f} onSubmit={(event) => void submit(event)}>
        <label htmlFor="session-password">Mot de passe</label>
        <input
          id="session-password"
          className={site.field}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error && (
          <p className={site.err} role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

/** react-router's own numbering of the history entries; 0 outside a browser router. */
function historyIndex(): number {
  const state = window.history.state as { idx?: number } | null;
  return state?.idx ?? 0;
}

export function useAdminShell(): AdminShell {
  return useContext(Context);
}

/** Declares the page's unsaved text, for as long as `dirty` holds. */
export function useUnsaved(dirty: boolean, save: () => Promise<boolean>): void {
  const { setUnsaved } = useAdminShell();
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    if (!dirty) return;
    setUnsaved({ save: () => latest.current() });
    return () => setUnsaved(undefined);
  }, [dirty, setUnsaved]);
}
