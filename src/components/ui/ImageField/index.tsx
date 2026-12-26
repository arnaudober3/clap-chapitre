import { useRef, useState, type DragEvent } from 'react';
import { uploadImage } from '../../../api/mutations';
import { toCoverWebp } from '../../../image';
import Cover from '../Cover';
import SiteIcon from '../SiteIcon';
import site from '../site.module.css';
import admin from '../admin.module.css';
import styles from './ImageField.module.css';

/**
 * An image on file, or the frame that waits for one: dropped, or picked. The
 * file goes up at once and the form only ever holds its R2 key; what is refused
 * here is what the server would refuse, said before the wait.
 */
export interface ImageFieldProps {
  /** An R2 object key, or '' for no image yet. */
  value: string;
  onChange(key: string): void;
  kind?: 'cover' | 'portrait';
  /** The field's accessible name. */
  label: string;
  'data-testid'?: string;
}

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const RULE = 'JPEG, PNG, WebP ou AVIF, 5 Mo au plus.';

export default function ImageField({
  value,
  onChange,
  kind = 'cover',
  label,
  'data-testid': testId = 'image-field',
}: ImageFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string>();
  const shape = kind === 'portrait' ? `${styles.frame} ${styles.portrait}` : styles.frame;

  async function accept(file: File | undefined) {
    if (!file || busy) return;
    if (!TYPES.includes(file.type) || file.size > MAX_BYTES) {
      setError(`Image refusée. ${RULE}`);
      return;
    }

    setError(undefined);
    setBusy(true);
    try {
      // Only covers are re-encoded: a portrait is shown larger, and only once.
      const { key } = await uploadImage(kind === 'cover' ? await toCoverWebp(file) : file, kind);
      onChange(key);
    } catch {
      setError('L’image n’est pas partie. Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  const drop = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      void accept(event.dataTransfer.files[0]);
    },
  };
  const pick = () => input.current?.click();

  return (
    <>
      <input
        ref={input}
        className={styles.input}
        type="file"
        accept={TYPES.join(',')}
        aria-label={label}
        tabIndex={-1}
        disabled={busy}
        data-testid={testId}
        onChange={(event) => {
          void accept(event.target.files?.[0]);
          // The same file picked twice fires no change event otherwise.
          event.target.value = '';
        }}
      />

      {busy ? (
        <>
          <div
            className={`${site.cover} ${site.sk} ${shape}`}
            role="status"
            aria-label="Envoi de l’image"
          />
          <p className={site.small}>Envoi de l’image…</p>
        </>
      ) : value ? (
        <>
          <div {...drop}>
            <Cover cover={value} className={shape} />
          </div>
          <div className={styles.actions}>
            <button type="button" className={admin.link} onClick={pick}>
              Remplacer
            </button>
            <button
              type="button"
              className={admin.link}
              onClick={() => {
                setError(undefined);
                onChange('');
              }}
            >
              Retirer
            </button>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            className={`${styles.drop} ${shape} ${over ? styles.over : ''}`}
            onClick={pick}
            {...drop}
          >
            <SiteIcon name="image" size={28} />
            <span className={site.small}>Déposer une image ou parcourir</span>
          </button>
          {!error && <p className={site.small}>{RULE}</p>}
        </>
      )}

      {error && (
        <p className={site.err} role="alert">
          {error}
        </p>
      )}
    </>
  );
}
