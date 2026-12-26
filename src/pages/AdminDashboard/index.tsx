import { useEffect, useState } from 'react';
import Audience from './Audience';
import TodoList from './TodoList';
import { useAdminDashboard } from '../../api/admin';
import { onCommentsChanged, onContentChanged } from '../../api/adminEvents';
import { FailedNote, Loading, Skeleton } from '../../components/ui';
import { DEFAULT_PERIOD } from '../../content/dashboard';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminDashboard.module.css';

/** What waits, then what was read. */
export default function AdminDashboardPage() {
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const { data, status, reload } = useAdminDashboard(period);

  useEffect(() => onContentChanged(reload), [reload]);
  useEffect(() => onCommentsChanged(reload), [reload]);

  const failed = status === 'error';
  return (
    <div className={site.enter} data-testid="admin-dashboard-page">
      <div className={admin.phead}>
        <h1 className={`${site.h1} ${site.mid}`}>{failed ? 'Accueil' : 'À faire'}</h1>
      </div>
      {failed ? (
        <FailedNote text="La page n’a pas pu se charger." onRetry={reload} />
      ) : data ? (
        <>
          <TodoList todo={data.todo} />
          <Audience data={data} period={period} onPeriod={setPeriod} />
        </>
      ) : (
        <DashboardSkeleton />
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <Loading>
      <div className={admin.lines}>
        {['40%', '30%', '46%'].map((width) => (
          <div key={width} className={styles.todo}>
            <Skeleton width="22px" height={22} />
            <Skeleton width={width} height={18} />
          </div>
        ))}
      </div>
      <section className={admin.sec}>
        <h2 className={site.h2}>Audience</h2>
        <div className={styles.kpis}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index}>
              <Skeleton width="110px" height={44} />
              <Skeleton width="70px" height={15} style={{ marginTop: 10 }} />
            </div>
          ))}
        </div>
        <Skeleton height={180} />
      </section>
    </Loading>
  );
}
