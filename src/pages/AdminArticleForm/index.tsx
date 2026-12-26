import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import RichEditor from './RichEditor';
import SheetFields, { type Facts } from './SheetFields';
import MailField from './MailField';
import { useAdminArticle, useAdminNewsletter, type AdminArticle } from '../../api/admin';
import { notifyContentChanged } from '../../api/adminEvents';
import { ApiError } from '../../api/client';
import {
  announceSection,
  deleteArticle,
  saveArticle,
  type ArticlePayload,
  type SectionDates,
} from '../../api/mutations';
import { useDraft } from '../../api/useDraft';
import { useMutation } from '../../api/useMutation';
import { useAdminShell, useUnsaved } from '../../components/layout/adminShell';
import {
  EditorBar,
  FailedNote,
  Loading,
  SectionTabs,
  SiteIcon,
  Skeleton,
  sectionPanelProps,
} from '../../components/ui';
import { domToCritique, parseCritique } from '../../critique';
import { subscribersLabel } from '../../format';
import { domToRichText, parseRichText } from '../../richtext';
import {
  SECTION_KINDS,
  SECTION_OBJECT,
  sectionAgrees,
  sectionSubject,
  standIn,
  writtenAccroche,
} from '../../sections';
import type { Medium, SecondaryKind, SectionKind } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminArticleForm.module.css';

type Status = 'draft' | 'published';
type Statuses = Record<SectionKind, Status>;
interface SectionText {
  hook: string;
  body: string;
}

const SECONDARY: readonly SecondaryKind[] = ['opinion', 'resume'];

const HOOK_HINT: Record<SectionKind, string> = {
  critique: 'La question qui ouvre la critique',
  opinion: 'La question qui ouvre l’opinion',
  resume: 'La phrase qui ouvre le résumé',
};

/** "Drame · 1 h 47 · 2025" → three fields, whichever of them were filled. */
function splitFacts(genreMeta = ''): Facts {
  const parts = genreMeta.split(' · ').filter(Boolean);
  const year = /^\d{4}$/.test(parts[parts.length - 1] ?? '') ? parts.pop() : '';
  const length = parts.length > 1 || /^\d/.test(parts[0] ?? '') ? parts.pop() : '';
  return { genre: parts.join(' · '), length: length ?? '', year: year ?? '' };
}

function joinFacts(facts: Facts): string {
  return [facts.genre, facts.length, facts.year]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' · ');
}

/** What the server answered for each section, as the form edits it. */
function storedTexts(stored?: AdminArticle): Record<SectionKind, SectionText> {
  const title = stored?.article.title ?? '';
  const secondary = (kind: SecondaryKind): SectionText => {
    const entry = stored?.sections.find((section) => section.kind === kind);
    const body = entry?.body ?? '';
    return { hook: writtenAccroche(entry?.excerpt ?? '', body, title), body };
  };
  const body = stored?.article.body ?? '';
  return {
    critique: {
      hook:
        stored?.article.hook ?? writtenAccroche(stored?.article.excerpt ?? '', body, title),
      body,
    },
    opinion: secondary('opinion'),
    resume: secondary('resume'),
  };
}

function storedStatuses(stored?: AdminArticle): Statuses {
  const of = (kind: SecondaryKind) =>
    stored?.sections.find((section) => section.kind === kind)?.status ?? 'draft';
  return {
    critique: stored?.critiqueStatus ?? 'draft',
    opinion: of('opinion'),
    resume: of('resume'),
  };
}

/**
 * The article and its three sections. The bar's buttons act on the tab on screen;
 * a save always carries all three, because a PUT replaces the whole article.
 */
