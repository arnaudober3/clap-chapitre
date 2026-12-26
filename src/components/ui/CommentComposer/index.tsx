import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../../api/client';
import { postComment } from '../../../api/mutations';
import Honeypot from '../Honeypot';
import SiteIcon from '../SiteIcon';
import styles from '../site.module.css';

const FAILED = 'Votre commentaire n’est pas parti. Il est toujours là, réessayez.';

/**
 * The comment form: one field, and the rest once the reader has gone into it.
 *
 * It carries the two anti-spam guards of the endpoint:
 *
 *   * **the honeypot** — a field positioned off-screen and left empty by anyone
 *     who can see the form. A bot fills every input it finds.
 *   * **`openedAt`** — stamped when the composer mounts. The server refuses
 *     anything submitted in under three seconds, which no human reaches.
 *
 * Both are silently accepted server-side: a caught bot gets the same 201 a
 * visitor does. Telling it which check it failed is telling it what to fix.
 *
 * The acknowledgement matters as much as the write. A comment lands in
 * moderation and does *not* appear, so without a sentence saying so the visitor
 * would read a successful submission as a broken one and post again.
 */
export interface CommentComposerProps {
  targetType: 'article' | 'bilan';
  targetId: string;
}

export default function CommentComposer({ targetType, targetId }: CommentComposerProps) {
  const [body, setBody] = useState('');
  const [name, setName] = useState('');
  const [opened, setOpened] = useState(false);
  const [status, setStatus] = useState<'open' | 'pending' | 'queued'>('open');
  const [error, setError] = useState<string>();

  // A ref, not state: it is stamped once at mount and must survive every
  // keystroke without re-rendering anything.
  const openedAt = useRef(Date.now());
  const trap = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === 'pending' || !body.trim()) return;

    setStatus('pending');
    setError(undefined);
    try {
      await postComment({
        targetType,
        targetId,
        // The placeholder says the name is optional.
        author: name.trim() || 'Anonyme',
        body: body.trim(),
        trap: trap.current?.value ?? '',
        openedAt: openedAt.current,
      });
      setStatus('queued');
    } catch (cause: unknown) {
      setStatus('open');
      // "Réessayez" would be the wrong advice to someone who posted too much.
      setError(cause instanceof ApiError && cause.status === 429 ? cause.message : FAILED);
    }
  }

  if (status === 'queued') {
    return (
      <p className={styles.ok} role="status">
        <SiteIcon name="check" />
        Merci ! Votre commentaire paraîtra après relecture.
      </p>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit} data-testid="comment-composer">
      <textarea
        className={styles.field}
        rows={3}
        placeholder="Votre commentaire"
        aria-label="Votre commentaire"
        value={body}
        onFocus={() => setOpened(true)}
        onChange={(event) => setBody(event.target.value)}
      />
      <Honeypot ref={trap} />
      {opened && (
        <div className={styles.row}>
          <input
            type="text"
            className={styles.field}
            placeholder="Votre nom (facultatif)"
            aria-label="Votre nom, facultatif"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            type="submit"
            className={styles.btn}
            disabled={status === 'pending' || !body.trim()}
          >
            {status === 'pending' ? 'Envoi…' : 'Envoyer'}
          </button>
        </div>
      )}
      {error && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
