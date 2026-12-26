import type { CSSProperties, ReactNode } from 'react';
import styles from './site.module.css';

/** One grey block standing for a line of text, a title, a button. */
export function Skeleton({
  width = '100%',
  height,
  style,
}: {
  width?: string;
  height?: number;
  style?: CSSProperties;
}) {
  return <div className={styles.sk} style={{ width, height, ...style }} />;
}

/** A poster not there yet. */
export function CoverSkeleton() {
  return <div className={`${styles.cover} ${styles.sk}`} />;
}

/** Deterministic, uneven widths: a column of equal bars reads as a table. */
const TITLE_WIDTHS = ['58%', '81%', '70%', '88%', '64%', '75%', '92%', '67%'];
const TEXT_WIDTHS = ['74%', '87%', '80%', '95%', '71%', '92%', '78%', '84%'];

/** `count` cards in the shape of the ones on their way. Goes inside a grid. */
export function CardSkeletons({ count, medium = false }: { count: number; medium?: boolean }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={styles.card} data-testid="card-skeleton">
          <CoverSkeleton />
          {medium && <Skeleton width="30%" height={13} />}
          <Skeleton width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]} height={22} />
          <Skeleton width={TEXT_WIDTHS[index % TEXT_WIDTHS.length]} height={15} />
        </div>
      ))}
    </>
  );
}

/**
 * Announces the wait once, around a skeleton in the page's own shape. The blocks
 * themselves say nothing to a screen reader.
 */
export function Loading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className} role="status" aria-label="Chargement" data-testid="page-loading">
      {children}
    </div>
  );
}
