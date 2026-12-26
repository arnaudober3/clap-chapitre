import { Link } from 'react-router-dom';
import { Segments } from '../../components/ui';
import {
  COMPARED_WITH,
  KPI_LABEL,
  PERIODS,
  deltaLabel,
  pointLabel,
  shareOf,
} from '../../content/dashboard';
import { frNumber } from '../../format';
import type { DashboardData, Period } from '../../api/admin';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminDashboard.module.css';

export default function Audience({
  data,
  period,
  onPeriod,
}: {
  data: DashboardData;
  period: Period;
  onPeriod: (period: Period) => void;
}) {
  const any = data.kpis.some((kpi) => kpi.value > 0) || data.leaderboard.some((row) => row.views);

  return (
    <section className={admin.sec} data-testid="audience">
      <div className={`${admin.phead} ${styles.head}`}>
        <h2 className={site.h2}>Audience</h2>
        <Segments label="Période" options={PERIODS} value={period} onChange={onPeriod} />
      </div>
      <div>
        <div className={styles.kpis}>
          {data.kpis.map((kpi) => (
            <div key={kpi.key} data-testid="kpi">
              <b>{frNumber(kpi.value)}</b>
              {KPI_LABEL[kpi.key]}
              {any && <i>{deltaLabel(kpi.deltaPct)}</i>}
            </div>
          ))}
        </div>
        <p className={`${site.small} ${styles.than}`}>
          {any
            ? COMPARED_WITH[data.period]
            : 'Les premiers chiffres arriveront avec les premières visites.'}
        </p>
        {any && (
          <div className={styles.duo}>
            <Chart period={data.period} series={data.series} />
            <Ranks rows={data.leaderboard} />
          </div>
        )}
      </div>
    </section>
  );
}

function Chart({ period, series }: Pick<DashboardData, 'period' | 'series'>) {
  const per = period === '12m' ? 'par mois' : 'par jour';
  const total = series.reduce((sum, point) => sum + point.views, 0);
  const best = series.reduce<(typeof series)[number] | undefined>(
    (top, point) => (point.views > (top?.views ?? 0) ? point : top),
    undefined,
  );
  const first = series[0];
  const last = series[series.length - 1];

  return (
    <div className={styles.chart}>
      <h3 className={admin.ttl}>Vues {per}</h3>
      <div
        className={styles.bars}
        role="img"
        aria-label={`Vues ${per}, ${frNumber(total)} au total`}
      >
        {series.map((point) => (
          <div
            key={point.date}
            style={{ height: shareOf(point.views, best?.views ?? 0) }}
            title={`${pointLabel(point.date)} : ${frNumber(point.views)} ${point.views > 1 ? 'vues' : 'vue'}`}
          />
        ))}
      </div>
      <div className={`${styles.axis} ${site.small}`}>
        <span>{first && pointLabel(first.date)}</span>
        {best && (
          <span>
            maximum {frNumber(best.views)}, {pointLabel(best.date)}
          </span>
        )}
        <span>{last && (period === '12m' ? pointLabel(last.date) : 'aujourd’hui')}</span>
      </div>
    </div>
  );
}

/** Since each went online: the running counters, whatever the period above. */
function Ranks({ rows }: { rows: DashboardData['leaderboard'] }) {
  const best = rows[0]?.views ?? 0;
  return (
    <div className={styles.ranks}>
      <h3 className={admin.ttl}>Les plus lus</h3>
      {rows.map((row) => (
        <Link
          key={`${row.kind}-${row.id}`}
          to={
            row.kind === 'bilan' ? `/admin/coups-de-coeur/${row.id}` : `/admin/articles/${row.id}`
          }
          className={styles.rank}
        >
          <span className={`${admin.ttl} ${styles.what}`}>{row.title}</span>
          <span className={admin.num}>{frNumber(row.views)}</span>
          <div className={styles.track}>
            <div style={{ width: shareOf(row.views, best) }} />
          </div>
        </Link>
      ))}
    </div>
  );
}
