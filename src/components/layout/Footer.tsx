import { Link } from 'react-router-dom';
import { useMeSuivre } from '../../api/content';
import { useAuth } from '../../auth/AuthContext';
import { NewsletterForm } from '../ui';
import site from '../ui/site.module.css';
import { useFollowFormHidden } from './followForm';
import styles from './Layout.module.css';

/**
 * Everything there is to follow: the e-mail, and the networks the editor lists
 * in "Me suivre". The footer outlives the navigations, so they are asked for
 * once per visit; without them the line simply holds the copyright.
 *
 * "Administration" only exists for a signed-in editor: a visitor never learns
 * the back-office is there.
 */
export default function Footer() {
  const { data } = useMeSuivre();
  const { status } = useAuth();
  const hidden = useFollowFormHidden();
  const socials = (data?.socials ?? []).filter((social) => social.url);

  return (
    <footer className={styles.foot}>
      <div className={site.wrap}>
        {!hidden && (
          <div className={styles.follow} data-testid="follow-form">
            <div>
              <h2 className={site.h2}>Les coups de cœur du mois, par e-mail</h2>
              <p>Et, entre deux, de nouveaux articles. Désinscription en un clic.</p>
            </div>
            <div>
              <NewsletterForm />
            </div>
          </div>
        )}
        <div className={styles.legal}>
          {socials.length > 0 && (
            <nav aria-label="Réseaux">
              {socials.map((social) => (
                <a
                  key={social.key}
                  className={styles.legalLink}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {social.name}
                </a>
              ))}
            </nav>
          )}
          <span className={`${site.small} ${styles.legalEnd}`}>
            {status === 'authenticated' && (
              <Link to="/admin" className={styles.legalLink}>
                Administration
              </Link>
            )}
            © {new Date().getFullYear()} Marie-Zoé
          </span>
        </div>
      </div>
    </footer>
  );
}
