import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import BodyEditor from './BodyEditor';
import AnnounceBlock from './AnnounceBlock';
import RichTextEditor from './RichTextEditor';
import FormSidebar, { type MetaFields } from './FormSidebar';
import { useAdminArticle } from '../../api/admin';
import { ApiError } from '../../api/client';
import { useMutation } from '../../api/useMutation';
import { useSaved } from '../../api/useSaved';
import {
  announceArticle,
  deleteArticle,
  saveArticle,
  type ArticlePayload,
} from '../../api/mutations';
import {
  EditorActions,
  PageError,
  PageLoading,
  SectionTabs,
  sectionPanelProps,
} from '../../components/ui';
import { teaser } from '../../richtext';
import { SECTION_KINDS, SECTION_OBJECT, sectionStateLabel } from '../../sections';
import type {
  AdminSection,
  Article,
  Medium,
  SecondaryKind,
  SectionKind,
  SectionStates,
} from '../../../shared/content';
import styles from './AdminArticleForm.module.css';

/** Split an avis' "Genre · Durée · Année" line back into its three slots. */
function splitMeta(genreMeta?: string): MetaFields {
  const [genre = '', duration = '', year = ''] = (genreMeta ?? '').split(' · ');
  return { genre, duration, year };
}

/**
 * The inverse of `splitMeta`. Trailing empties are dropped, so an avis with only
 * a genre stores "Comédie" rather than "Comédie ·  · ".
 */
function joinMeta(meta: MetaFields): string {
  return [meta.genre, meta.duration, meta.year]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' · ');
}

type Status = 'draft' | 'published';
type SectionText = { excerpt: string; body: string };

const SECONDARY: readonly SecondaryKind[] = ['opinion', 'resume'];

/** What an opinion and a résumé word differently in the same two fields. */
const SECTION_HINTS: Record<SecondaryKind, { excerpt: string; body: string }> = {
  opinion: {
    excerpt: 'La phrase qui présente l’opinion dans les listes…',
    body: 'Dis ce que tu en as pensé…',
  },
  resume: {
    excerpt: 'La phrase qui présente le résumé dans les listes…',
    body: 'Raconte l’œuvre, du début à la fin…',
  },
};

/**
 * Admin article form (design 6c desktop → 7b mobile), used for both
 * `/admin/articles/nouveau` (empty) and `/admin/articles/:id` (prefilled).
 *
 * The fields are local state seeded from the loaded avis, and saving sends the
 * whole form: the API replaces an avis rather than patching it, which is what
 * makes clearing a field possible at all.
 *
 * An article has three sections, one per tab, each with its own publication: the
 * two buttons act on the tab on screen, and the others keep the state they had.
 */
