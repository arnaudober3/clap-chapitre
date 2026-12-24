import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBilanList, type BilanSummary } from '../../api/content';
import { PageError, PageLoading, SectionHeader } from '../../components/ui';
import { Seo } from '../../seo/Seo';
import { BILAN_ARCHIVES_SEO } from '../../seo/staticCopy';
import { breadcrumbSchema } from '../../seo/schema';
import YearSection from './YearSection';
import styles from './BilanCulturelArchives.module.css';

/**
 * Coups de cœur archives — the index of every monthly bilan, grouped by year:
 * the newest year expanded as a grid of month cards, older years collapsed.
 * Inside the shared Layout's <main>, top to bottom: a "‹ Revenir au dernier
 * bilan" back link, an eyebrow + H1 header, then one YearSection per year.
 *
 * Expand/collapse is local state. An empty archive renders the Salon empty state
 * and omits the back link — there is no last bilan to return to.
 */
export default function BilanCulturelArchivesPage() {
  const { data, status, reload } = useBilanList();
  const months = useMemo(() => data ?? [], [data]);

  // The endpoint returns months newest-first; the grouping is presentation, so
  // it stays here rather than shaping the response.
  const years = useMemo(() => groupByYear(months), [months]);

  // Years whose expand state has been explicitly flipped away from the
  // default (newest year open, others closed) — an empty set is unambiguous,
  // unlike tracking "open years" directly, since the newest year toggled
  // closed-then-open would otherwise collide with "no clicks yet".
  const [toggledYears, setToggledYears] = useState<Set<number>>(() => new Set());
  const newestYear = years[0]?.year;
  const isOpen = (year: number) => {
    const defaultOpen = year === newestYear;
    return toggledYears.has(year) ? !defaultOpen : defaultOpen;
  };

  const toggleYear = (year: number) => {
    setToggledYears((previous) => {
      const next = new Set(previous);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });
  };

  const header = (
    <SectionHeader eyebrow="Coups de cœur" heading="Tous les coups de cœur" headingLevel={1} />
  );
  const seo = (
    <Seo
      title={BILAN_ARCHIVES_SEO.title}
      description={BILAN_ARCHIVES_SEO.description}
      path="/coups-de-coeur/archives"
      jsonLd={breadcrumbSchema([
        { name: 'Accueil', path: '/films' },
        { name: 'Coups de cœur', path: '/coups-de-coeur' },
        { name: 'Archives', path: '/coups-de-coeur/archives' },
      ])}
    />
  );

  if (status === 'loading' || status === 'idle') {
    return (
      <section
        className={styles.page}
        data-testid="bilan-culturel-archives-page"
        data-anim="stagger"
      >
        {seo}
        {header}
        <PageLoading />
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section
        className={styles.page}
        data-testid="bilan-culturel-archives-page"
        data-anim="stagger"
      >
        {seo}
        {header}
        <PageError onRetry={reload} />
      </section>
    );
  }

  if (months.length === 0) {
    return (
      <section
        className={styles.page}
        data-testid="bilan-culturel-archives-page"
        data-anim="stagger"
      >
        {seo}
        {header}
        <p className={styles.empty}>Aucun coup de cœur archivé pour l’instant.</p>
      </section>
    );
  }

  return (
    <section
        className={styles.page}
        data-testid="bilan-culturel-archives-page"
        data-anim="stagger"
      >
      {seo}
      <Link to={`/coups-de-coeur?mois=${months[0].id}`} className={styles.backLink}>
        ‹ Revenir aux derniers coups de cœur
      </Link>
      {header}
      <div className={styles.years}>
        {years.map(({ year, months: yearMonths }) => (
          <YearSection
            key={year}
            year={year}
            months={yearMonths}
            latestId={months[0].id}
            expanded={isOpen(year)}
            onToggle={() => toggleYear(year)}
          />
        ))}
      </div>
    </section>
  );
}

/** Years newest-first, months within a year newest-first. */
function groupByYear(months: BilanSummary[]): Array<{ year: number; months: BilanSummary[] }> {
  const byYear = new Map<number, BilanSummary[]>();
  for (const month of months) {
    const entry = byYear.get(month.year) ?? [];
    entry.push(month);
    byYear.set(month.year, entry);
  }
  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, entries]) => ({
      year,
      months: [...entries].sort((a, b) => b.month - a.month),
    }));
}
