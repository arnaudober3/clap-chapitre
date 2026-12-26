import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ArticleRow from './ArticleRow';
import { useAdminArticles } from '../../api/admin';
import { onContentChanged } from '../../api/adminEvents';
import {
  FailedNote,
  Loading,
  Menu,
  SearchField,
  Segments,
  SiteIcon,
  Skeleton,
} from '../../components/ui';
import {
  DEFAULT_QUERY,
  mediumFilters,
  sortOptions,
  statusFilters,
  type ArticleQuery,
} from '../../content/query';
import { SECTION_KINDS, SECTION_LABEL } from '../../sections';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';

/** What the listing opens on, and what "Afficher plus" adds. */
const FIRST = 8;
const MORE = 24;

const GHOSTS = ['34%', '57%', '50%', '43%', '36%', '59%'];

export default function AdminArticlesPage() {
  const [query, setQuery] = useState<ArticleQuery>(DEFAULT_QUERY);
  const [shown, setShown] = useState(FIRST);
  const { data, status, reload } = useAdminArticles(query, shown);

  useEffect(() => onContentChanged(reload), [reload]);

  function filter(patch: Partial<ArticleQuery>) {
    setQuery((previous) => ({ ...previous, ...patch }));
    setShown(FIRST);
  }

  const drafts = data?.catalogue.drafts ?? 0;
  const segments = statusFilters().map((option) =>
    option.id === 'draft' && drafts > 0
      ? { ...option, label: `${option.label} ${drafts}` }
      : option,
  );

  return (
    <div className={site.enter} data-testid="admin-articles-page">
      <div className={admin.phead}>
        <h1 className={`${site.h1} ${site.mid}`}>Articles</h1>
        <Link to="/admin/articles/nouveau" className={site.btn}>
          <SiteIcon name="plus" size={20} />
          Nouvel article
        </Link>
      </div>

      <div className={admin.bar}>
        <SearchField value={query.search} onChange={(search) => filter({ search })} />
        <Segments
          label="État"
          options={segments}
          value={query.status}
          onChange={(next) => filter({ status: next })}
        />
        <Menu
          label="Médium"
          options={mediumFilters()}
          value={query.medium}
          onChange={(medium) => filter({ medium })}
        />
        <Menu
          label="Tri"
          options={sortOptions()}
          value={query.sort}
          onChange={(sort) => filter({ sort })}
          end
        />
      </div>

      {status === 'error' ? (
        <FailedNote text="Les articles n’ont pas pu se charger." onRetry={reload} />
      ) : !data ? (
        <Loading className={admin.lines}>
          {GHOSTS.map((width) => (
            <div key={width} className={`${admin.tr} ${admin.ghost}`}>
              <div className={`${site.cover} ${site.sk}`} data-poster="" />
              <div>
                <Skeleton width={width} height={18} />
                <Skeleton width="90px" height={13} style={{ marginTop: 8 }} />
              </div>
              <div className={admin.hide}>
                <Skeleton height={16} />
              </div>
            </div>
          ))}
        </Loading>
      ) : data.items.length === 0 ? (
        <div className={site.note}>
          {data.catalogue.total === 0 ? (
            <p className={site.lead}>Aucun article pour l’instant.</p>
          ) : (
            <>
              <p className={site.lead}>Aucun article ne correspond.</p>
              <button
                type="button"
                className={`${site.btn} ${site.btnLine}`}
                onClick={() => filter(DEFAULT_QUERY)}
              >
                Effacer les filtres
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className={admin.table}>
            <div className={`${admin.thead} ${site.small}`} aria-hidden="true">
              <span />
              <span>Titre</span>
              {SECTION_KINDS.map((kind) => (
                <span key={kind}>{SECTION_LABEL[kind]}</span>
              ))}
              <span className={admin.right}>Vues</span>
              <span className={admin.right}>J’aime</span>
              <span className={admin.right}>Comm.</span>
            </div>
            <div className={admin.lines}>
              {data.items.map((article) => (
                <ArticleRow key={article.id} article={article} />
              ))}
            </div>
          </div>
          {data.items.length < data.total && (
            <div className={admin.more}>
              <span className={site.small}>
                {data.items.length} sur {data.total}
              </span>
              <button
                type="button"
                className={`${site.btn} ${site.btnLine}`}
                disabled={status === 'loading'}
                onClick={() => setShown((count) => count + MORE)}
              >
                Afficher plus
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
