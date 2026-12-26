import { useSearchParams } from 'react-router-dom';
import { useBilanList, useBilanView } from '../../api/content';
import { mediaUrl } from '../../api/mutations';
import {
  CardGrid,
  CardSkeletons,
  EmptyNote,
  ErrorNote,
  Loading,
  ReviewCard,
  Skeleton,
} from '../../components/ui';
import { ofMonth } from '../../format';
import { Seo } from '../../seo/Seo';
import { SITE_URL } from '../../seo/constants';
import { breadcrumbSchema } from '../../seo/schema';
import { COUPS_DE_COEUR_DESCRIPTION } from '../../seo/staticCopy';
import type { PublishedBilan } from '../../../shared/content';
import MonthPicker, { monthTitle } from './MonthPicker';
import site from '../../components/ui/site.module.css';
import styles from './BilanCulturel.module.css';

/** Four posters fill a row of four; any other number reads better by three. */
function columnsFor(count: number): 3 | 4 {
  return count > 0 && count % 4 === 0 ? 4 : 3;
}

/**
 * The Coups de cœur page: one month, its mood and its selection. Reads the
 * `mois` query param and asks `/api/bilans/:id` for that month — or for `latest`
 * when the URL names none, which is how the page opens from the menu.
 *
 * An unknown month is a 404 from the endpoint, and it falls back to the newest
 * one rather than showing a dead end: `?mois=` comes from a link that may have
 * aged, and the reader asked for "les coups de cœur", not for that exact month.
 * The empty database, on the other hand, keeps its own empty state — there is
 * nothing to fall back to.
 *
 * The month picker needs every month, which is a second request; it is the only
 * page that needs two.
 */
export default function BilanCulturelPage() {
  const mois = useSearchParams()[0].get('mois');

  const months = useBilanList();
  const requested = useBilanView(mois ?? 'latest');
  // Armed but idle unless the requested month came back 404, at which point it
  // fires for the newest one. A second request only ever happens on a stale link.
  const fallback = useBilanView(requested.notFound ? 'latest' : null);
  const active = requested.notFound ? fallback : requested;

  // While a month is on its way the hook still holds the previous one.
  const bilan = active.status === 'ready' ? active.data?.bilan : undefined;
  const loading = active.status === 'loading' || active.status === 'idle';
  // Its name is known before its content when it was picked from the list.
  const shown = bilan ?? (loading ? months.data?.find((month) => month.id === mois) : undefined);

  return (
    <div data-testid="bilan-culturel-page">
      {bilan ? <MonthSeo bilan={bilan} /> : <PageSeo />}
      <div className={site.pagehead}>
        <h1 className={`${site.h1} ${site.mid}`}>Coups de cœur</h1>
        {shown && <MonthPicker active={shown} months={months.data ?? [shown]} />}
      </div>

      {loading && (
        <Loading>
          <Skeleton height={30} style={{ maxWidth: 480, marginBottom: 44 }} />
          <CardGrid columns={3}>
            <CardSkeletons count={3} medium />
          </CardGrid>
        </Loading>
      )}
      {active.status === 'error' &&
        (active.notFound ? <EmptyNote /> : <ErrorNote onRetry={active.reload} />)}
      {bilan && (
        <>
          {bilan.mood && <p className={`${site.lead} ${styles.mood}`}>{bilan.mood}</p>}
          <CardGrid key={bilan.id} columns={columnsFor(bilan.avis.length)} enter>
            {bilan.avis.map((item) => (
              <ReviewCard key={item.id} item={item} detail="medium" />
            ))}
          </CardGrid>
        </>
      )}
    </div>
  );
}

function PageSeo() {
  return (
    <Seo title="Coups de cœur" description={COUPS_DE_COEUR_DESCRIPTION} path="/coups-de-coeur" />
  );
}

function MonthSeo({ bilan }: { bilan: PublishedBilan }) {
  const title = monthTitle(bilan);
  const path = `/coups-de-coeur?mois=${bilan.id}`;
  const cover = bilan.avis.find((item) => item.cover)?.cover;
  return (
    <Seo
      title={`Coups de cœur — ${title}`}
      description={
        bilan.mood ??
        `Les coups de cœur ${ofMonth(bilan.monthLabel)} ${bilan.year}, par Marie-Zoé sur Clap et chapitre.`
      }
      path={path}
      image={cover ? `${SITE_URL}${mediaUrl(cover)}` : undefined}
      jsonLd={breadcrumbSchema([
        { name: 'Accueil', path: '/' },
        { name: 'Coups de cœur', path: '/coups-de-coeur' },
        { name: title, path },
      ])}
    />
  );
}
