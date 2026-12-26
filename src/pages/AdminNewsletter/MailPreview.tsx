import { Cover } from '../../components/ui';
import type { NewsletterEdition } from '../../newsletter';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminNewsletter.module.css';

/** What subscribers will receive — `functions/_lib/newsletter-email.ts`, on screen. */
export default function MailPreview({
  edition,
  subject,
}: {
  edition: NewsletterEdition;
  subject: string;
}) {
  return (
    <div className={styles.stage}>
      <div className={styles.mail} role="region" aria-label="Aperçu de l’e-mail">
        <p className={styles.brand}>
          Clap <em>et</em> chapitre
        </p>
        <h2 className={site.h2}>{subject}</h2>
        {edition.mood && <p className={`${site.lead} ${styles.mood}`}>{edition.mood}</p>}
        {edition.highlights.map((item) => (
          <div
            key={item.id}
            className={item.cover ? styles.pick : `${styles.pick} ${styles.bare}`}
            data-testid="mail-highlight"
          >
            {item.cover && <Cover cover={item.cover} />}
            <span>
              <span className={`${site.small} ${site.med}`}>{item.medium}</span>
              <span className={`${admin.ttl} ${styles.pickTitle}`}>{item.title}</span>
              {item.hook}
            </span>
          </div>
        ))}
        <span className={`${site.btn} ${styles.cta}`}>{edition.cta}</span>
        <p className={`${site.small} ${styles.why}`}>
          Vous recevez ce courrier, car vous êtes abonné·e à Clap et chapitre. <u>Se désabonner</u>
        </p>
      </div>
    </div>
  );
}
