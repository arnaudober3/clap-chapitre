import { Link } from 'react-router-dom';
import { Cover, SiteIcon } from '../../components/ui';
import { frNumber } from '../../format';
import { MEDIUM_LABEL } from '../../media';
import { SECTION_KINDS, SECTION_LABEL } from '../../sections';
import type { AdminArticleItem } from '../../api/admin';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';

export default function ArticleRow({ article }: { article: AdminArticleItem }) {
  const live = article.status === 'published';

  return (
    <Link to={`/admin/articles/${article.id}`} className={admin.tr} data-testid="article-row">
      <Cover cover={article.cover} />
      <span>
        <span className={admin.ttl}>{article.title}</span>
        <span className={site.small}>
          {MEDIUM_LABEL[article.medium]}
          {live && ` · ${article.date}`}
        </span>
      </span>
      <span className={admin.secs}>
        {SECTION_KINDS.map((kind) => {
          const state = article.sections[kind];
          return (
            <span
              key={kind}
              className={state === 'empty' ? `${admin.cell} ${admin.empty}` : admin.cell}
            >
              {state !== 'empty' && <span className={admin.k}>{SECTION_LABEL[kind]}</span>}
              {state === 'published' && (
                <span role="img" aria-label="En ligne">
                  <SiteIcon name="check" size={20} />
                </span>
              )}
              {state === 'draft' && <span className={admin.pill}>Brouillon</span>}
            </span>
          );
        })}
      </span>
      {/* Nothing was read, liked or commented before it went online. */}
      <span className={live ? admin.num : `${admin.num} ${admin.hide}`}>
        {live && (
          <>
            {frNumber(article.views)}
            <span className={admin.k}>&nbsp;{article.views === 1 ? 'vue' : 'vues'}</span>
          </>
        )}
      </span>
      <span className={`${admin.num} ${admin.hide}`}>{live && frNumber(article.likes)}</span>
      <span className={`${admin.num} ${admin.hide}`}>{live && frNumber(article.comments)}</span>
    </Link>
  );
}
