import type { RelatedArticle } from '../../api/content';
import { ArticleLink, Cover } from '../../components/ui';
import { MEDIUM_LABEL } from '../../media';
import site from '../../components/ui/site.module.css';
import styles from './Article.module.css';

/** The avis the editor chose to go with this one, each with its reason. */
export default function ReadNext({ items }: { items: RelatedArticle[] }) {
  if (items.length === 0) return null;
  return (
    <section className={styles.block}>
      <h2 className={site.h2}>À lire ensuite</h2>
      <div className={styles.next}>
        {items.map((item) => (
          <ArticleLink
            key={item.id}
            article={item}
            className={styles.nextCard}
            data-testid="related-card"
          >
            <Cover cover={item.cover} className={styles.nextCover} />
            <div>
              <span className={`${site.small} ${site.med}`}>{MEDIUM_LABEL[item.medium]}</span>
              <h3 className={styles.nextTitle}>{item.title}</h3>
              {item.note && <p className={site.small}>{item.note}</p>}
            </div>
          </ArticleLink>
        ))}
      </div>
    </section>
  );
}
