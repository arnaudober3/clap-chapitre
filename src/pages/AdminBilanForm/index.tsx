import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAdminBilan, useNextBilanMonth, type BilanMonth } from '../../api/admin';
import { notifyContentChanged } from '../../api/adminEvents';
import {
  deleteBilan,
  saveBilan,
  scheduleNewsletter,
  type BilanPayload,
  type SavedBilan,
} from '../../api/mutations';
import { useDraft } from '../../api/useDraft';
import { useMutation } from '../../api/useMutation';
import { useAdminShell, useUnsaved } from '../../components/layout/adminShell';
import {
  ArticlePicker,
  Cover,
  EditorBar,
  FailedNote,
  Loading,
  SiteIcon,
  Skeleton,
} from '../../components/ui';
import { monthName } from '../../format';
import { MEDIUM_LABEL } from '../../media';
import { slotLabel, slotOf } from '../../newsletter';
import { moveByOne } from '../../reorder';
import { accrocheOf } from '../../sections';
import type { Bilan, BilanMail, PublishedArticle } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';

type Status = 'draft' | 'published';

/** A booked e-mail comes back with the month it was cancelled with. */
async function rebook(id: string, cancelled: SavedBilan['cancelled']) {
  if (!cancelled) return;
  const slot = slotOf(cancelled.scheduledAt);
  await scheduleNewsletter(id, cancelled.subject, slot.date, slot.time);
}