function ArticleForm({
  stored,
  onCreated,
}: {
  stored?: AdminArticle;
  onCreated: (id: string) => void;
}) {
  const article = stored?.article;
  const navigate = useNavigate();
  const location = useLocation();
  const { toast, ask } = useAdminShell();
  const subscribers = useAdminNewsletter().data?.stats.total;

  const [id, setId] = useState(article?.id);
  const [title, setTitle] = useState(article?.title ?? '');
  const [texts, setTexts] = useState(() => storedTexts(stored));
  const [forThoseWho, setForThoseWho] = useState(article?.forThoseWho ?? '');
  const [medium, setMedium] = useState<Medium | undefined>(article?.medium);
  const [facts, setFacts] = useState(() => splitFacts(article?.genreMeta));
  const [cover, setCover] = useState(article?.cover ?? '');
  const [related, setRelated] = useState(stored?.related ?? []);
  const [statuses, setStatuses] = useState(() => storedStatuses(stored));
  const [active, setActive] = useState<SectionKind>(() => {
    const from = (location.state as { section?: SectionKind } | null)?.section;
    return from && SECTION_KINDS.includes(from) ? from : 'critique';
  });
  const [notify, setNotify] = useState<Partial<Record<SectionKind, boolean>>>({});
  const [announcedAt, setAnnouncedAt] = useState(stored?.announcedAt ?? {});
  /** What the last attempt lacked. Each message goes as soon as its field is filled. */
  const [missing, setMissing] = useState<{ sheet: boolean; text?: SectionKind }>({ sheet: false });
  const [mailing, setMailing] = useState(false);

  const draft = useDraft();
  const save = useMutation(saveArticle);

  const live = statuses[active] === 'published';
  const online = SECTION_KINDS.some((kind) => statuses[kind] === 'published');
  const pending = save.pending || mailing;

  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    page.current?.querySelector('[data-invalid]')?.scrollIntoView?.({ block: 'center' });
  }, [missing]);

  function edit<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      draft.touch();
    };
  }

  function editText(patch: Partial<SectionText>) {
    setTexts((previous) => ({ ...previous, [active]: { ...previous[active], ...patch } }));
    draft.touch();
  }

  function isWritten(kind: SectionKind): boolean {
    return [texts[kind].hook, texts[kind].body, kind === 'critique' ? forThoseWho : ''].some(
      (value) => value.trim(),
    );
  }

  function payload(next: Statuses, dates?: SectionDates): ArticlePayload | undefined {
    if (!medium) return undefined;
    const { critique } = texts;
    // `excerpt` is what an article without an Accroche shows: never blank once online.
    const excerptOf = (kind: SectionKind) =>
      texts[kind].hook.trim() ||
      (next[kind] === 'published' || (kind === 'critique' && isWritten(kind))
        ? standIn(texts[kind].body, title)
        : '');

    return {
      title: title.trim(),
      medium,
      cover,
      excerpt: excerptOf('critique'),
      status: next.critique,
      sections: SECONDARY.map((kind) => ({
        kind,
        status: next[kind],
        excerpt: excerptOf(kind),
        body: texts[kind].body.trim(),
      })),
      hook: critique.hook.trim() || undefined,
      forThoseWho: forThoseWho.trim() || undefined,
      body: critique.body.trim() || undefined,
      genreMeta: joinFacts(facts) || undefined,
      related: related.map((item) => ({ id: item.id, note: item.note.trim() })),
      dates,
      // Written before these had a field of their own, or by hand: kept as stored.
      readingTime: article?.readingTime,
      pullQuote: article?.pullQuote,
      relatedToTitle: article?.relatedTo?.title,
      relatedToNote: article?.relatedTo?.note,
    };
  }

  /** Says what is missing before anything is sent. `publishing` is held to more. */
  function isComplete(next: Statuses, publishing: boolean): boolean {
    const blank = SECTION_KINDS.find(
      (kind) =>
        next[kind] === 'published' &&
        !texts[kind].body.trim() &&
        // An old critique may live on its Accroche alone.
        (kind !== 'critique' || (publishing && kind === active)),
    );
    if (title.trim() && medium && !blank) return true;
    setMissing({ sheet: true, text: blank });
    if (blank) setActive(blank);
    return false;
  }

  /** Stores everything on screen, with `kind` in the given state. */
  async function store(
    status: Status,
    { kind = active, dates }: { kind?: SectionKind; dates?: SectionDates } = {},
  ): Promise<{ id: string; dates?: SectionDates } | undefined> {
    const next = { ...statuses, [kind]: status };
    if (!isComplete(next, status !== statuses[kind])) return undefined;
    const data = payload(next, dates);
    if (!data) return undefined;

    const saved = draft.watch();
    const result = await save.run(id, data);
    if (!result) return undefined;
    saved();
    setStatuses(next);
    setMissing({ sheet: false });
    if (!id) {
      setId(result.id);
      onCreated(result.id);
      navigate(`/admin/articles/${result.id}`, { replace: true });
    }
    return result;
  }

  async function publish() {
    const kind = active;
    const result = await store('published');
    if (!result) return;
    const mail = await announce(result.id, kind);
    toast(
      mail === undefined
        ? `${sectionSubject(kind)} est en ligne.`
        : `${sectionSubject(kind)} est en ligne, ${mail}`,
    );
  }

  async function update() {
    const kind = active;
    const result = await store(statuses[active]);
    if (!result || statuses[kind] !== 'published') return;
    const mail = await announce(result.id, kind);
    if (mail) toast(mail.charAt(0).toUpperCase() + mail.slice(1));
  }

  /**
   * Mails the section when it was asked for, once the save it follows has landed:
   * a failed e-mail never fails a save. Returns how it went, as a sentence's end.
   */
  async function announce(articleId: string, kind: SectionKind): Promise<string | undefined> {
    if (!notify[kind] || announcedAt[kind]) return undefined;
    setMailing(true);
    try {
      const sent = await announceSection(articleId, kind);
      setAnnouncedAt((previous) => ({ ...previous, [kind]: sent.sentAt }));
      const lost = sent.failureCount > 0 ? `, ${sent.failureCount} non remis` : '';
      return `e-mail parti à ${subscribersLabel(sent.recipientCount)}${lost}.`;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setNotify((previous) => ({ ...previous, [kind]: false }));
        return 'e-mail déjà parti.';
      }
      // Still ticked, and something left to save: the button is there to try again.
      draft.touch();
      return 'e-mail non parti. Réessayez.';
    } finally {
      setMailing(false);
    }
  }

  /** Runs `then`, after a question when it is going to write to everyone. */
  function confirmMail(status: Status, then: () => Promise<void>) {
    const next = { ...statuses, [active]: status };
    const mails = status === 'published' && notify[active] && !announcedAt[active];
    if (!mails || !isComplete(next, !live)) {
      void then();
      return;
    }
    const readers = subscribers === undefined ? 'les abonné·es' : subscribersLabel(subscribers);
    ask({
      title: `${live ? 'Mettre à jour' : 'Publier'} et prévenir ${readers} ?`,
      text: 'L’e-mail part tout de suite. Il ne pourra pas être rattrapé.',
      ok: live ? 'Mettre à jour et envoyer' : 'Publier et envoyer',
      onOk: () => void then(),
    });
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
    const kind = active;
    const before = statuses;
    const result = await store('draft');
    if (!result) return;
    const { dates } = result;
    const previous = payload(before, dates);

    toast(`${sectionSubject(kind)} n’est plus en ligne.`, {
      undo: async () => {
        if (mounted.current) {
          setActive(kind);
          if (!(await latest.current('published', { kind, dates }))) return;
        } else if (previous) {
          const done = await saveArticle(result.id, previous).catch(() => undefined);
          if (!done) {
            toast(`${sectionSubject(kind)} n’a pas pu être ${sectionAgrees(kind, 'remis')} en ligne.`);
            return;
          }
        }
        notifyContentChanged();
      },
    });
  }

  function askDelete() {
    if (!id) return;
    ask({
      title: `Supprimer « ${title.trim() || 'cet article'} » ?`,
      text: 'Ses trois sections, ses j’aime et ses commentaires disparaîtront. C’est définitif.',
      ok: 'Supprimer',
      danger: true,
      onOk: () => {
        deleteArticle(id).then(
          () => {
            navigate('/admin/articles');
            toast('Article supprimé.');
          },
          () => toast('L’article n’a pas été supprimé. Réessayez.'),
        );
      },
    });
  }

  useUnsaved(draft.dirty, async () => Boolean(await store(statuses[active])));

  const titleMissing = missing.sheet && !title.trim();
  const textMissing = missing.text === active && !texts[active].body.trim();
  const richText =
    active === 'critique'
      ? { parse: parseCritique, serialize: domToCritique }
      : { parse: parseRichText, serialize: (root: Node) => domToRichText(root) };

  return (
    <div className={site.enter} data-testid="admin-article-form" ref={page}>
      <div className={admin.edpage}>
        <EditorBar
          back={{ to: '/admin/articles', label: 'Articles' }}
          dirty={draft.dirty}
          pending={pending}
          error={save.error}
          savedAt={draft.savedAt}
          live={live}
          onSave={() => confirmMail(statuses[active], update)}
          publish={
            live
              ? undefined
              : {
                  label: `Publier ${SECTION_OBJECT[active]}`,
                  onClick: () => confirmMail('published', publish),
                }
          }
          more={
            id && (
              <>
                {online && (
                  <Link
                    className={site.panelEntry}
                    to={`/article/${id}${live ? `?section=${active}` : ''}`}
                  >
                    Voir sur le site
                  </Link>
                )}
                {live && (
                  <button
                    type="button"
                    className={site.panelEntry}
                    disabled={pending}
                    onClick={() => void unpublish()}
                  >
                    Dépublier {SECTION_OBJECT[active]}
                  </button>
                )}
                <button
                  type="button"
                  className={`${site.panelEntry} ${admin.del}`}
                  disabled={pending}
                  onClick={askDelete}
                >
                  Supprimer l’article
                </button>
              </>
            )
          }
        />

        <div className={admin.ed}>
          <div>
            <input
              className={styles.title}
              aria-label="Titre"
              placeholder="Titre de l’article"
              value={title}
              data-invalid={titleMissing || undefined}
              aria-invalid={titleMissing}
              onChange={(event) => edit(setTitle)(event.target.value)}
            />
            {titleMissing && (
              <p className={site.err} role="alert">
                Il manque le titre.
              </p>
            )}

            <SectionTabs
              label="Sections de l’article"
              kinds={SECTION_KINDS}
              selected={active}
              onSelect={setActive}
              idPrefix="editor"
              renderState={(kind) =>
                statuses[kind] === 'published' ? (
                  <span role="img" aria-label="en ligne">
                    <SiteIcon name="check" size={18} />
                  </span>
                ) : isWritten(kind) ? (
                  <span className={admin.pill}>Brouillon</span>
                ) : null
              }
            />

            <div {...sectionPanelProps('editor', active)}>
              <div className={admin.f}>
                <label htmlFor="section-hook">Accroche</label>
                <input
                  id="section-hook"
                  className={`${site.field} ${admin.serif}`}
                  value={texts[active].hook}
                  placeholder={HOOK_HINT[active]}
                  onChange={(event) => editText({ hook: event.target.value })}
                />
              </div>

              <div className={admin.f} data-invalid={textMissing || undefined}>
                <span className={admin.lab}>Texte</span>
                <RichEditor
                  key={active}
                  value={texts[active].body}
                  onChange={(body) => editText({ body })}
                  {...richText}
                />
              </div>
              {textMissing && (
                <p className={`${site.err} ${styles.textError}`} role="alert">
                  Il manque le texte.
                </p>
              )}

              {active === 'critique' && (
                <div className={admin.f}>
                  <label htmlFor="article-for-those-who">Pour ceux qui…</label>
                  <input
                    id="article-for-those-who"
                    className={site.field}
                    value={forThoseWho}
                    placeholder="Pour ceux qui aiment…"
                    onChange={(event) => edit(setForThoseWho)(event.target.value)}
                  />
                </div>
              )}
            </div>

            <MailField
              kind={active}
              live={live}
              announcedAt={announcedAt[active]}
              notify={notify[active] ?? false}
              onNotify={(next) => {
                setNotify((previous) => ({ ...previous, [active]: next }));
                draft.touch();
              }}
              subscribers={subscribers}
              testId={stored?.testSends ? id : undefined}
            />
          </div>

          <SheetFields
            articleId={id}
            cover={cover}
            onCover={edit(setCover)}
            medium={medium}
            onMedium={edit(setMedium)}
            mediumMissing={missing.sheet && !medium}
            facts={facts}
            onFacts={(patch) => {
              setFacts((previous) => ({ ...previous, ...patch }));
              draft.touch();
            }}
            related={related}
            onRelated={edit(setRelated)}
          />
        </div>
      </div>
    </div>
  );
}

