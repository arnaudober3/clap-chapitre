import { forwardRef } from 'react';
import { coverStyle } from '../../api/mutations';
import styles from './site.module.css';

/**
 * A poster of the public site. Decorative: the title is always beside it. An
 * avis without an image gets the monogram's italic "C" on a neutral tile.
 */
const Cover = forwardRef<HTMLSpanElement, { cover: string; className?: string }>(function Cover(
  { cover, className },
  ref,
) {
  const style = coverStyle(cover);
  const names = [styles.cover, style ? '' : styles.coverNone, className ?? ''];
  return (
    <span
      ref={ref}
      className={names.filter(Boolean).join(' ')}
      style={style}
      aria-hidden="true"
      data-testid="cover"
      data-poster=""
    >
      {style ? null : 'C'}
    </span>
  );
});

export default Cover;
