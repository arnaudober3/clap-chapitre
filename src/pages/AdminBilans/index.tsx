import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAdminBilans, type AdminBilanItem } from '../../api/admin';
import { onContentChanged } from '../../api/adminEvents';
import { Cover, FailedNote, Loading, SiteIcon, Skeleton } from '../../components/ui';
import { frNumber, monthName } from '../../format';
import { instantDay } from '../../newsletter';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';

/** Newest year first, each with its months in the order they came. */
function byYear(items: AdminBilanItem[]): Array<[number, AdminBilanItem[]]> {
  const years = new Map<number, AdminBilanItem[]>();
  for (const item of items) years.set(item.year, [...(years.get(item.year) ?? []), item]);
  return [...years];
}

export default function AdminBilansPage() {
  const { data, status, reload } = useAdminBilans();
  useEffect(() => onContentChanged(reload), [reload]);
  const next = data?.next;

  return (
    <div className={site.enter} data-testid="admin-bilans-page">
      <div className={admin.phead}>
        <h1 className={`${site.h1} ${site.mid}`}>Coups de cœur</h1>
        {next && (
          <Link to="/admin/coups-de-coeur/nouveau" className={site.btn}>
            <SiteIcon name="plus" size={20} />
            Préparer {monthName(next.month).toLowerCase()} {next.year}
          </Link>
        )}
      </div>

      {status === 'error' ? (
        <FailedNote text="Les mois n’ont pas pu se charger." onRetry={reload} />
      ) : !data ? (
        <Loading className={`${admin.lines} ${admin.months}`}>
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className={`${admin.tr} ${admin.ghost} ${admin.ghostMonth}`}>
              <Skeleton width="90px" height={18} />
              <Skeleton width="120px" height={50} />
              <div className={admin.hide}>
                <Skeleton width="130px" height={13} />
              </div>
            </div>
          ))}
        </Loading>
      ) : data.items.length === 0 ? (
        <div className={site.note}>
          <p className={site.lead}>Aucun mois publié pour l’instant.</p>
        </div>
      ) : (
        byYear(data.items).map(([year, months], index) => (
          <section key={year} className={admin.year}>
            <h2 className={site.h2}>{year}</h2>
            <div className={`${admin.table} ${admin.months}`}>
              {index === 0 && (
                <div className={`${admin.thead} ${site.small}`} aria-hidden="true">
                  <span>Mois</span>
                  <span>Choix</span>
                  <span>Courrier</span>
                  <span className={admin.right}>Vues</span>
                  <span className={admin.right}>J’aime</span>
                </div>
              )}
              <div className={admin.lines}>
                {months.map((month) => (
                  <MonthRow key={month.id} month={month} />
                ))}
              </div>
            </div>
          </section>
        ))
      )}
    </div>
  );
}

function MonthRow({ month }: { month: AdminBilanItem }) {
  const live = month.status === 'published';
  return (
    <Link to={`/admin/coups-de-coeur/${month.id}`} className={admin.tr} data-testid="bilan-row">
      <span className={admin.ttl}>{month.monthLabel}</span>
      <span className={admin.stack}>
        {month.covers.map((cover, index) => (
          <Cover key={index} cover={cover} />
        ))}
      </span>
      <span className={site.small}>
        <MailState month={month} />
      </span>
      <span className={live ? admin.num : `${admin.num} ${admin.hide}`}>
        {live && (
          <>
            {frNumber(month.views)}
            <span className={admin.k}>&nbsp;{month.views === 1 ? 'vue' : 'vues'}</span>
          </>
        )}
      </span>
      <span className={`${admin.num} ${admin.hide}`}>{live && frNumber(month.likes)}</span>
    </Link>
  );
}

function MailState({ month }: { month: AdminBilanItem }) {
  const { mail } = month;
  if (mail && 'sentAt' in mail) {
    return (
      <>
        <span className={admin.k}>Envoyé le</span>
        {instantDay(mail.sentAt)}
      </>
    );
  }
  if (month.status === 'draft') return <span className={admin.pill}>Brouillon</span>;
  if (mail) return <>Départ le {instantDay(mail.scheduledAt)}</>;
  return <span className={admin.pill}>À envoyer</span>;
}
