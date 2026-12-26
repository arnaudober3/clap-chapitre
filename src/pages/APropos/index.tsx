import { useAPropos, type AProposContent } from '../../api/content';
import { coverStyle } from '../../api/mutations';
import { EmptyNote, ErrorNote, Loading, Skeleton } from '../../components/ui';
import { frNumber } from '../../format';
import { Seo } from '../../seo/Seo';
import { APROPOS_FALLBACK_DESCRIPTION } from '../../seo/staticCopy';
import site from '../../components/ui/site.module.css';
import styles from './APropos.module.css';

/** Fixed rather than editable: see `PortraitField.tsx` for why. */
const PORTRAIT_ALT = 'Portrait de Marie-Zoé';

/** The À propos page: the portrait, and what its author says beside it. */
export default function AProposPage() {
  const { data, status, notFound, reload } = useAPropos();

  return (
    <div data-testid="a-propos-page">
      <Seo
        title="À propos"
        description={data?.intro || APROPOS_FALLBACK_DESCRIPTION}
        path="/a-propos"
      />
      {status === 'loading' && <AboutSkeleton />}
      {/* A 404 is the row never having been written — an empty database, not a
          failure. */}
      {status === 'error' && (
        <>
          <div className={site.pagehead}>
            <h1 className={`${site.h1} ${site.mid}`}>À propos</h1>
          </div>
          {notFound ? <EmptyNote /> : <ErrorNote onRetry={reload} />}
        </>
      )}
      {status === 'ready' && data && <About content={data} />}
    </div>
  );
}

/** Each part is optional: one left empty in the editor leaves no trace here. */
function About({ content }: { content: AProposContent }) {
  const { greeting, name, intro, portraitImage, bio, quote, statsTitle } = content;
  const portrait = coverStyle(portraitImage);
  const stats = [
    { label: 'Films & séries', value: content.stats.screen },
    { label: 'Livres', value: content.stats.books },
    { label: 'Coups de cœur', value: content.stats.picks },
  ].filter((stat) => stat.value > 0);

  return (
    <div className={`${styles.about} ${site.enter}`}>
      <div
        className={styles.portrait}
        style={portrait}
        role="img"
        aria-label={PORTRAIT_ALT}
        data-testid="a-propos-portrait"
      >
        {portrait ? null : PORTRAIT_ALT}
      </div>
      <div className={styles.text}>
        <h1 className={`${site.h1} ${site.mid}`}>{`${greeting} ${name}`.trim()}</h1>
        {intro && <p className={site.lead}>{intro}</p>}
        {bio.map((paragraph, index) => (
          <p key={index} className={styles.bio} data-testid="bio-paragraph">
            {paragraph}
          </p>
        ))}
        {quote && (
          <blockquote className={styles.quote} data-testid="a-propos-quote">
            {quote}
          </blockquote>
        )}
        {stats.length > 0 && (
          <section data-testid="year-stats">
            {statsTitle && <h2 className={`${site.small} ${site.med}`}>{statsTitle}</h2>}
            <div className={styles.stats}>
              {stats.map((stat) => (
                <p key={stat.label} className={site.small} data-testid="year-stat">
                  <b className={styles.figure}>{frNumber(stat.value)}</b>
                  {stat.label}
                </p>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function AboutSkeleton() {
  return (
    <Loading className={styles.about}>
      <Skeleton style={{ aspectRatio: '4 / 5', borderRadius: 8 }} />
      <div className={styles.text}>
        <Skeleton width="84%" height={44} />
        <Skeleton width="92%" height={24} />
        <Skeleton height={56} />
        <Skeleton width="60%" height={64} />
      </div>
    </Loading>
  );
}
