import type { ReactNode } from 'react';
import styles from './site.module.css';

export interface CardGridProps {
  children: ReactNode;
  /**
   * 4 for a feed, 3 for a short selection — which turns into rows on a phone,
   * where a feed keeps two columns.
   */
  columns?: 3 | 4;
  /** Plays the page's entrance. Off for a grid whose page already does. */
  enter?: boolean;
  'data-testid'?: string;
}

/** The grid the poster cards sit in. */
export default function CardGrid({
  children,
  columns = 4,
  enter = false,
  'data-testid': testId = 'card-grid',
}: CardGridProps) {
  const names = [styles.grid, columns === 3 ? styles.three : '', enter ? styles.enter : ''];
  return (
    <div className={names.filter(Boolean).join(' ')} data-testid={testId}>
      {children}
    </div>
  );
}
