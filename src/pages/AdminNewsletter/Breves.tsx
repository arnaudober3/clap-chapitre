import { useCallback, useEffect, useRef, useState } from 'react';
import type { Breve } from '../../../shared/content';
import { fetchImage, saveBreves, uploadImage } from '../../api/mutations';
import { notifyContentChanged } from '../../api/adminEvents';
import { useAdminShell } from '../../components/layout/adminShell';
import { Cover, MoreMenu, SiteIcon } from '../../components/ui';
import { MEDIUM_LABEL } from '../../media';
import { monthDesign } from '../../newsletter';
import BreveCard, { type BreveText } from './BreveCard';
import { Picture, type Month } from './MailPreview';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminNewsletter.module.css';

/** What the server accepts in one month. */
const MOST = 20;

/** The open card: the id of a brève, or this for the one being added. */
export const NEW = 'new';

type Unstored = Omit<Breve, 'id'> & { id?: string };

/**
 * "En bref", the e-mail's second sheet, and where its brèves are written: they
 * exist nowhere else. Read-only once the e-mail has left.
 */
export default function Breves({
  bilanId,
  month,
  stored,
  readOnly,
  editing,
  onEditing,
}: {
  bilanId: string;
  month: Month;
  stored: Breve[];
  readOnly: boolean;
  editing: string | undefined;
  onEditing(id: string | undefined): void;
}) {
  const { toast, leave } = useAdminShell();
  const { breves, write, mounted } = useBreves(bilanId, stored);
  const { rabat, timbre } = monthDesign(month.year, month.month);

  /* The button that opened a card, or moved a row, gets the focus back. */
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<string>();
  useEffect(() => {
    if (!focus) return;
    root.current?.querySelector<HTMLElement>(`[data-focus="${focus}"] button`)?.focus();
    setFocus(undefined);
  }, [focus]);

  function open(id: string) {
    if (editing) leave(() => onEditing(id));
    else onEditing(id);
  }

  function close(id: string) {
    onEditing(undefined);
    setFocus(id === NEW ? 'add' : `edit-${id}`);
  }

  async function store(id: string, text: BreveText): Promise<true> {
    const after = await write((list) =>
      id === NEW
        ? [...list, text]
        : list.map((breve) => (breve.id === id ? { ...breve, ...text } : breve)),
    );
    close(id === NEW ? after[after.length - 1].id : id);
    return true;
  }

  async function move(id: string, step: -1 | 1) {
    try {
      await write((list) => {
        const from = list.findIndex((breve) => breve.id === id);
        const moved = [...list];
        moved.splice(from + step, 0, ...moved.splice(from, 1));
        return moved;
      });
      setFocus(`more-${id}`);
    } catch {
      toast('La brève n’a pas bougé. Réessayez.');
    }
  }

  /** The server sweeps the cover at once; "Annuler" sends the same bytes back first. */
  async function remove(breve: Breve, place: number) {
    let image: Blob | undefined;
    try {
      image = breve.cover ? await fetchImage(breve.cover) : undefined;
      await write((list) => list.filter(({ id }) => id !== breve.id));
    } catch {
      toast('La brève n’est pas retirée. Réessayez.');
      return;
    }
    setFocus('add');
    toast('Brève retirée.', {
      undo: () => {
        void (async () => {
          try {
            if (image) await uploadImage(image);
            await write((list) => [...list.slice(0, place), breve, ...list.slice(place)]);
            // The page was left meanwhile: another copy of it may be on screen.
            if (!mounted.current) notifyContentChanged();
          } catch {
            toast('La brève n’est pas revenue. Réessayez.');
          }
        })();
      },
    });
  }

  const card = (id: string, breve?: Breve) => (
    <BreveCard
      key={`card-${id}`}
      breve={breve}
      onSave={(text) => store(id, text)}
      onCancel={() => close(id)}
    />
  );

  const add = (
    <div data-focus="add">
      <button type="button" className={admin.link} onClick={() => open(NEW)}>
        <SiteIcon name="plus" size={20} />
        Ajouter une brève
      </button>
    </div>
  );

  if (breves.length === 0 && editing !== NEW) {
    if (readOnly) return null;
    return (
      <div className={styles.none} ref={root} data-testid="breves-none">
        <h2 className={site.h2}>En bref</h2>
        <p className={site.small}>
          Seulement dans ce courrier. Rien n’apparaît tant qu’il n’y a pas de brève.
        </p>
        {add}
      </div>
    );
  }

  return (
    <div className={styles.sheet} ref={root} data-testid="breves">
      <Picture file={rabat} height={76} />
      <div className={styles.bref}>
        <div>
          <h2 className={styles.brefTitle}>En bref</h2>
          <p>Seulement dans ce courrier</p>
        </div>
        <Picture file={timbre} width={110} height={127} className={styles.stamp} />
      </div>
      <div className={styles.breves}>
        <ul>
          {breves.map((breve, index) =>
            editing === breve.id ? (
              card(breve.id, breve)
            ) : (
              <li
                key={breve.id}
                className={`${styles.work} ${styles.breve} ${breve.cover ? '' : styles.bare}`}
                data-testid="breve"
              >
                {breve.cover && <Cover cover={breve.cover} />}
                <div>
                  <div className={styles.breveHead}>
                    <div>
                      <span className={`${site.small} ${site.med}`}>
                        {MEDIUM_LABEL[breve.medium]}
                      </span>
                      <span className={`${admin.ttl} ${styles.workTitle}`}>{breve.title}</span>
                    </div>
                    {!readOnly && (
                      <div className={styles.controls}>
                        <span data-focus={`edit-${breve.id}`}>
                          <button
                            type="button"
                            className={site.icon}
                            aria-label={`Modifier ${breve.title}`}
                            onClick={() => open(breve.id)}
                          >
                            <SiteIcon name="pen" size={20} />
                          </button>
                        </span>
                        <span data-focus={`more-${breve.id}`}>
                          <MoreMenu label={`Déplacer ou retirer ${breve.title}`}>
                            {index > 0 && (
                              <button
                                type="button"
                                className={site.panelEntry}
                                onClick={() => void move(breve.id, -1)}
                              >
                                Monter
                              </button>
                            )}
                            {index < breves.length - 1 && (
                              <button
                                type="button"
                                className={site.panelEntry}
                                onClick={() => void move(breve.id, 1)}
                              >
                                Descendre
                              </button>
                            )}
                            <button
                              type="button"
                              className={`${site.panelEntry} ${admin.del}`}
                              onClick={() => void remove(breve, index)}
                            >
                              Retirer
                            </button>
                          </MoreMenu>
                        </span>
                      </div>
                    )}
                  </div>
                  <p className={styles.words}>{breve.body}</p>
                </div>
              </li>
            ),
          )}
          {editing === NEW && card(NEW)}
        </ul>
        {!readOnly && editing !== NEW && breves.length < MOST && (
          <div className={styles.add}>{add}</div>
        )}
      </div>
    </div>
  );
}

/**
 * The list as the server last answered it. Every write sends the whole of it, so
 * they go one at a time, each from what the one before left.
 */
function useBreves(bilanId: string, stored: Breve[]) {
  const [breves, setBreves] = useState(stored);
  const latest = useRef(stored);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const mounted = useRef(true);

  useEffect(() => {
    latest.current = stored;
    setBreves(stored);
  }, [stored]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const write = useCallback(
    (change: (list: Unstored[]) => Unstored[]): Promise<Breve[]> => {
      const run = queue.current.then(async () => {
        const answer = await saveBreves(bilanId, change(latest.current));
        latest.current = answer.breves;
        setBreves(answer.breves);
        return answer.breves;
      });
      queue.current = run.catch(() => undefined);
      return run;
    },
    [bilanId],
  );

  return { breves, write, mounted };
}
