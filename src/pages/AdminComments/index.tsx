import { useEffect, useRef, useState } from 'react';
import Message from './Message';
import { useAdminComments, type ModerationComment } from '../../api/admin';
import { onCommentsChanged } from '../../api/adminEvents';
import { deleteComment, replyToComment, setCommentStatus } from '../../api/mutations';
import { useAdminShell } from '../../components/layout/adminShell';
import { FailedNote, Loading, Segments, Skeleton } from '../../components/ui';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminComments.module.css';

const FIRST = 5;
const MORE = 20;

type Tab = 'pending' | 'approved';

export default function AdminCommentsPage() {
  const { toast } = useAdminShell();
  const [tab, setTab] = useState<Tab>('pending');
  const [shown, setShown] = useState(FIRST);
  const { data, status, reload } = useAdminComments(tab, 1, shown);
  /** Deleted on screen, not yet on file: the toast's "Annuler" is still there. */
  const [leaving, setLeaving] = useState<string[]>([]);
  const [failed, setFailed] = useState<string>();
  const [writing, setWriting] = useState<string>();

  useEffect(() => onCommentsChanged(reload), [reload]);

  // Switching tabs keeps the previous answer until the next one lands: it must
  // not be shown as the other tab's.
  const shownTab = useRef<Tab>();
  if (status === 'ready') shownTab.current = tab;
  const ready = shownTab.current === tab ? data : undefined;

  const items = (ready?.items ?? []).filter((item) => !leaving.includes(item.id));
  const pending = Math.max(
    0,
    (data?.pending ?? 0) -
      (tab === 'pending' ? leaving.filter((id) => data?.items.some((i) => i.id === id)).length : 0),
  );

  /** Runs a write; says under the message when nothing changed. */
  async function attempt(id: string, write: () => Promise<unknown>): Promise<boolean> {
    setFailed(undefined);
    try {
      await write();
      return true;
    } catch {
      setFailed(id);
      return false;
    }
  }

  async function publish({ id }: ModerationComment) {
    if (!(await attempt(id, () => setCommentStatus(id, 'approved')))) return;
    toast('Commentaire en ligne.', {
      undo: () => void attempt(id, () => setCommentStatus(id, 'pending')),
    });
  }

  function remove({ id }: ModerationComment) {
    const back = () => setLeaving((previous) => previous.filter((other) => other !== id));
    setFailed(undefined);
    setLeaving((previous) => [...previous, id]);
    toast('Commentaire supprimé.', {
      undo: back,
      onExpire: () => {
        deleteComment(id).catch(() => {
          back();
          setFailed(id);
        });
      },
    });
  }

  async function reply({ id, status: state }: ModerationComment, body: string): Promise<boolean> {
    const sent = await attempt(id, async () => {
      // The answer first: should the second write fail, nothing shows on the site.
      await replyToComment(id, body);
      if (state === 'pending') await setCommentStatus(id, 'approved');
    });
    reload();
    if (!sent) return false;
    setWriting(undefined);
    toast('Réponse en ligne.');
    return true;
  }

  return (
    <div className={site.enter} data-testid="admin-comments-page">
      <div className={admin.phead}>
        <h1 className={`${site.h1} ${site.mid}`}>Commentaires</h1>
        <Segments
          label="État"
          options={[
            { id: 'pending', label: pending > 0 ? `À relire ${pending}` : 'À relire' },
            { id: 'approved', label: 'En ligne' },
          ]}
          value={tab}
          onChange={(next) => {
            setTab(next);
            setShown(FIRST);
            setWriting(undefined);
            setFailed(undefined);
          }}
        />
      </div>

      {status === 'error' ? (
        <FailedNote text="Les commentaires n’ont pas pu se charger." onRetry={reload} />
      ) : !ready ? (
        <Loading className={admin.lines}>
          {['34%', '57%', '50%', '43%'].map((width) => (
            <div key={width} className={styles.message}>
              <Skeleton width="240px" height={13} />
              <Skeleton width={width} height={18} />
              <Skeleton width="180px" height={40} style={{ borderRadius: 999, marginTop: 6 }} />
            </div>
          ))}
        </Loading>
      ) : items.length === 0 ? (
        <div className={site.note}>
          <p className={site.lead}>
            {tab === 'pending' ? 'Rien à relire.' : 'Aucun commentaire en ligne.'}
          </p>
        </div>
      ) : (
        <>
          <div className={admin.lines}>
            {items.map((item) => (
              <Message
                key={item.id}
                comment={item}
                failed={failed === item.id}
                writing={writing === item.id}
                onWrite={() => setWriting(writing === item.id ? undefined : item.id)}
                onPublish={() => publish(item)}
                onDelete={() => remove(item)}
                onReply={(body) => reply(item, body)}
              />
            ))}
          </div>
          {ready.items.length < ready.total && (
            <div className={admin.more}>
              <button
                type="button"
                className={`${site.btn} ${site.btnLine}`}
                disabled={status === 'loading'}
                onClick={() => setShown((count) => count + MORE)}
              >
                Afficher plus
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
