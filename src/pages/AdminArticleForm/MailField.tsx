import { useState } from 'react';
import { ApiError } from '../../api/client';
import { sendAnnouncementTest } from '../../api/mutations';
import { subscribersLabel } from '../../format';
import { instantDay } from '../../newsletter';
import { SECTION_OBJECT, sectionAgrees, sectionSubject } from '../../sections';
import type { SectionKind } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminArticleForm.module.css';

export interface MailFieldProps {
  kind: SectionKind;
  live: boolean;
  /** When its e-mail went out: a section has only one, ever. */
  announcedAt?: string;
  notify: boolean;
  onNotify(notify: boolean): void;
  subscribers?: number;
  /** The stored article a proof copy can be made from — Preview and local only. */
  testId?: string;
}

/** Whether the section on screen is announced by e-mail as it goes online. */
export default function MailField({
  kind,
  live,
  announcedAt,
  notify,
  onNotify,
  subscribers,
  testId,
}: MailFieldProps) {
  const readers = subscribers === undefined ? 'les abonné·es' : subscribersLabel(subscribers);

  return (
    <div className={`${admin.f} ${styles.mailbox}`} data-testid="article-mail">
      <span className={admin.lab}>E-mail aux abonné·es</span>
      {announcedAt ? (
        <p>
          {sectionSubject(kind)} est {sectionAgrees(kind, 'parti')} le {instantDay(announcedAt)}.
        </p>
      ) : (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={notify}
            onChange={(event) => onNotify(event.target.checked)}
          />
          <span>
            Prévenir {readers} en {live ? 'mettant à jour' : 'publiant'} {SECTION_OBJECT[kind]}
          </span>
        </label>
      )}
      {testId && <TestCopy key={kind} articleId={testId} kind={kind} />}
    </div>
  );
}

function TestCopy({ articleId, kind }: { articleId: string; kind: SectionKind }) {
  const [address, setAddress] = useState('');
  const [outcome, setOutcome] = useState<string>();
  const [pending, setPending] = useState(false);

  async function send() {
    setPending(true);
    setOutcome(undefined);
    try {
      await sendAnnouncementTest(articleId, kind, address.trim());
      setOutcome('Test envoyé.');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 422) setOutcome('Adresse invalide.');
      else if (status === 404) setOutcome('Rien à envoyer : enregistrez d’abord le texte.');
      else setOutcome('Le test n’est pas parti. Réessayez.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className={styles.test}>
        <input
          type="email"
          className={site.field}
          aria-label="Adresse de test"
          placeholder="Adresse de test"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
        <button
          type="button"
          className={`${site.btn} ${site.btnLine}`}
          disabled={pending || !address.trim()}
          onClick={() => void send()}
        >
          {pending ? 'Envoi du test…' : 'Envoyer un test'}
        </button>
      </div>
      {outcome && (
        <p className={site.small} role="status">
          {outcome}
        </p>
      )}
    </>
  );
}
