import { Link } from 'react-router-dom';
import { useHideFollowForm } from '../layout/followForm';
import styles from './site.module.css';

/** What a public page says when it has nothing to show. */
export function EmptyNote({ home = false }: { /** On the home page there is nowhere else to go. */ home?: boolean }) {
  useHideFollowForm();
  return (
    <div className={styles.note} data-testid="page-empty">
      <p className={styles.lead}>Rien ici pour l’instant.</p>
      {!home && (
        <Link to="/" className={styles.btn}>
          Voir les derniers articles
        </Link>
      )}
    </div>
  );
}

/** What a public page says when its request failed. */
export function ErrorNote({ onRetry }: { onRetry: () => void }) {
  useHideFollowForm();
  return (
    <div className={styles.note} role="alert" data-testid="page-error">
      <p className={styles.lead}>La page n’a pas pu se charger. Réessayez dans un instant.</p>
      <button type="button" className={styles.btn} onClick={onRetry}>
        Réessayer
      </button>
    </div>
  );
}

/** The public 404: the poster that isn't there. */
export function MissingPage() {
  useHideFollowForm();
  return (
    <section className={`${styles.hero} ${styles.enter}`} data-testid="missing-page">
      <div className={`${styles.cover} ${styles.missing}`} aria-hidden="true">
        <span className={styles.missingCode}>404</span>
        <span className={styles.small}>Affiche manquante</span>
      </div>
      <div className={styles.heroText}>
        <h1 className={styles.h1}>Ce chapitre reste à écrire</h1>
        <p className={styles.lead}>Cette page n’existe pas, ou plus.</p>
        <Link to="/" className={styles.btn}>
          Voir les derniers articles
        </Link>
      </div>
    </section>
  );
}
