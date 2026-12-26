import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { landPoster } from '../../anim/posterFlight';
import { useArticleView, type ArticleView } from '../../api/content';
import { mediaUrl } from '../../api/mutations';
import { useSetActiveMedium } from '../../components/layout/activeMedium';
import {
  Cover,
  CoverSkeleton,
  ErrorNote,
  Loading,
  MissingPage,
  SectionTabs,
  Skeleton,
  linkedArticle,
  sectionPanelProps,
} from '../../components/ui';
import { factsLine, ofMonth } from '../../format';
import { MEDIUM_HEADING, MEDIUM_LABEL, MEDIUM_TO_SEGMENT } from '../../media';
import { accrocheOf } from '../../sections';
import { Seo } from '../../seo/Seo';
import { SITE_URL } from '../../seo/constants';
import { breadcrumbSchema, reviewSchema } from '../../seo/schema';
import type { PublishedArticle, SectionKind } from '../../../shared/content';
import Actions from './Actions';
import ArticleBody from './ArticleBody';
import CommentThread from './CommentThread';
import ReadNext from './ReadNext';
import RichText from './RichText';
import site from '../../components/ui/site.module.css';
import styles from './Article.module.css';

/**
 * The single-avis page (`/article/:id`).
 *
 * It holds no data of its own: `/api/articles/:id` answers the avis, the month
 * it was a coup de cœur of, what to read next and its thread, all in one request.
 *
 * Reached from a card, it opens at once on what the card already showed — the
 * poster, the title — and only the text is waited for (`ArticleLink`). Reached
 * any other way, the whole page waits.
 *
 * A missing avis and one not here yet are different things: `notFound` is the
 * 404 the server actually sent.
 *
 * The page also publishes the avis' medium to the shell, so the menu can keep a
 * selection on a route no entry matches — see `activeMedium.tsx`.
 */
export default function ArticlePage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useLocation();
  const { data, status, notFound, reload } = useArticleView(id);
  const view = status === 'ready' ? data : undefined;
  const article = view?.article ?? linkedArticle(state, id);
  const path = `/article/${id ?? ''}`;

  useSetActiveMedium(notFound ? undefined : article?.medium);

  if (notFound || (status === 'ready' && !view)) {
    return (
      <div data-testid="article-page">
        <Seo
          title="Avis introuvable"
          description="Cet avis n'existe pas ou plus sur Clap et chapitre."
          path={path}
          noindex
        />
        <MissingPage />
      </div>
    );
  }

  return (
    <div data-testid="article-page">
      {view ? <ArticleSeo article={view.article} /> : <Seo title={article?.title ?? 'Avis'} path={path} />}
      {status === 'error' ? (
        <ErrorNote onRetry={reload} />
      ) : article ? (
        // Keyed: the next avis opens on its own first tab, with its own ♡.
        <Avis key={article.id} article={article} view={view} />
      ) : (
        <ArticleSkeleton />
      )}
    </div>
  );
}

function ArticleSeo({ article }: { article: PublishedArticle }) {
  const path = `/article/${article.id}`;
  const image = article.cover ? `${SITE_URL}${mediaUrl(article.cover)}` : undefined;
  return (
    <Seo
      title={article.title}
      description={accrocheOf(article)}
      path={path}
      image={image}
      type="article"
      jsonLd={[
        reviewSchema(article, image),
        breadcrumbSchema([
          { name: 'Accueil', path: '/' },
          {
            name: MEDIUM_HEADING[article.medium],
            path: `/${MEDIUM_TO_SEGMENT[article.medium]}`,
          },
          { name: article.title, path },
        ]),
      ]}
    />
  );
}

/**
 * The avis itself, or as much of it as is known: `view` is absent while the text
 * is on its way.
 *
 * An article has up to three sections — critique, opinion, résumé — published
 * separately. The tabs only show the published ones, and disappear when the
 * critique is alone: that is every avis written before the sections existed.
 */
function Avis({ article, view }: { article: PublishedArticle; view?: ArticleView }) {
  // Set by the e-mails: the tab they were sent for.
  const linked = useSearchParams()[0].get('section');
  const [choice, setChoice] = useState<SectionKind>();
  const poster = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => landPoster(poster.current), []);

  const sections = view?.sections ?? [];
  const kinds: SectionKind[] = [
    ...(view?.hasCritique ? (['critique'] as const) : []),
    ...sections.map((entry) => entry.kind),
  ];
  const selected = choice ?? kinds.find((kind) => kind === linked) ?? kinds[0] ?? 'critique';
  const section = sections.find((entry) => entry.kind === selected);
  const tabbed = sections.length > 0;

  const { hook, date, readingTime } = section ?? article;
  const bilan = view?.bilan;

  return (
    <article className={`${styles.article} ${site.enter}`}>
      <div className={styles.side}>
        <Cover ref={poster} cover={article.cover} />
        <Actions article={article} />
      </div>

      <div className={styles.head}>
        <div className={styles.headline} data-testid="article-headline">
          <p className={site.small}>
            <Link to={`/${MEDIUM_TO_SEGMENT[article.medium]}`} className={styles.metaLink}>
              {MEDIUM_LABEL[article.medium]}
            </Link>
            {article.genreMeta && ` · ${factsLine(article.genreMeta)}`}
          </p>
          <h1 className={site.h1}>{article.title}</h1>
        </div>
        {hook && (
          <p className={`${site.lead} ${styles.hook}`} data-testid="article-hook">
            {hook}
          </p>
        )}
        <p className={`${site.small} ${styles.date}`} data-testid="article-date">
          {[date, readingTime].filter(Boolean).join(' · ')}
          {bilan && (
            <>
              <span className={styles.dot}> · </span>
              <Link
                to={`/coups-de-coeur?mois=${bilan.id}`}
                className={`${styles.metaLink} ${styles.month}`}
              >
                Coup de cœur {ofMonth(bilan.monthLabel)} {bilan.year}
              </Link>
            </>
          )}
        </p>
        {tabbed && (
          <div className={styles.tabs}>
            <SectionTabs
              label="Sections de l’article"
              kinds={kinds}
              selected={selected}
              onSelect={setChoice}
              idPrefix="article"
            />
          </div>
        )}
        {view ? (
          // Keyed: each section fades in on its own.
          <div
            key={selected}
            className={styles.text}
            {...(tabbed ? sectionPanelProps('article', selected) : undefined)}
          >
            {section ? <RichText source={section.body} /> : <ArticleBody article={article} />}
          </div>
        ) : (
          <Loading className={styles.text}>
            <TextSkeleton />
          </Loading>
        )}
      </div>

      {view && (
        <div className={styles.after}>
          <ReadNext items={view.related} />
          <CommentThread comments={view.comments} articleId={article.id} />
        </div>
      )}
    </article>
  );
}

const LINE_WIDTHS = ['96%', '100%', '88%', '94%', '100%', '62%'];

function TextSkeleton() {
  return (
    <div className={styles.prose}>
      {LINE_WIDTHS.map((width, index) => (
        <Skeleton key={index} width={width} height={19} />
      ))}
    </div>
  );
}

function ArticleSkeleton() {
  return (
    <Loading className={styles.article}>
      <div className={styles.side}>
        <CoverSkeleton />
      </div>
      <div className={styles.head}>
        <div className={styles.headline}>
          <Skeleton width="50%" height={14} />
          <Skeleton width="86%" height={58} />
        </div>
        <div className={styles.text}>
          <Skeleton width="70%" height={24} />
        </div>
        <div className={styles.text}>
          <TextSkeleton />
        </div>
      </div>
    </Loading>
  );
}
