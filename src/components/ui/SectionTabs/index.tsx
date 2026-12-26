import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { SectionKind } from '../../../../shared/content';
import { SECTION_LABEL } from '../../../sections';
import styles from './SectionTabs.module.css';

export interface SectionTabsProps {
  /** The tab list's accessible name. */
  label: string;
  kinds: readonly SectionKind[];
  selected: SectionKind;
  onSelect(kind: SectionKind): void;
  /** Ties each tab to its panel — see `sectionPanelProps`. */
  idPrefix: string;
  /** What follows the label: the editor's state pill. */
  renderState?(kind: SectionKind): ReactNode;
}

/**
 * The Critique / Opinion / Résumé tabs, shared by the article page and its
 * editor. The arrow keys move and select, as the tabs pattern expects; only the
 * selected tab is in the page's tab order.
 */
export default function SectionTabs({
  label,
  kinds,
  selected,
  onSelect,
  idPrefix,
  renderState,
}: SectionTabsProps) {
  const list = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent) {
    const index = kinds.indexOf(selected);
    const target = {
      ArrowRight: (index + 1) % kinds.length,
      ArrowLeft: (index - 1 + kinds.length) % kinds.length,
      Home: 0,
      End: kinds.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onSelect(kinds[target]);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus();
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className={`${styles.tabs} ${renderState ? styles.withState : ''}`}
      onKeyDown={onKeyDown}
    >
      {kinds.map((kind) => {
        const active = kind === selected;
        return (
          <button
            key={kind}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${kind}`}
            aria-selected={active}
            aria-controls={active ? `${idPrefix}-panel` : undefined}
            tabIndex={active ? 0 : -1}
            className={active ? `${styles.tab} ${styles.active}` : styles.tab}
            onClick={() => onSelect(kind)}
          >
            {SECTION_LABEL[kind]}
            {renderState && <span className={styles.state}>{renderState(kind)}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** The one panel the tabs drive: its content changes with the selected section. */
export function sectionPanelProps(idPrefix: string, selected: SectionKind) {
  return {
    role: 'tabpanel',
    id: `${idPrefix}-panel`,
    'aria-labelledby': `${idPrefix}-tab-${selected}`,
  } as const;
}
