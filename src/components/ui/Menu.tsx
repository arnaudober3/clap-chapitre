import type { ReactNode } from 'react';
import SiteIcon from './SiteIcon';
import { usePopover } from './usePopover';
import site from './site.module.css';
import styles from './admin.module.css';

export interface MenuProps<T extends string> {
  label: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange(id: T): void;
  /** Opens towards the left, for a menu at the right edge. */
  end?: boolean;
}

/** A choice among many: the button says the current one, the panel lists them. */
export default function Menu<T extends string>({
  label,
  options,
  value,
  onChange,
  end = false,
}: MenuProps<T>) {
  const { open, setOpen, rootRef, triggerRef } = usePopover();
  const current = options.find((option) => option.id === value)?.label ?? '';

  return (
    <div className={styles.menu} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={`${site.btn} ${site.btnLine} ${styles.menuButton}`}
        aria-label={`${label} : ${current}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {current}
        <SiteIcon name="chevron" size={20} />
      </button>
      {open && (
        <div className={`${site.panel} ${styles.menuPanel} ${end ? styles.menuEnd : ''}`}>
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              className={site.panelEntry}
              aria-current={option.id === value ? 'true' : undefined}
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
                onChange(option.id);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The rarer actions of an editor or a row, behind three dots. Any click inside closes it. */
export function MoreMenu({
  label = 'Autres actions',
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  const { open, setOpen, rootRef, triggerRef } = usePopover();
  return (
    <div className={styles.menu} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={site.icon}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SiteIcon name="more" />
      </button>
      {open && (
        <div
          className={`${site.panel} ${styles.menuPanel} ${styles.menuEnd}`}
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}
