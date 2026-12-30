import { useEffect, useRef, useState } from 'react';
import type { Breve } from '../../../shared/content';
import { useDraft } from '../../api/useDraft';
import { useMutation } from '../../api/useMutation';
import { useUnsaved } from '../../components/layout/adminShell';
import { ImageField, Menu } from '../../components/ui';
import { MEDIA } from '../../media';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminNewsletter.module.css';

export type BreveText = Omit<Breve, 'id'>;

const EMPTY: BreveText = { medium: 'film', title: '', body: '', cover: '' };
const MEDIUM_OPTIONS = MEDIA.map(({ medium, one }) => ({ id: medium, label: one }));

/** One brève being written, in its place in the list. */
export default function BreveCard({
  breve,
  onSave,
  onCancel,
}: {
  breve?: Breve;
  /** Rejects when nothing was stored; the card then stays open. */
  onSave(text: BreveText): Promise<true>;
  onCancel(): void;
}) {
  const [text, setText] = useState<BreveText>(() => {
    const { medium, title, body, cover } = breve ?? EMPTY;
    return { medium, title, body, cover };
  });
  const [missing, setMissing] = useState({ title: false, body: false });
  const [uploading, setUploading] = useState(false);
  const draft = useDraft();
  const save = useMutation(onSave);
  const title = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);

  useEffect(() => title.current?.focus(), []);

  function change(next: Partial<BreveText>) {
    // What is being stored is what stays on screen.
    if (save.pending) return;
    setText((current) => ({ ...current, ...next }));
    draft.touch();
    save.reset();
  }

  async function store(): Promise<boolean> {
    if (save.pending || uploading) return false;
    const holes = { title: !text.title.trim(), body: !text.body.trim() };
    setMissing(holes);
    if (holes.title || holes.body) {
      (holes.title ? title : body).current?.focus();
      return false;
    }
    return (await save.run(text)) === true;
  }

  useUnsaved(draft.dirty, store);

  return (
    <li className={styles.cardItem}>
      <form
        className={styles.card}
        aria-label={breve ? `Modifier ${breve.title}` : 'Nouvelle brève'}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void store();
        }}
      >
        <div className={styles.cardCover}>
          <ImageField
            compact
            label="Image de la brève"
            value={text.cover}
            onChange={(cover) => change({ cover })}
            onBusy={setUploading}
          />
        </div>

        <div className={styles.cardFacts}>
          <div className={`${admin.f} ${styles.choice}`}>
            <span className={admin.lab}>Médium</span>
            <Menu
              label="Médium"
              options={MEDIUM_OPTIONS}
              value={text.medium}
              onChange={(medium) => change({ medium })}
            />
          </div>
          <div className={admin.f}>
            <label htmlFor="breve-title">Titre</label>
            <input
              ref={title}
              id="breve-title"
              className={missing.title ? `${site.field} ${site.fieldBad}` : site.field}
              value={text.title}
              maxLength={200}
              readOnly={save.pending}
              aria-invalid={missing.title || undefined}
              aria-describedby={missing.title ? 'breve-title-error' : undefined}
              onChange={(event) => {
                change({ title: event.target.value });
                setMissing({ ...missing, title: false });
              }}
            />
            {missing.title && (
              <p id="breve-title-error" className={site.err}>
                Il manque le titre.
              </p>
            )}
          </div>
        </div>

        <div className={`${admin.f} ${styles.cardText}`}>
          <label htmlFor="breve-body">
            Texte <span className={admin.hint}>un paragraphe</span>
          </label>
          <textarea
            ref={body}
            id="breve-body"
            className={missing.body ? `${site.field} ${site.fieldBad}` : site.field}
            rows={4}
            value={text.body}
            placeholder="Ce que vous en diriez à une amie"
            maxLength={2000}
            readOnly={save.pending}
            aria-invalid={missing.body || undefined}
            aria-describedby={missing.body ? 'breve-body-error' : undefined}
            onChange={(event) => {
              change({ body: event.target.value });
              setMissing({ ...missing, body: false });
            }}
          />
          {missing.body && (
            <p id="breve-body-error" className={site.err}>
              Il manque le texte.
            </p>
          )}
        </div>

        <div className={styles.cardActions}>
          {save.error && !save.pending && (
            <p className={site.err} role="alert">
              {save.error.status === 409
                ? 'Ce courrier est déjà parti.'
                : 'La brève n’est pas enregistrée. Réessayez.'}
            </p>
          )}
          <button type="submit" className={site.btn} disabled={save.pending || uploading}>
            {save.pending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          <button type="button" className={site.quiet} disabled={save.pending} onClick={onCancel}>
            Annuler
          </button>
        </div>
      </form>
    </li>
  );
}
