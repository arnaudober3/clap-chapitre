import type { CSSProperties, ReactNode } from 'react';
import { Cover } from '../../components/ui';
import { monthDesign, type NewsletterEdition } from '../../newsletter';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminNewsletter.module.css';

/** The month an edition covers: what its design depends on. */
export interface Month {
  year: number;
  month: number;
}

/** A picture of `public/courrier/`, at its size in the e-mail. */
export function Picture({
  file,
  height,
  width = 620,
  className = styles.picture,
}: {
  file: string;
  height: number;
  width?: number;
  className?: string;
}) {
  return (
    <img src={`/courrier/${file}`} alt="" width={width} height={height} className={className} />
  );
}

/** The month's background. An e-mail is always light, whatever the admin's theme. */
export function Stage({ month, children }: { month: Month; children: ReactNode }) {
  const { background, edge } = monthDesign(month.year, month.month);
  const colors = { '--month': `var(${background})`, '--edge-of-sheet': `var(${edge})` };
  return (
    <div className={styles.stage} data-theme="light" style={colors as CSSProperties}>
      {children}
    </div>
  );
}

/**
 * What subscribers will receive — `functions/_lib/newsletter-email.ts`, on screen.
 * `children` is what follows the first sheet: the brèves.
 */
export default function MailPreview({
  month,
  edition,
  subject,
  children,
}: {
  month: Month;
  edition: NewsletterEdition;
  subject: string;
  children: ReactNode;
}) {
  return (
    <Stage month={month}>
      <div className={styles.mail} role="region" aria-label="Aperçu de l’e-mail">
        <div className={styles.sheet}>
          <Picture file={monthDesign(month.year, month.month).paysage} height={154} />
          <div className={styles.letter}>
            <p className={styles.brand}>
              Clap <em>et</em> chapitre
            </p>
            <h2 className={site.h2}>{subject}</h2>
            {edition.mood && <p className={`${site.lead} ${styles.mood}`}>{edition.mood}</p>}
            <div className={styles.picks}>
              {edition.highlights.map((item) => (
                <div
                  key={item.id}
                  className={item.cover ? styles.work : `${styles.work} ${styles.bare}`}
                  data-testid="mail-highlight"
                >
                  {item.cover && <Cover cover={item.cover} />}
                  <span>
                    <span className={`${site.small} ${site.med}`}>{item.medium}</span>
                    <span className={`${admin.ttl} ${styles.workTitle}`}>{item.title}</span>
                    {item.hook}
                  </span>
                </div>
              ))}
            </div>
            <span className={`${site.btn} ${styles.cta}`}>{edition.cta}</span>
          </div>
        </div>
        {children}
        <p className={`${site.small} ${styles.why}`}>
          Vous recevez ce courrier, car vous êtes abonné·e à Clap et chapitre.
          <br />
          <u>Se désabonner</u> · <u>Voir sur le site</u>
        </p>
      </div>
    </Stage>
  );
}
