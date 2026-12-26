import { Link } from 'react-router-dom';
import type { BilanCrumb } from '../../api/content';
import { SiteIcon, usePopover } from '../../components/ui';
import site from '../../components/ui/site.module.css';
import styles from './BilanCulturel.module.css';

/** 'Juillet 2026', from a month or from anything that carries one. */
export function monthTitle(month: Pick<BilanCrumb, 'monthLabel' | 'year'>): string {
  return `${month.monthLabel} ${month.year}`;
}

/** The months grouped by year, both newest first. */
function byYear(months: BilanCrumb[]): Array<{ year: number; months: BilanCrumb[] }> {
  const sorted = [...months].sort((a, b) => b.id.localeCompare(a.id));
  const years: Array<{ year: number; months: BilanCrumb[] }> = [];
  for (const month of sorted) {
    const last = years[years.length - 1];
    if (last?.year === month.year) last.months.push(month);
    else years.push({ year: month.year, months: [month] });
  }
  return years;
}

/**
 * The month on screen, as a button that opens every other one. Real links: each
 * month has its address, `?mois=AAAA-MM`.
 */
export default function MonthPicker({
  active,
  months,
}: {
  active: BilanCrumb;
  months: BilanCrumb[];
}) {
  const { open, setOpen, rootRef, triggerRef } = usePopover();
  const title = monthTitle(active);

  return (
    <div className={`${site.pop} ${styles.picker}`} ref={rootRef} data-testid="month-picker">
      <button
        type="button"
        ref={triggerRef}
        className={`${site.btn} ${site.btnLine}`}
        aria-expanded={open}
        aria-label={`Choisir un mois, ${title}`}
        onClick={() => setOpen((value) => !value)}
      >
        {title}
        <SiteIcon name="chevron" size={20} />
      </button>
      {open && (
        <div className={`${site.panel} ${styles.years}`} data-testid="month-panel">
          {byYear(months).map((group) => (
            <section key={group.year}>
              <h2 className={`${site.small} ${site.med}`}>{group.year}</h2>
              <div className={styles.months}>
                {group.months.map((month) => (
                  <Link
                    key={month.id}
                    to={`/coups-de-coeur?mois=${month.id}`}
                    className={site.panelEntry}
                    aria-current={month.id === active.id ? 'true' : undefined}
                    onClick={() => {
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                  >
                    {month.monthLabel}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