function EditorSkeleton() {
  return (
    <Loading className={`${admin.ed} ${admin.loading}`}>
      <div>
        <Skeleton width="60%" height={48} />
        <Skeleton width="300px" height={20} style={{ margin: '32px 0', maxWidth: '100%' }} />
        <Skeleton height={48} />
        <Skeleton height={380} style={{ marginTop: 28 }} />
      </div>
      <div className={admin.side}>
        <Skeleton width="160px" height={240} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </div>
    </Loading>
  );
}

/** `/admin/articles/nouveau` and `/admin/articles/:id` — the same form. */
export default function AdminArticleFormPage() {
  const { id } = useParams();
  // The form that has just created its article keeps going under its new address.
  const [created, setCreated] = useState<string>();
  const isNew = !id || id === created;
  const { data, notFound, status, reload } = useAdminArticle(isNew ? undefined : id);

  if (isNew) return <ArticleForm key="nouveau" onCreated={setCreated} />;
  if (notFound) return <Navigate to="/admin/articles" replace />;
  if (status === 'error') {
    return (
      <>
        <div className={admin.phead}>
          <h1 className={`${site.h1} ${site.mid}`}>Article</h1>
        </div>
        <FailedNote text="L’article n’a pas pu se charger." onRetry={reload} />
      </>
    );
  }
  if (!data || data.article.id !== id) return <EditorSkeleton />;
  return <ArticleForm key={id} stored={data} onCreated={setCreated} />;
}
