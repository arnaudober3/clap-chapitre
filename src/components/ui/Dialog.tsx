import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import site from './site.module.css';
import styles from './admin.module.css';

export interface DialogProps {
  title: string;
  text: string;
  /** Closing without choosing. Absent: the dialog must be answered. */
  onCancel?: () => void;
  children?: ReactNode;
  actions: ReactNode;
}

/**
 * A question that holds the page until it is answered. The focus enters on the
 * first field or button — the harmless answer — stays inside, and goes back where
 * it was on closing.
 */
export default function Dialog({ title, text, onCancel, children, actions }: DialogProps) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    const before = document.activeElement;
    focusables(box.current)[0]?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCancel?.();
    }
    if (event.key !== 'Tab') return;
    const all = focusables(box.current);
    const edge = event.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? all[all.length - 1] : all[0])?.focus();
  }

  return createPortal(
    <div className={`${site.shell} ${styles.veil}`} onKeyDown={onKeyDown}>
      <div
        ref={box}
        className={`${styles.dialog} ${site.enter}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
      >
        <h2 className={site.h2} id={`${id}-title`}>
          {/* A question mark never starts a line. */}
          {title.replace(/ (?=[?»])/g, '\u00a0')}
        </h2>
        <p id={`${id}-text`}>{text}</p>
        {children}
        <div className={styles.dialogActions}>{actions}</div>
      </div>
    </div>,
    document.body,
  );
}

function focusables(root: HTMLElement | null): HTMLElement[] {
  return [...(root?.querySelectorAll<HTMLElement>('input, button') ?? [])].filter(
    (element) => !element.hasAttribute('disabled'),
  );
}
