import { useState } from 'react';
import { ApiError } from '../../api/client';
import { sendAnnouncementTest } from '../../api/mutations';
import { instantLabel } from '../../newsletter';
import { SECTION_OBJECT } from '../../sections';
import type { SectionKind } from '../../../shared/content';
import styles from './AdminArticleForm.module.css';

/**
 * The sidebar's "Annonce" block, for the section on screen: whether it will be
 * mailed to the subscribers, and a proof copy to a private address.
 *
 * The checkbox only states an intent — nothing is sent from here. The form
 * sends after a save leaves the section published, so the editor can publish
 * first and announce later (tick, then Enregistrer). Once a section has gone
 * out, the block only says when: there is no second e-mail for it.
 */
export default function AnnounceBlock({
  kind,
  articleId,
  published,
  announcedAt,
  notify,
  onNotifyChange,
  outcome,
  testSends = false,
}: {
  kind: SectionKind;
  /** Undefined while the avis has never been saved — no proof can be built yet. */
  articleId?: string;
  published: boolean;
  /** The UTC instant of the announcement, or undefined if it never went out. */
  announcedAt?: string;
  notify: boolean;
  onNotifyChange: (notify: boolean) => void;
  /** What the last attempt for this section said — a count or an error. */
  outcome?: string;
  /** Whether the proof-copy field shows — off in production. */
  testSends?: boolean;
}) {
  const [testAddress, setTestAddress] = useState('');
  const [testState, setTestState] = useState<{ kind: SectionKind; text: string }>();
  const [testPending, setTestPending] = useState(false);

  async function sendTest() {
    if (!articleId || !testAddress.trim()) return;
    setTestPending(true);
    setTestState(undefined);
    try {
      await sendAnnouncementTest(articleId, kind, testAddress.trim());
      setTestState({ kind, text: 'Test envoyé.' });
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined;
      setTestState({
        kind,
        text:
          status === 422
            ? 'Adresse invalide.'
            : status === 404
              ? 'Rien à envoyer : enregistrez d’abord cet onglet.'
              : 'L’envoi du test a échoué.',
      });
    } finally {
      setTestPending(false);
    }
  }

  return (
    <div className={`${styles.sideBlock} ${styles.sideAnnounce}`} data-testid="article-announce">
      <div className={styles.sideTitle}>Annonce</div>

      {announcedAt ? (
        <p className={styles.announceNote}>
          E-mail envoyé aux abonné·es le {instantLabel(announcedAt)}.
        </p>
      ) : (
        <>
          <label className={styles.announceCheck}>
            <input
              type="checkbox"
              checked={notify}
              onChange={(event) => onNotifyChange(event.target.checked)}
            />
            <span>Envoyer {SECTION_OBJECT[kind]} aux abonné·es</span>
          </label>
          {notify && (
            <p className={styles.announceNote}>
              {published
                ? 'L’e-mail partira à l’enregistrement.'
                : 'L’e-mail partira à la publication.'}
            </p>
          )}
        </>
      )}

      {outcome && (
        <p className={styles.announceNote} role="status">
          {outcome}
        </p>
      )}

      {testSends && articleId && (
        <div className={styles.announceTest}>
          <input
            type="email"
            className={`${styles.metaRow} ${styles.metaInput}`}
            value={testAddress}
            onChange={(event) => setTestAddress(event.target.value)}
            placeholder="Adresse de test"
            aria-label="Adresse de test"
          />
          <button
            type="button"
            className={styles.chip}
            disabled={testPending || !testAddress.trim()}
            onClick={() => void sendTest()}
          >
            Envoyer un test
          </button>
          {testState?.kind === kind && (
            <p className={styles.announceNote} role="status">
              {testState.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
