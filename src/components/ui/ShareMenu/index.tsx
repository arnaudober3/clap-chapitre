import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { apiSend } from '../../../api/client';
import {
  SHARE_CHANNELS,
  absoluteUrl,
  type ShareChannel,
  type ShareTarget,
} from '../../../share';
import SiteIcon from '../SiteIcon';
import { usePopover } from '../usePopover';
import site from '../site.module.css';
import styles from './ShareMenu.module.css';

/**
 * Records a click on a share destination. Fire-and-forget: the actual share
 * (a navigation, a clipboard write) never waits on this, and a failure here
 * — offline, a misconfigured deployment — must not stop the reader from
 * sharing the page.
 */
function recordShare(targetType: 'article' | 'bilan', targetId: string, channel: ShareChannel | 'copy'): void {
  void apiSend('/api/shares', 'POST', { targetType, targetId, channel }).catch(() => {});
}

/** How long "Lien copié" stays up before the menu closes itself. */
const COPIED_MS = 1200;

export interface ShareMenuProps {
  /** What the shared link is called — an avis title, a bilan's month. */
  title: string;
  /** Optional teaser used as the email body. */
  excerpt?: string;
  /** What is being shared, for the share tracking endpoint. */
  targetType: 'article' | 'bilan';
  targetId: string;
  'data-testid'?: string;
}

/**
 * The "Partager" dropdown: a trigger that opens a small menu of share
 * destinations, closing on outside click, on Escape and on pick. Each channel
 * is a real <a> to an intent URL from `src/share.ts` — nothing is fetched, no
 * window is opened by script, so pop-up blockers have nothing to block.
 *
 * "Copier le lien" leads, and is the one entry that always shows: content
 * blockers hide share links by their href (facebook.com/sharer, wa.me are
 * common targets), so a reader running one still has a way to share.
 *
 * The shared URL comes from the router's own location, not from
 * `window.location`, so it stays right under any router.
 */
export default function ShareMenu({
  title,
  excerpt,
  targetType,
  targetId,
  'data-testid': testId,
}: ShareMenuProps) {
  const { open, setOpen, rootRef, triggerRef } = usePopover();
  const [copied, setCopied] = useState(false);
  const { pathname, search } = useLocation();

  const target: ShareTarget = {
    url: absoluteUrl(`${pathname}${search}`),
    title,
    excerpt,
  };

  // Let the confirmation be read, then close. Cleared on unmount so a menu
  // dismissed early never calls setState on a gone component.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
      setOpen(false);
    }, COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied, setOpen]);

  /** Copy the URL. Only a resolved write flips the label — no false "Copié". */
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(target.url);
      setCopied(true);
      recordShare(targetType, targetId, 'copy');
    } catch {
      // Clipboard denied or unavailable: the menu stays open on its other
      // entries rather than claiming a copy that did not happen.
    }
  }

  return (
    <div className={site.pop} ref={rootRef} data-testid={testId}>
      <button
        type="button"
        ref={triggerRef}
        className={site.quiet}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <SiteIcon name="share" />
        Partager
      </button>
      {open && (
        <ul className={`${site.panel} ${styles.menu}`} role="menu" aria-label="Partager">
          <li role="none">
            <button type="button" role="menuitem" className={site.panelEntry} onClick={copyLink}>
              <span aria-live="polite">{copied ? 'Lien copié' : 'Copier le lien'}</span>
            </button>
          </li>
          {SHARE_CHANNELS.map((entry) => (
            <li key={entry.channel} role="none">
              <a
                role="menuitem"
                className={site.panelEntry}
                href={entry.href(target)}
                {...(entry.external
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : {})}
                onClick={() => {
                  recordShare(targetType, targetId, entry.channel);
                  setOpen(false);
                }}
              >
                {entry.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
