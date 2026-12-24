import { accrocheOf } from '../../sections';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useArticleView } from '../../api/content';
import { mediaUrl } from '../../api/mutations';
import { useSetActiveMedium } from '../../components/layout/activeMedium';
import { PageError, PageLoading, SectionTabs, sectionPanelProps } from '../../components/ui';
import { MEDIUM_LABEL, MEDIUM_TO_SEGMENT } from '../../media';
import { Seo } from '../../seo/Seo';
import { SITE_URL } from '../../seo/constants';
import { breadcrumbSchema, reviewSchema } from '../../seo/schema';
import ArticleHero from './ArticleHero';
import ArticleBody, { ForThoseWho } from './ArticleBody';
import RelatedGrid from './RelatedGrid';
import RichText from './RichText';
import SocialBar from './SocialBar';
import PrevNext from './PrevNext';
import CommentThread from './CommentThread';
import type { SectionKind } from '../../../shared/content';
import styles from './Article.module.css';

/**
 * The Salon single-avis page (`/article/:id`, designs 4a desktop / 4b mobile).
 *
 * It holds no data of its own: `/api/articles/:id` answers the avis, its owning
 * bilan (for the breadcrumb), its neighbours (for the prev/next cards), its
 * "à rapprocher de" links and its thread, all in one request.
 *
 * Three states, not two. When the data was synchronous, a missing avis could
 * only mean "does not exist"; now it also means "not here yet", and showing the
 * not-found copy while a request is in flight would make every navigation flash
 * an error. `notFound` is the 404 the server actually sent.
 *
 * An article has up to three sections — critique, opinion, résumé — published
 * separately. The tabs only show the published ones, and disappear when the
 * critique is alone: that is every avis written before the sections existed.
 *
 * The page also publishes the avis' medium to the shell, so the rail can keep a
 * selection on a route no feed matches — see `activeMedium.tsx`.
 */
export default function ArticlePage() {
  const { id } = useParams<{ id: string }>();
  // Set by the e-mails: the tab they were sent for.
  const linked = useSearchParams()[0].get('section');
  // Kept with the article it was made on, so the next avis opens on its first tab.
  const [choice, setChoice] = useState<{ id?: string; kind: SectionKind }>();
  const { data, status, notFound, reload } = useArticleView(id);

  useSetActiveMedium(data?.article.medium);

  useEffect(() => {
    // Reading position resets when navigating between avis in place.
    try {
      window.scrollTo({ top: 0, left: 0 });
    } catch {
      /* non-scrolling environment (tests) */
    }
  }, [id]);

  const path = `/article/${id ?? ''}`;

  if (status === 'loading' || status === 'idle') {
    return (
      <section className={styles.page} data-testid="article-page" data-anim="stagger">
        <Seo title="Avis" path={path} />
        <PageLoading />
      </section>
    );
  }

  if (notFound || (status === 'ready' && !data)) {
    return (
      <section className={styles.page} data-testid="article-page" data-anim="stagger">
        <Seo
          title="Avis introuvable"
          description="Cet avis n'existe pas ou plus sur Clap et chapitre."
          path={path}
          noindex
        />
        <p className={styles.notFound}>Cet avis n’existe pas.</p>
        <Link className={styles.notFoundLink} to="/films">
          Revenir aux derniers avis
        </Link>
      </section>
    );
  }

  if (!data) {
    return (
      <section className={styles.page} data-testid="article-page" data-anim="stagger">
        <Seo title="Avis" path={path} />
        <PageError onRetry={reload} />
      </section>
    );
  }

  const { article, hasCritique, sections, bilan, prev, next, related, comments } = data;
  const kinds: SectionKind[] = [
    ...(hasCritique ? (['critique'] as const) : []),
    ...sections.map((entry) => entry.kind),
  ];
  const selected =
    choice && choice.id === id && kinds.includes(choice.kind)
      ? choice.kind
      : (kinds.find((kind) => kind === linked) ?? kinds[0] ?? 'critique');
  const section = sections.find((entry) => entry.kind === selected);
  const tabbed = sections.length > 0;
  const image = article.cover ? `${SITE_URL}${mediaUrl(article.cover)}` : undefined;
  const jsonLd = [
    reviewSchema(article, image),
    breadcrumbSchema([
      { name: 'Accueil', path: '/films' },
      { name: MEDIUM_LABEL[article.medium], path: `/archives/${MEDIUM_TO_SEGMENT[article.medium]}` },
      { name: article.title, path: `/article/${article.id}` },
    ]),
  ];

  return (
    <article className={styles.page} data-testid="article-page" data-anim="stagger">
      <Seo
        title={article.title}
        description={accrocheOf(article)}
        path={`/article/${article.id}`}
        image={image}
        type="article"
        jsonLd={jsonLd}
      />
      <ArticleHero
        article={
          section
            ? {
                ...article,
                hook: section.hook,
                date: section.date,
                readingTime: section.readingTime,
              }
            : article
        }
        bilan={bilan}
      />
      <div
        className={tabbed ? `${styles.column} ${styles.columnTabbed}` : styles.column}
        data-anim="stagger"
      >
        {tabbed && (
          <SectionTabs
            label="Sections de l’article"
            kinds={kinds}
            selected={selected}
            onSelect={(kind) => setChoice({ id, kind })}
            idPrefix="article"
          />
        )}
        <div
          className={styles.panel}
          data-anim="stagger"
          {...(tabbed ? sectionPanelProps('article', selected) : undefined)}
        >
          {section ? (
            <RichText source={section.body} />
          ) : (
            <>
              <ArticleBody article={article} />
              <RelatedGrid items={related} />
              <ForThoseWho article={article} />
            </>
          )}
        </div>
        <SocialBar article={article} />
        <PrevNext prev={prev} next={next} />
        <CommentThread comments={comments} articleId={article.id} />
      </div>
    </article>
  );
}
