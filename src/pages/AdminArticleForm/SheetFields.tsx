import { ArticlePicker, Cover, ImageField, SiteIcon } from '../../components/ui';
import { MEDIA } from '../../media';
import type { RelatedArticle } from '../../api/admin';
import type { Medium } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminArticleForm.module.css';

/** The three facts under a title. Stored joined, as `genreMeta`. */
export interface Facts {
  genre: string;
  length: string;
  year: string;
}

/** How long a work is, in the words of its medium. */
const LENGTH: Record<Medium, { label: string; hint: string }> = {
  film: { label: 'Durée', hint: '1 h 45' },
  serie: { label: 'Épisodes', hint: '8 épisodes' },
  livre: { label: 'Pages', hint: '240 pages' },
  doc: { label: 'Durée', hint: '1 h 20' },
};

/** The article page shows two. */
const RELATED_MAX = 2;

export interface SheetFieldsProps {
  articleId?: string;
  cover: string;
  onCover(key: string): void;
  medium?: Medium;
  onMedium(medium: Medium): void;
  mediumMissing: boolean;
  facts: Facts;
  onFacts(patch: Partial<Facts>): void;
  related: RelatedArticle[];
  onRelated(related: RelatedArticle[]): void;
}

/** What belongs to the whole article, whichever section is on screen. */
export default function SheetFields({
  articleId,
  cover,
  onCover,
  medium,
  onMedium,
  mediumMissing,
  facts,
  onFacts,
  related,
  onRelated,
}: SheetFieldsProps) {
  const length = LENGTH[medium ?? 'film'];

  return (
    <aside className={admin.side}>
      <section>
        <h2>Affiche</h2>
        <ImageField
          value={cover}
          onChange={onCover}
          label="Affiche de l’article"
          data-testid="article-cover-field"
        />
      </section>

      <section>
        <h2>Fiche</h2>
        <div
          className={admin.chips}
          role="group"
          aria-label="Médium"
          data-invalid={mediumMissing || undefined}
        >
          {MEDIA.map((entry) => (
            <button
              key={entry.medium}
              type="button"
              aria-pressed={entry.medium === medium}
              onClick={() => onMedium(entry.medium)}
            >
              {entry.one}
            </button>
          ))}
        </div>
        {mediumMissing && (
          <p className={site.err} role="alert">
            Il manque le médium.
          </p>
        )}
        <div className={admin.f}>
          <label htmlFor="article-genre">Genre</label>
          <input
            id="article-genre"
            className={site.field}
            value={facts.genre}
            placeholder="Comédie dramatique"
            onChange={(event) => onFacts({ genre: event.target.value })}
          />
        </div>
        <div className={admin.pair}>
          <div className={admin.f}>
            <label htmlFor="article-length">{length.label}</label>
            <input
              id="article-length"
              className={site.field}
              value={facts.length}
              placeholder={length.hint}
              onChange={(event) => onFacts({ length: event.target.value })}
            />
          </div>
          <div className={admin.f}>
            <label htmlFor="article-year">Année</label>
            <input
              id="article-year"
              className={site.field}
              value={facts.year}
              placeholder={String(new Date().getFullYear())}
              onChange={(event) => onFacts({ year: event.target.value })}
            />
          </div>
        </div>
      </section>

      <section>
        <h2>À lire ensuite</h2>
        {related.map((item) => (
          <div key={item.id} className={`${admin.rel} ${styles.related}`}>
            <Cover cover={item.cover} />
            <span className={admin.ttl}>{item.title}</span>
            <button
              type="button"
              className={site.icon}
              aria-label={`Retirer ${item.title}`}
              title="Retirer"
              onClick={() => onRelated(related.filter((other) => other.id !== item.id))}
            >
              <SiteIcon name="close" size={18} />
            </button>
            <textarea
              className={site.field}
              rows={2}
              aria-label={`Ce qui rapproche ${item.title}`}
              placeholder="Ce qui les rapproche"
              value={item.note}
              onChange={(event) =>
                onRelated(
                  related.map((other) =>
                    other.id === item.id ? { ...other, note: event.target.value } : other,
                  ),
                )
              }
            />
          </div>
        ))}
        {related.length < RELATED_MAX && (
          <ArticlePicker
            exclude={[...related.map((item) => item.id), articleId ?? '']}
            onPick={({ id, title, cover: art }) =>
              onRelated([...related, { id, title, cover: art, note: '' }])
            }
          />
        )}
      </section>
    </aside>
  );
}
