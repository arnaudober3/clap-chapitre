import { useSearchParams } from 'react-router-dom';
import { useBilanList, useBilanView } from '../../api/content';
import { mediaUrl } from '../../api/mutations';
import { PageError, PageLoading } from '../../components/ui';
import { ofMonth } from '../../format';
import { Seo } from '../../seo/Seo';
import { SITE_URL } from '../../seo/constants';
import { breadcrumbSchema } from '../../seo/schema';
import MonthSwitcher from './MonthSwitcher';
import MediumSections from './MediumSections';
import CommentThread from './CommentThread';
import styles from './BilanCulturel.module.css';

/**
 * Salon Coups de cœur page. Reads the `mois` query param and asks
 * `/api/bilans/:id` for that month — or for `latest` when the URL names none,
 * which is how the page opens from the nav.
 *
 * An unknown month is a 404 from the endpoint, and it falls back to the newest
 * one rather than showing a dead end: `?mois=` comes from a link that may have
 * aged, and the reader asked for "the bilan", not for that exact month. The
 * empty database, on the other hand, keeps its own empty state — there is
 * nothing to fall back to.
 *
 * The month switcher needs every month, which is a second request; it is the
 * only page that needs both, and the list is small and shared with the archive.
 */
export default function BilanCulturelPage() {
  const [searchParams] = useSearchParams();
  const mois = searchParams.get('mois');

  const months = useBilanList();
  const requested = useBilanView(mois ?? 'latest');
  // Armed but idle unless the requested month came back 404, at which point it
  // fires for the newest one. A second request only ever happens on a stale link.
  const fallback = useBilanView(requested.notFound ? 'latest' : null);
  const active = requested.notFound ? fallback : requested;

  if (active.status === 'loading' || active.status === 'idle') {
    return (
      <section className={styles.page} data-testid="bilan-culturel-page" data-anim="stagger">
        <Seo title="Coups de cœur" path="/coups-de-coeur" />
        <PageLoading />
      </section>
    );
  }

  if (!active.data) {
    return (
      <section className={styles.page} data-testid="bilan-culturel-page" data-anim="stagger">
        <Seo
          title="Coups de cœur"
          description="Chaque mois, les coups de cœur de Marie-Zoé sur Clap et chapitre."
          path="/coups-de-coeur"
        />
        <p className={styles.eyebrow}>Coups de cœur</p>
        {active.status === 'error' && !active.notFound ? (
          <PageError onRetry={active.reload} />
        ) : (
          <p className={styles.empty}>Aucun coup de cœur pour l’instant.</p>
        )}
      </section>
    );
  }

  const { bilan, comments } = active.data;
  const cover = bilan.avis.find((item) => item.cover)?.cover;
  const image = cover ? `${SITE_URL}${mediaUrl(cover)}` : undefined;
  const monthTitle = `${bilan.monthLabel} ${bilan.year}`;
  const description =
    bilan.mood ?? `Les coups de cœur ${ofMonth(bilan.monthLabel)} ${bilan.year}, par Marie-Zoé sur Clap et chapitre.`;
  const jsonLd = breadcrumbSchema([
    { name: 'Accueil', path: '/films' },
    { name: 'Coups de cœur', path: '/coups-de-coeur' },
    { name: monthTitle, path: `/coups-de-coeur?mois=${bilan.id}` },
  ]);

  return (
    <section className={styles.page} data-testid="bilan-culturel-page" data-anim="stagger">
      <Seo
        title={`Coups de cœur — ${monthTitle}`}
        description={description}
        path={`/coups-de-coeur?mois=${bilan.id}`}
        image={image}
        jsonLd={jsonLd}
      />
      <MonthSwitcher active={bilan} months={months.data ?? [bilan]} />
      <MediumSections bilan={bilan} />
      <CommentThread bilan={bilan} comments={comments} />
    </section>
  );
}
