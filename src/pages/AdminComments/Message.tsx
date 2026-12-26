import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteIcon } from '../../components/ui';
import { dayLabel } from '../../format';
import { instantDay } from '../../newsletter';
import type { ModerationComment } from '../../api/admin';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminComments.module.css';

export interface MessageProps {
  comment: ModerationComment;
  /** The last thing tried on it did not go through. */
  failed: boolean;
  /** Its answer is being written. */
  writing: boolean;
  onWrite(): void;
  onPublish(): Promise<void>;
  onDelete(): void;
  /** Resolves to whether the answer was sent. */
  onReply(body: string): Promise<boolean>;
}

export default function Message({
  comment,
  failed,
  writing,
  onWrite,
  onPublish,
  onDelete,
  onReply,
}: MessageProps) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const waiting = comment.status === 'pending';
  const day = comment.createdAt
    ? instantDay(comment.createdAt)
    : comment.date && dayLabel(comment.date);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    await action();
    setBusy(false);
  }

  return (
    <article className={styles.message} data-testid="moderation-comment">
      <p className={`${site.small} ${styles.where}`}>
        <b className={admin.ink}>{comment.author}</b>
        {day && ` · ${day}`} ·{' '}
        <Link
          to={
            comment.targetType === 'bilan'
              ? `/admin/coups-de-coeur/${comment.targetId}`
              : `/admin/articles/${comment.targetId}`
          }
        >
          {comment.targetTitle}
        </Link>
      </p>
      <p className={styles.body}>{comment.body}</p>
      {comment.reply && (
        <p className={`${site.small} ${styles.reply}`}>
          <b className={admin.ink}>Marie-Zoé</b> · {comment.reply}
        </p>
      )}

      <div className={styles.actions}>
        {waiting && (
          <button
            type="button"
            className={`${site.btn} ${site.btnLine}`}
            disabled={busy}
            onClick={() => void run(onPublish)}
          >
            <SiteIcon name="check" size={20} />
            Publier
          </button>
        )}
        {comment.canReply && (
          <button type="button" className={site.quiet} aria-expanded={writing} onClick={onWrite}>
            Répondre
          </button>
        )}
        <button
          type="button"
          className={`${site.quiet} ${admin.del}`}
          disabled={busy}
          onClick={onDelete}
        >
          Supprimer
        </button>
      </div>

      {writing && comment.canReply && (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (answer.trim()) void run(() => onReply(answer.trim()));
          }}
        >
          <textarea
            className={site.field}
            rows={2}
            aria-label="Votre réponse"
            placeholder="Votre réponse"
            autoFocus
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
          />
          <button type="submit" className={site.btn} disabled={busy || !answer.trim()}>
            {waiting ? 'Publier et répondre' : 'Répondre'}
          </button>
        </form>
      )}

      {failed && (
        <p className={site.err} role="alert">
          Rien n’a changé. Réessayez.
        </p>
      )}
    </article>
  );
}
