import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import SiteIcon from './SiteIcon';
import { MoreMenu } from './Menu';
import type { ApiError } from '../../api/client';
import site from './site.module.css';
import styles from './admin.module.css';

export interface EditorBarProps {
  /** Where the editor comes from — or the page's own title, when it is no detail. */
  back?: { to: string; label: string };
  title?: string;
  /** Something changed since the last save. */
  dirty: boolean;
  pending: boolean;
  /** What the last save failed on. */
  error?: ApiError;
  savedAt?: Date;
  /** What is on screen is online: saving updates it, which is the main action. */
  live: boolean;
  onSave(): void;
  publish?: { label: string; onClick(): void };
  /** The next step once nothing is left to save. */
  next?: { to: string; label: string };
  /** The rarer actions: `site.panelEntry` links and buttons. */
  more?: ReactNode;
}

/** The bar every editor carries: where things stand, Enregistrer, Publier, the rest. */
export default function EditorBar({
  back,
  title,
  dirty,
  pending,
  error,
  savedAt,
  live,
  onSave,
  publish,
  next,
  more,
}: EditorBarProps) {
  return (
    <div className={styles.edtop}>
      {back && (
        <Link to={back.to} className={`${site.quiet} ${styles.back}`}>
          <SiteIcon name="left" size={20} />
          {back.label}
        </Link>
      )}
      {title && <h1 className={`${site.h1} ${site.mid}`}>{title}</h1>}
      <div className={styles.edbar} data-testid="editor-bar">
        <span className={`${site.small} ${styles.status}`} role="status">
          {error && !pending ? (
            <span className={site.err}>{failure(error)}</span>
          ) : (
            savedAt &&
            !dirty && (
              <>
                <SiteIcon name="check" size={18} />
                Enregistré à {time(savedAt)}
              </>
            )
          )}
        </span>
        {!(next && !dirty) && (
          <button
            type="button"
            className={dirty && live ? site.btn : `${site.btn} ${site.btnLine}`}
            disabled={pending || !dirty}
            onClick={onSave}
          >
            {pending ? 'Enregistrement…' : live && !title ? 'Mettre à jour' : 'Enregistrer'}
          </button>
        )}
        {publish && (
          <button type="button" className={site.btn} disabled={pending} onClick={publish.onClick}>
            {publish.label}
          </button>
        )}
        {next && !dirty && (
          <Link to={next.to} className={site.btn}>
            {next.label}
          </Link>
        )}
        {more && <MoreMenu>{more}</MoreMenu>}
      </div>
    </div>
  );
}

/** A refusal names its field; anything else only needs another try. */
function failure(error: ApiError): string {
  return error.status === 422
    ? `Pas enregistré. ${error.message}`
    : 'Pas enregistré. Le texte est toujours là, réessayez.';
}

function time(date: Date): string {
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
