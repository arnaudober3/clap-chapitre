import { accrocheOf } from '../../sections';
import { Link } from 'react-router-dom';
import type { SectionKind, SectionStates } from '../../../shared/content';
import type { AdminArticleItem } from '../../api/admin';
import { MEDIUM_ACCENT, MEDIUM_CHIP_LABEL } from '../../media';
import { frNumber } from '../../format';
import { SECTION_KINDS, SECTION_LABEL, sectionStateLabel } from '../../sections';
import styles from './AdminArticles.module.css';

/** Placeholder for the figures a draft doesn't have yet. */
const EMPTY = '—';

/**
 * Where one section stands. The column head names it on the table; the stacked
 * card has no head, so the cell carries its own label there — and to a screen
 * reader on both.
 */
function SectionCell({
  kind,
  state,
}: {
  kind: SectionKind;
  state: SectionStates[SectionKind];
}) {
  return (
    <span className={styles.sectionCell} data-testid={`section-state-${kind}`}>
      <span className={styles.sectionName}>{SECTION_LABEL[kind]} </span>
      {state === 'empty' ? (
        <span className={styles.sectionEmpty} role="img" aria-label="Vide">
          {EMPTY}
        </span>
      ) : (
        <span className={state === 'draft' ? `${styles.pill} ${styles.pillDraft}` : styles.pill}>
          {sectionStateLabel(kind, state)}
        </span>
      )}
    </span>
  );
}

/**
 * One catalogue entry. A single DOM serves both designs: a dense grid row at lg
 * (8a) and a stacked card below it (8b) — the `sectionsGroup` / `statsGroup`
 * wrappers collapse via `display: contents` on desktop so their children join
 * the row grid directly. The title link is stretched over the whole row, so
 * clicking anywhere opens the editor; the row of an article with nothing online
 * is highlighted, drops its figures, and shows its "Modifié…" line instead of the hook.
 */
export default function ArticleRow({ item }: { item: AdminArticleItem }) {
  const draft = item.status === 'draft';

  return (
    <li
      className={draft ? `${styles.row} ${styles.rowDraft}` : styles.row}
      style={{ ['--row-accent' as string]: MEDIUM_ACCENT[item.medium] }}
      data-testid="admin-article-row"
    >
      <span className={styles.stripe} aria-hidden="true" />

      <span className={styles.titleCell}>
        <Link to={`/admin/articles/${item.id}`} className={styles.rowTitle}>
          {item.title}
        </Link>
        <span className={styles.rowSub}>
          {draft ? item.updatedLabel : accrocheOf(item)}
        </span>
      </span>

      <span className={styles.mediumCell}>
        <span className={styles.chip}>{MEDIUM_CHIP_LABEL[item.medium]}</span>
      </span>

      <span className={styles.sectionsGroup}>
        {SECTION_KINDS.map((kind) => (
          <SectionCell key={kind} kind={kind} state={item.sections[kind]} />
        ))}
      </span>

      <span className={styles.statsGroup}>
        {/* A draft's placeholders stay quiet — the views emphasis would only
            make an em dash shout. */}
        <span
          className={
            draft
              ? `${styles.numberCell} ${styles.cellEmpty}`
              : `${styles.numberCell} ${styles.viewsCell}`
          }
        >
          {draft ? EMPTY : frNumber(item.views)}
          <span className={styles.cellUnit}> vues</span>
        </span>
        <span className={styles.numberCell}>
          <span className={styles.cellUnit} aria-hidden="true">
            ♥{' '}
          </span>
          {draft ? EMPTY : frNumber(item.likes)}
        </span>
        <span className={styles.numberCell}>
          {draft ? EMPTY : frNumber(item.comments)}
          <span className={styles.cellUnit}> comm.</span>
        </span>
      </span>
    </li>
  );
}