function ArticleForm({
  article,
  critiqueStatus = 'draft',
  sections = [],
  announcedAt: initialAnnouncedAt,
  testSends = false,
}: {
  article?: Article;
  critiqueStatus?: Status;
  /** The opinion and the résumé already on file. */
  sections?: AdminSection[];
  /** Whether this deployment offers proof copies — local and Preview only. */
  testSends?: boolean;
  /** When the avis was mailed to the subscribers, if it ever was. */
  announcedAt?: string;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const editing = article !== undefined;

  const [title, setTitle] = useState(article?.title ?? '');
  const [hook, setHook] = useState(article?.hook ?? '');
  const [body, setBody] = useState(article?.body ?? '');
  const [forThoseWho, setForThoseWho] = useState(article?.forThoseWho ?? '');
  const [medium, setMedium] = useState<Medium | undefined>(article?.medium);
  const [meta, setMeta] = useState<MetaFields>(splitMeta(article?.genreMeta));
  const [cover, setCover] = useState(article?.cover ?? '');
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? '');
  const { saved, touch, watch, setSaved } = useSaved();
  /** The article this form created, while it is still on the "nouveau" address. */
  const [createdId, setCreatedId] = useState<string>();
  const [texts, setTexts] = useState<Record<SecondaryKind, SectionText>>(() => {
    const stored = (kind: SecondaryKind): SectionText => {
      const entry = sections.find((section) => section.kind === kind);
      return { excerpt: entry?.excerpt ?? '', body: entry?.body ?? '' };
    };
    return { opinion: stored('opinion'), resume: stored('resume') };
  });
  /** What is online, section by section, as of the last save. */
  const [statuses, setStatuses] = useState<Record<SectionKind, Status>>(() => {
    const stored = (kind: SecondaryKind) =>
      sections.find((section) => section.kind === kind)?.status ?? 'draft';
    return { critique: critiqueStatus, opinion: stored('opinion'), resume: stored('resume') };
  });
  // A creation lands on the new avis' own URL, which remounts this form: the tab
  // she was writing in travels with the navigation.
  const [active, setActive] = useState<SectionKind>(() => {
    const from = (location.state as { section?: SectionKind } | null)?.section;
    return from && SECTION_KINDS.includes(from) ? from : 'critique';
  });
  /** Whether the pending edits reach something readers already see. */
  const [liveEdit, setLiveEdit] = useState(false);
  const [invalid, setInvalid] = useState<string>();
  const [notify, setNotify] = useState(false);
  const [announcedAt, setAnnouncedAt] = useState(initialAnnouncedAt);
  const [announceOutcome, setAnnounceOutcome] = useState<string>();
  const [announcing, setAnnouncing] = useState(false);

  const save = useMutation(saveArticle);
  const remove = useMutation(deleteArticle);

  const live = SECTION_KINDS.some((kind) => statuses[kind] === 'published');
  const critiqueWritten = [hook, excerpt, body, forThoseWho].some((value) => value.trim());

  /**
   * Any edit invalidates the "Enregistré" line — it describes the last save.
   * `kind` is the section it belongs to; the title, the affiche and the rest are
   * the whole article's.
   */
  function touched<T>(set: (value: T) => void, kind?: SectionKind) {
    return (value: T) => {
      set(value);
      touch();
      setInvalid(undefined);
      if (kind ? statuses[kind] === 'published' : live) setLiveEdit(true);
    };
  }

  function editText(kind: SecondaryKind, field: keyof SectionText) {
    return touched<string>(
      (value) =>
        setTexts((previous) => ({
          ...previous,
          [kind]: { ...previous[kind], [field]: value },
        })),
      kind,
    );
  }

  function stateOf(kind: SectionKind): SectionStates[SectionKind] {
    if (statuses[kind] === 'published') return 'published';
    const written =
      kind === 'critique'
        ? critiqueWritten
        : Boolean(texts[kind].excerpt.trim() || texts[kind].body.trim());
    return written ? 'draft' : 'empty';
  }

  function payload(next: Record<SectionKind, Status>): ArticlePayload | undefined {
    // Three columns are NOT NULL with no sensible default. Caught here so the
    // editor reads "il manque le titre" instead of a 422 naming a wire field.
    if (!title.trim()) {
      setInvalid('Il manque le titre.');
      return undefined;
    }
    if (!medium) {
      setInvalid('Choisissez une catégorie.');
      return undefined;
    }
    // Nothing to read behind a published tab. Saving a live one emptied counts too.
    const blank = SECONDARY.find((kind) => next[kind] === 'published' && !texts[kind].body.trim());
    if (blank) {
      setInvalid(blank === 'opinion' ? 'Il manque le texte de l’opinion.' : 'Il manque le texte du résumé.');
      return undefined;
    }

    return {
      title: title.trim(),
      medium,
      // The excerpt is what feeds and cards show. Falling back to the hook beats
      // refusing the save over a field the design does not put on this screen.
      // A critique nobody has started stays empty, or its tab would claim a draft.
      excerpt:
        excerpt.trim() ||
        hook.trim() ||
        (critiqueWritten || next.critique === 'published' ? title.trim() : ''),
      cover,
      status: next.critique,
      sections: SECONDARY.map((kind) => ({
        kind,
        status: next[kind],
        excerpt:
          texts[kind].excerpt.trim() ||
          (next[kind] === 'published' ? teaser(texts[kind].body) || title.trim() : ''),
        body: texts[kind].body.trim(),
      })),
      hook: hook.trim() || undefined,
      forThoseWho: forThoseWho.trim() || undefined,
      body: body.trim() || undefined,
      genreMeta: joinMeta(meta) || undefined,
      readingTime: article?.readingTime,
      pullQuote: article?.pullQuote,
      relatedToTitle: article?.relatedTo?.title,
      relatedToNote: article?.relatedTo?.note,
      related: article?.related,
    };
  }

  /** Saves everything; `status` is where that leaves the section on screen. */
  async function submit(status: Status) {
    const next = { ...statuses, [active]: status };
    const data = payload(next);
    if (!data) return;

    const unchanged = watch();
    const result = await save.run(article?.id ?? createdId, data);
    if (!result) return;

    const online = SECTION_KINDS.some((kind) => next[kind] === 'published');
    setSaved(unchanged());
    setStatuses(next);
    setCreatedId(result.id);
    // An edit made meanwhile is still waiting, and may be to a live section.
    setLiveEdit(!unchanged() && online);

    // After the save, never instead of it: the avis is stored whatever the
    // mail does. Only an article with something online is announced — a ticked
    // draft waits for its first publication.
    if (notify && !announcedAt && online) {
      await announce(result.id);
    }
    // A new avis has no id in the URL yet; land on its own editor rather than
    // leaving the form thinking it is still creating. That remounts the form from
    // what was stored, so an edit the save did not carry keeps it here until the
    // next one.
    if (!editing && unchanged()) {
      navigate(`/admin/articles/${result.id}`, { replace: true, state: { section: active } });
    }
  }

  async function announce(id: string) {
    setAnnouncing(true);
    setAnnounceOutcome(undefined);
    try {
      const sent = await announceArticle(id);
      setAnnouncedAt(sent.sentAt);
      setNotify(false);
      setAnnounceOutcome(
        sent.failureCount > 0
          ? `Annonce envoyée à ${sent.recipientCount} abonné·es, ${sent.failureCount} en échec.`
          : `Annonce envoyée à ${sent.recipientCount} abonné·es.`,
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setNotify(false);
        setAnnounceOutcome('Cet avis avait déjà été annoncé.');
      } else {
        setAnnounceOutcome('L’annonce n’a pas pu partir. L’avis est bien enregistré.');
      }
    } finally {
      setAnnouncing(false);
    }
  }

  async function destroy() {
    if (!article) return;
    if (await remove.run(article.id).then(() => true, () => false)) {
      navigate('/admin/articles');
    }
  }

  return (
    <section className={styles.page} data-testid="admin-new-article-page" data-anim="stagger">
      <div className={styles.topbar}>
        <div className={styles.breadcrumb}>
          <Link to="/admin/articles" className={styles.breadcrumbLink}>
            Articles
          </Link>
          <span aria-hidden="true">›</span>
          <span className={styles.breadcrumbCurrent}>
            {editing ? article.title : 'Nouvel article'}
          </span>
        </div>
        <div className={styles.topbarActions}>
          {invalid && (
            <span className={styles.invalid} role="alert">
              {invalid}
            </span>
          )}
          <EditorActions
            status={editing ? statuses[active] : undefined}
            pending={save.pending || remove.pending || announcing}
            error={save.error ?? remove.error}
            saved={saved}
            onSave={() => void submit(statuses[active])}
            onPublish={() =>
              void submit(statuses[active] === 'published' ? 'draft' : 'published')
            }
            // Saving a draft tab also sends the edits waiting in a published one:
            // the button must not promise that nothing goes online.
            saveLabel={liveEdit ? 'Enregistrer les modifications' : undefined}
            publishLabel={`${statuses[active] === 'published' ? 'Dépublier' : 'Publier'} ${SECTION_OBJECT[active]}`}
            deleteButtonLabel="Supprimer l’article"
            onDelete={editing ? destroy : undefined}
            deleteLabel="cet article"
            data-testid="article-actions"
          />
        </div>
      </div>

      <div className={styles.body} data-anim="stagger">
        <div className={styles.main} data-anim="stagger">
          <div className={`${styles.field} ${styles.fieldTitle}`}>
            <label className={styles.label} htmlFor="article-title">
              Titre
            </label>
            <input
              id="article-title"
              className={styles.titleInput}
              value={title}
              onChange={(event) => touched(setTitle)(event.target.value)}
              placeholder="Titre de l’article"
            />
          </div>

          <div className={styles.tabs}>
            <SectionTabs
              label="Sections"
              kinds={SECTION_KINDS}
              selected={active}
              onSelect={setActive}
              idPrefix="editor"
              renderState={(kind) => {
                const state = stateOf(kind);
                const tone = { published: '', draft: styles.stateDraft, empty: styles.stateEmpty };
                return (
                  <span className={`${styles.statePill} ${tone[state]}`}>
                    {sectionStateLabel(kind, state)}
                  </span>
                );
              }}
            />
          </div>

          <div
            className={styles.panel}
            data-anim="stagger"
            {...sectionPanelProps('editor', active)}
          >
            {active === 'critique' ? (
              <>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="article-hook">
                    Accroche
                  </label>
                  <input
                    id="article-hook"
                    className={styles.hookInput}
                    value={hook}
                    onChange={(event) => touched(setHook, 'critique')(event.target.value)}
                    placeholder="La question qui ouvre l’avis…"
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="article-excerpt">
                    Phrase de présentation
                  </label>
                  <input
                    id="article-excerpt"
                    className={styles.hookInput}
                    value={excerpt}
                    onChange={(event) => touched(setExcerpt, 'critique')(event.target.value)}
                    placeholder="La phrase qui accompagne l’avis dans les grilles…"
                  />
                </div>

                <BodyEditor value={body} onChange={touched(setBody, 'critique')} />

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="article-for-those-who">
                    Pour ceux qui…
                  </label>
                  <input
                    id="article-for-those-who"
                    className={styles.forThoseWhoInput}
                    value={forThoseWho}
                    onChange={(event) => touched(setForThoseWho, 'critique')(event.target.value)}
                    placeholder="Pour ceux qui aiment…"
                  />
                </div>
              </>
            ) : (
              <SectionFields
                key={active}
                kind={active}
                text={texts[active]}
                onExcerptChange={editText(active, 'excerpt')}
                onBodyChange={editText(active, 'body')}
              />
            )}
          </div>
        </div>

        <FormSidebar
          medium={medium}
          onMediumChange={touched(setMedium)}
          cover={cover}
          onCoverChange={touched(setCover)}
          meta={meta}
          onMetaChange={(patch) => {
            touched((change: Partial<MetaFields>) =>
              setMeta((previous) => ({ ...previous, ...change })),
            )(patch);
          }}
        >
          <AnnounceBlock
            articleId={article?.id}
            published={live}
            announcedAt={announcedAt}
            notify={notify}
            onNotifyChange={setNotify}
            outcome={announceOutcome}
            testSends={testSends}
          />
        </FormSidebar>
      </div>
    </section>
  );
}

