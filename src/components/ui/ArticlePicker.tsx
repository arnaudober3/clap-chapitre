import { useState } from 'react';
import { usePickerArticles } from '../../api/admin';
import { fold } from '../../format';
import { MEDIUM_LABEL } from '../../media';
import SiteIcon from './SiteIcon';
import { usePopover } from './usePopover';
import type { PublishedArticle } from '../../../shared/content';
import site from './site.module.css';
import styles from './admin.module.css';

/** More than that and typing is faster than reading. */
const SHOWN = 6;

export interface ArticlePickerProps {
  /** The ids already chosen, or that make no sense here. */
  exclude: readonly string[];
  onPick(article: PublishedArticle): void;
}

/** "Ajouter un article": searches the published ones by title. */
export default function ArticlePicker({ exclude, onPick }: ArticlePickerProps) {
  const { open, setOpen, rootRef, triggerRef } = usePopover();

  return (
    <div className={styles.menu} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={styles.link}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SiteIcon name="plus" size={20} />
        Ajouter un article
      </button>
      {open && (
        <Choices
          exclude={exclude}
          onPick={(article) => {
            setOpen(false);
            triggerRef.current?.focus();
            onPick(article);
          }}
        />
      )}
    </div>
  );
}

/** Its own component, so that the list is asked for when the panel opens. */
function Choices({ exclude, onPick }: ArticlePickerProps) {
  const [search, setSearch] = useState('');
  const { data, status, reload } = usePickerArticles();
  const term = fold(search.trim());
  const found = (data ?? [])
    .filter((article) => !exclude.includes(article.id) && fold(article.title).includes(term))
    .slice(0, SHOWN);

  return (
    <div className={`${site.panel} ${styles.menuPanel} ${styles.picker}`}>
      <SearchField value={search} onChange={setSearch} autoFocus />
      {found.map((article) => (
        <button
          key={article.id}
          type="button"
          className={`${site.panelEntry} ${styles.choice}`}
          onClick={() => onPick(article)}
        >
          <span>{article.title}</span>
          <span className={site.small}>{MEDIUM_LABEL[article.medium]}</span>
        </button>
      ))}
      {status === 'ready' && found.length === 0 && (
        <p className={`${site.small} ${styles.none}`}>Aucun titre ne correspond.</p>
      )}
      {status === 'error' && (
        <button type="button" className={site.panelEntry} onClick={reload}>
          Les titres n’ont pas pu se charger. Réessayer
        </button>
      )}
    </div>
  );
}

/** The search box of the picker and of the articles' listing. */
export function SearchField({
  value,
  onChange,
  autoFocus,
}: {
  value: string;
  onChange(value: string): void;
  autoFocus?: boolean;
}) {
  return (
    <div className={styles.search}>
      <SiteIcon name="search" size={20} />
      <input
        className={site.field}
        type="search"
        aria-label="Chercher un titre"
        placeholder="Chercher un titre"
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