function BilanForm({
  month,
  bilan,
  stored,
  onCreated,
}: {
  month: BilanMonth;
  bilan?: Bilan;
  stored?: BilanMail | null;
  onCreated: (id: string) => void;
}) {
  const navigate = useNavigate();
  const { toast, ask } = useAdminShell();
  const name = bilan?.monthLabel ?? monthName(month.month);
  const fullName = `${name} ${month.year}`;

  const [exists, setExists] = useState(bilan !== undefined);
  const [mood, setMood] = useState(bilan?.mood ?? '');
  const [picks, setPicks] = useState<PublishedArticle[]>(bilan?.avis ?? []);
  const [status, setStatus] = useState<Status>(bilan?.status ?? 'draft');
  const [mail, setMail] = useState(stored ?? null);
  const [missing, setMissing] = useState(false);

  const draft = useDraft();
  const save = useMutation(saveBilan);
  const live = status === 'published';
  const sent = mail !== null && 'sentAt' in mail;
  const booked = mail !== null && 'scheduledAt' in mail ? mail : undefined;

  function changePicks(next: PublishedArticle[]) {
    setPicks(next);
    draft.touch();
  }

  function payload(next: Status, publishedAt?: string): BilanPayload {
    return {
      id: month.id,
      monthLabel: name,
      // The e-mail's subject starts from it; the page itself is headed by the month.
      title: bilan?.title ?? fullName,
      mood: mood.trim() || undefined,
      status: next,
      avis: picks.map((item) => item.id),
      publishedAt,
    };
  }

  async function store(next: Status, publishedAt?: string): Promise<SavedBilan | undefined> {
    if (next === 'published' && picks.length === 0) {
      setMissing(true);
      return undefined;
    }
    const saved = draft.watch();
    const result = await save.run(exists ? month.id : undefined, payload(next, publishedAt));
    if (!result) return undefined;
    saved();
    setStatus(next);
    setMissing(false);
    if (result.cancelled) setMail(null);
    if (!exists) {
      setExists(true);
      onCreated(result.id);
      navigate(`/admin/coups-de-coeur/${result.id}`, { replace: true });
    }
    return result;
  }

  async function publish() {
    if (await store('published')) toast(`${name} est en ligne.`);
  }

  // The toast that offers to undo an unpublication outlives this render, and
  // possibly this page.
  const latest = useRef(store);
  latest.current = store;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function unpublish() {
    const mailBefore = mail;
    const result = await store('draft');
    if (!result) return;
    const publishedAt = result.publishedAt ?? undefined;
    const previous = payload('published', publishedAt);

    toast(
      `${name} n’est plus en ligne${result.cancelled ? ', son départ est annulé' : ''}.`,
      {
        undo: async () => {
          try {
            if (mounted.current) {
              if (!(await latest.current('published', publishedAt))) return;
            } else {
              await saveBilan(month.id, previous);
            }
          } catch {
            toast(`${name} n’a pas pu être remis en ligne.`);
            return;
          }
          try {
            await rebook(month.id, result.cancelled);
            setMail(mailBefore);
          } catch {
            toast(`${name} est en ligne, mais son courrier n’est plus programmé.`);
          }
          notifyContentChanged();
        },
      },
    );
  }

  function askDelete() {
    ask({
      title: `Supprimer ${fullName.toLowerCase()} ?`,
      text: `Les articles choisis restent en ligne.${
        booked
          ? ` Le courrier prévu ${slotLabel(slotOf(booked.scheduledAt))} ne partira pas.`
          : ''
      }`,
      ok: 'Supprimer',
      danger: true,
      onOk: () => {
        deleteBilan(month.id).then(
          () => {
            navigate('/admin/coups-de-coeur');
            toast(`${fullName} supprimé.`);
          },
          () => toast(`${fullName} n’a pas été supprimé. Réessayez.`),
        );
      },
    });
  }

  useUnsaved(draft.dirty, async () => Boolean(await store(status)));

  return (
    <div className={site.enter} data-testid="admin-bilan-form">
      <div className={`${admin.edpage} ${admin.narrow}`}>
        <EditorBar
          back={{ to: '/admin/coups-de-coeur', label: 'Coups de cœur' }}
          dirty={draft.dirty}
          pending={save.pending}
          error={save.error}
          savedAt={draft.savedAt}
          live={live}
          onSave={() => void store(status)}
          publish={live ? undefined : { label: 'Publier le mois', onClick: () => void publish() }}
          next={
            live && !sent
              ? { to: `/admin/courrier-du-mois?mois=${month.id}`, label: 'Préparer le courrier' }
              : undefined
          }
          more={
            exists && (
              <>
                {live && (
                  <>
                    <Link className={site.panelEntry} to={`/coups-de-coeur?mois=${month.id}`}>
                      Voir sur le site
                    </Link>
                    <button
                      type="button"
                      className={site.panelEntry}
                      disabled={save.pending}
                      onClick={() => void unpublish()}
                    >
                      Dépublier le mois
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className={`${site.panelEntry} ${admin.del}`}
                  disabled={save.pending}
                  onClick={askDelete}
                >
                  Supprimer le mois
                </button>
              </>
            )
          }
        />

        <div className={admin.monthHead}>
          <h1 className={`${site.h1} ${site.mid}`}>{fullName}</h1>
          {!live && <span className={admin.pill}>Brouillon</span>}
        </div>

        <div>
          <div className={admin.f}>
            <label htmlFor="bilan-mood">Humeur du mois</label>
            <textarea
              id="bilan-mood"
              className={`${site.field} ${admin.serif}`}
              rows={2}
              value={mood}
              placeholder="Une ou deux phrases sur le mois"
              onChange={(event) => {
                setMood(event.target.value);
                draft.touch();
              }}
            />
          </div>

          <div className={admin.f}>
            <span className={admin.lab}>Choix du mois</span>
            {picks.length > 0 && (
              <div className={admin.lines}>
                {picks.map((item, index) => {
                  const place = `${item.title}, ${index + 1} sur ${picks.length}`;
                  return (
                    <div key={item.id} className={admin.pick} data-testid="bilan-pick">
                      <Cover cover={item.cover} />
                      <span>
                        <Link
                          to={`/admin/articles/${item.id}`}
                          className={admin.ttl}
                          title="Ouvrir l’article"
                        >
                          {item.title}
                        </Link>
                        <span className={`${site.small} ${admin.block}`}>
                          {MEDIUM_LABEL[item.medium]} · {accrocheOf(item)}
                        </span>
                      </span>
                      <span className={admin.moves}>
                        <button
                          type="button"
                          className={site.icon}
                          aria-label={`Monter ${place}`}
                          disabled={index === 0}
                          onClick={() => changePicks(moveByOne(picks, item.id, -1))}
                        >
                          <SiteIcon name="up" size={20} />
                        </button>
                        <button
                          type="button"
                          className={site.icon}
                          aria-label={`Descendre ${place}`}
                          disabled={index === picks.length - 1}
                          onClick={() => changePicks(moveByOne(picks, item.id, 1))}
                        >
                          <SiteIcon name="chevron" size={20} />
                        </button>
                        <button
                          type="button"
                          className={site.icon}
                          aria-label={`Retirer ${item.title}`}
                          title="Retirer"
                          onClick={() =>
                            changePicks(picks.filter((other) => other.id !== item.id))
                          }
                        >
                          <SiteIcon name="close" size={20} />
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            {picks.length === 0 &&
              (missing ? (
                <p className={site.err} role="alert">
                  Il faut au moins un choix.
                </p>
              ) : (
                <p className={site.small}>Aucun choix pour l’instant.</p>
              ))}
            <ArticlePicker
              exclude={picks.map((item) => item.id)}
              onPick={(article) => changePicks([...picks, article])}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function MonthSkeleton() {
  return (
    <Loading className={`${admin.narrow} ${admin.loading}`}>
      <Skeleton width="220px" height={44} />
      <Skeleton height={84} style={{ margin: '40px 0 36px' }} />
      <div className={admin.lines}>
        {['40%', '30%', '46%'].map((width) => (
          <div key={width} className={admin.pick}>
            <div className={`${site.cover} ${site.sk}`} data-poster="" />
            <Skeleton width={width} height={18} />
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** `/admin/coups-de-coeur/nouveau` — the month that has just ended — and `/:id`. */
export default function AdminBilanFormPage() {
  const { id } = useParams();
  // The form that has just created its month keeps going under its new address.
  const [created, setCreated] = useState<string>();
  const isNew = !id || id === created;
  const next = useNextBilanMonth();
  const { data, notFound, status, reload } = useAdminBilan(isNew ? undefined : id);

  // Once created, the month is no longer the next one: keep the one it started from.
  const start = useRef<BilanMonth>();
  if (isNew && next.data && !start.current) start.current = next.data;

  if (isNew) {
    if (start.current) {
      return <BilanForm key="nouveau" month={start.current} onCreated={setCreated} />;
    }
    if (next.status === 'error') return <Failed onRetry={next.reload} />;
    if (next.status === 'ready') return <Navigate to="/admin/coups-de-coeur" replace />;
    return <MonthSkeleton />;
  }
  if (notFound) return <Navigate to="/admin/coups-de-coeur" replace />;
  if (status === 'error') return <Failed onRetry={reload} />;
  if (!data || data.bilan.id !== id) return <MonthSkeleton />;
  return (
    <BilanForm
      key={id}
      month={data.bilan}
      bilan={data.bilan}
      stored={data.mail}
      onCreated={setCreated}
    />
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <>
      <div className={admin.phead}>
        <h1 className={`${site.h1} ${site.mid}`}>Coups de cœur</h1>
      </div>
      <FailedNote text="Le mois n’a pas pu se charger." onRetry={onRetry} />
    </>
  );
}
