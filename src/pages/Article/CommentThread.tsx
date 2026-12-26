import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { CommentComposer, ReplyComposer } from '../../components/ui';
import { commentsLabel } from '../../format';
import type { Comment } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import styles from './Article.module.css';

/** Total comment count: top-level entries plus any nested replies. */
function countComments(entries: Comment[]): number {
  return entries.reduce((total, entry) => total + 1 + (entry.reply ? 1 : 0), 0);
}

/** Name and date over the text; the author's own say who is speaking instead. */
function Words({ entry }: { entry: Comment }) {
  const aside = entry.isAuthor ? 'l’autrice' : entry.date;
  return (
    <>
      <p className={site.small}>
        <b className={styles.commentName}>{entry.author}</b>
        {aside && ` · ${aside}`}
      </p>
      <p className={styles.commentText}>{entry.body}</p>
    </>
  );
}

function Entry({
  entry,
  onReplied,
}: {
  entry: Comment;
  onReplied: (parentId: string, reply: Comment) => void;
}) {
  const { status } = useAuth();
  const [replying, setReplying] = useState(false);
  // Only a signed-in editor may answer, and only once: the thread renders a
  // single reply, so a second one would have nowhere to go.
  const canReply = !entry.isAuthor && !entry.reply && status === 'authenticated';

  return (
    <div className={styles.comment} data-testid="comment-entry">
      <Words entry={entry} />
      {/* Hidden while the composer is open, so the two "Répondre" labels are
          never both on screen at once. */}
      {canReply && !replying && (
        <button type="button" className={site.quiet} onClick={() => setReplying(true)}>
          Répondre
        </button>
      )}
      {replying && (
        <ReplyComposer
          commentId={entry.id}
          onCancel={() => setReplying(false)}
          onReplied={(reply) => {
            setReplying(false);
            onReplied(entry.id, reply);
          }}
        />
      )}
      {entry.reply && (
        <div className={styles.reply} data-testid="comment-reply">
          <Words entry={entry.reply} />
        </div>
      )}
    </div>
  );
}

/**
 * The comments of an avis — approved entries only, already nested by
 * `/api/articles/:id` — then the form.
 *
 * A comment sent lands in moderation rather than in the thread, which is why the
 * composer answers with a sentence saying so.
 */
export default function CommentThread({
  comments: fetched,
  articleId,
}: {
  comments: Comment[];
  articleId: string;
}) {
  // Local so an admin reply — approved on the spot, unlike a visitor's — can
  // join the thread immediately instead of waiting on a refetch.
  const [comments, setComments] = useState(fetched);
  useEffect(() => setComments(fetched), [fetched]);

  function handleReplied(parentId: string, reply: Comment) {
    setComments((current) =>
      current.map((entry) => (entry.id === parentId ? { ...entry, reply } : entry)),
    );
  }

  return (
    <section className={styles.block} data-testid="article-comments">
      <h2 className={site.h2}>{commentsLabel(countComments(comments))}</h2>
      {comments.length > 0 && (
        <div className={styles.thread}>
          {comments.map((entry) => (
            <Entry key={entry.id} entry={entry} onReplied={handleReplied} />
          ))}
        </div>
      )}
      <CommentComposer targetType="article" targetId={articleId} />
    </section>
  );
}
