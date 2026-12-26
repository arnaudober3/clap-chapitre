import { useState } from 'react';
import Networks, { missingIn } from './Networks';
import {
  useAPropos,
  useMeSuivre,
  type AProposContent,
  type MeSuivreContent,
} from '../../api/content';
import { saveApropos, saveMeSuivre } from '../../api/mutations';
import { useDraft } from '../../api/useDraft';
import { useMutation } from '../../api/useMutation';
import { useUnsaved } from '../../components/layout/adminShell';
import { EditorBar, FailedNote, ImageField, Loading, Skeleton } from '../../components/ui';
import {
  BLANK_APROPOS_CONTENT,
  aproposFormValues,
  aproposPayload,
  type AProposFormValues,
} from '../../content/apropos';
import {
  BLANK_MESUIVRE_CONTENT,
  mesuivreFormValues,
  mesuivrePayload,
  type SocialLinkField,
} from '../../content/mesuivre';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminAPropos.module.css';

/**
 * The "À propos" page, and the networks every page ends on: two rows in the
 * database, one screen, one save. What the design no longer edits (the year's
 * figures, the intro of the former "Me suivre") is sent back as stored.
 */
function AProposForm({ page, follow }: { page: AProposContent; follow: MeSuivreContent }) {
  const [values, setValues] = useState(() => aproposFormValues(page));
  const [portrait, setPortrait] = useState(page.portraitImage);
  const [links, setLinks] = useState(() => mesuivreFormValues(follow).links);
  const [checked, setChecked] = useState(false);
  const draft = useDraft();

  const save = useMutation(async () => {
    await saveApropos(aproposPayload(page, values, portrait));
    await saveMeSuivre(mesuivrePayload(follow, { intro: follow.intro, links }));
    return true;
  });

  function patch(next: Partial<AProposFormValues>) {
    setValues((previous) => ({ ...previous, ...next }));
    draft.touch();
  }

  async function submit(): Promise<boolean> {
    if (links.some(missingIn)) {
      setChecked(true);
      return false;
    }
    setChecked(false);
    const saved = draft.watch();
    if (!(await save.run())) return false;
    saved();
    return true;
  }

  useUnsaved(draft.dirty, submit);

  return (
    <div className={site.enter} data-testid="admin-apropos-page">
      <div className={admin.edpage}>
        <EditorBar
          title="À propos"
          dirty={draft.dirty}
          pending={save.pending}
          error={save.error}
          savedAt={draft.savedAt}
          live
          onSave={() => void submit()}
        />

        <div className={`${admin.ed} ${styles.body}`}>
          <div>
            <div className={admin.f}>
              <label htmlFor="apropos-title">Titre</label>
              <input
                id="apropos-title"
                className={site.field}
                value={values.title}
                placeholder="Bonjour, moi c’est…"
                onChange={(event) => patch({ title: event.target.value })}
              />
            </div>
            <div className={admin.f}>
              <label htmlFor="apropos-intro">Accroche</label>
              <input
                id="apropos-intro"
                className={`${site.field} ${admin.serif}`}
                value={values.intro}
                placeholder="La phrase qui ouvre la page"
                onChange={(event) => patch({ intro: event.target.value })}
              />
            </div>
            <div className={admin.f}>
              <label htmlFor="apropos-bio">Présentation</label>
              <textarea
                id="apropos-bio"
                className={site.field}
                rows={5}
                value={values.bio}
                onChange={(event) => patch({ bio: event.target.value })}
              />
            </div>
            <div className={admin.f}>
              <label htmlFor="apropos-quote">
                Citation <span className={admin.hint}>sans les guillemets</span>
              </label>
              <input
                id="apropos-quote"
                className={`${site.field} ${admin.serif}`}
                value={values.quote}
                onChange={(event) => patch({ quote: event.target.value })}
              />
            </div>
            <Networks
              links={links}
              checked={checked}
              onChange={(next: SocialLinkField[]) => {
                setLinks(next);
                draft.touch();
              }}
            />
          </div>

          <aside className={admin.side}>
            <section>
              <h2>Portrait</h2>
              <ImageField
                value={portrait}
                onChange={(key) => {
                  setPortrait(key);
                  draft.touch();
                }}
                kind="portrait"
                label="Portrait"
                data-testid="apropos-portrait-field"
              />
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function AdminAProposPage() {
  const page = useAPropos();
  const follow = useMeSuivre();

  // Neither row exists before its first save: a 404 is a blank form.
  if ([page, follow].some((query) => query.status === 'error' && !query.notFound)) {
    return (
      <>
        <div className={admin.phead}>
          <h1 className={`${site.h1} ${site.mid}`}>À propos</h1>
        </div>
        <FailedNote
          text="La page n’a pas pu se charger."
          onRetry={() => {
            page.reload();
            follow.reload();
          }}
        />
      </>
    );
  }

  if ([page, follow].some((query) => query.status === 'loading' || query.status === 'idle')) {
    return (
      <>
        <h1 className={`${site.h1} ${site.mid} ${styles.loadingTitle}`}>À propos</h1>
        <Loading className={`${admin.ed} ${styles.loading}`}>
          <div>
            {[48, 48, 146, 48].map((height, index) => (
              <Skeleton key={index} height={height} style={{ marginTop: index ? 48 : 0 }} />
            ))}
          </div>
          <div className={admin.side}>
            <Skeleton width="200px" height={250} />
          </div>
        </Loading>
      </>
    );
  }

  return (
    <AProposForm
      page={page.data ?? BLANK_APROPOS_CONTENT}
      follow={follow.data ?? BLANK_MESUIVRE_CONTENT}
    />
  );
}