/** An opinion's or a résumé's panel: the sentence, then the text. */
function SectionFields({
  kind,
  text,
  onExcerptChange,
  onBodyChange,
}: {
  kind: SecondaryKind;
  text: SectionText;
  onExcerptChange: (value: string) => void;
  onBodyChange: (value: string) => void;
}) {
  return (
    <>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="section-excerpt">
          Phrase de présentation
        </label>
        <input
          id="section-excerpt"
          className={styles.hookInput}
          value={text.excerpt}
          onChange={(event) => onExcerptChange(event.target.value)}
          placeholder={SECTION_HINTS[kind].excerpt}
        />
      </div>
      <RichTextEditor
        value={text.body}
        onChange={onBodyChange}
        placeholder={SECTION_HINTS[kind].body}
      />
    </>
  );
}

/**
 * Route entry: resolves `:id` against the catalogue. `/admin/articles/nouveau`
 * has no id and renders an empty form; an unknown id falls back to the listing.
 *
 * The form below is only mounted once the avis has arrived, which is what keeps
 * its fields plain `useState` initialisers — mounting it empty and filling it in
 * an effect would race whatever the editor had already started typing. The `key`
 * remounts it when navigating straight from one avis to another, so the fields
 * restart from the new one.
 */
export default function AdminArticleFormPage() {
  const { id } = useParams();
  const { data, status, notFound, reload } = useAdminArticle(id);

  if (!id) return <ArticleForm />;
  if (status === 'loading' || status === 'idle') return <PageLoading />;
  if (notFound) return <Navigate to="/admin/articles" replace />;
  if (!data) return <PageError onRetry={reload} />;
  return (
    <ArticleForm
      key={data.article.id}
      article={data.article}
      critiqueStatus={data.critiqueStatus}
      sections={data.sections}
      announcedAt={data.announcedAt}
      testSends={data.testSends}
    />
  );
}
