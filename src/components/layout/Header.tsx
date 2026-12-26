import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { primaryNav, secondaryNav } from './nav';
import { useActiveMedium } from './activeMedium';
import { MEDIUM_TO_SEGMENT } from '../../media';
import { LogoMark, ThemeButton } from '../ui';
import site from '../ui/site.module.css';
import styles from './Layout.module.css';

/** How much of the previous entry stays visible before the current one. */
export const REVEAL_MARGIN = 60;

/**
 * The public site's one bar: brand, menu, theme. On a phone the menu drops under
 * the brand and scrolls sideways — nothing is hidden behind a button.
 *
 * On `/article/:id` no entry matches the URL; the page publishes the medium of
 * its avis (`activeMedium.tsx`) and that one is marked instead.
 */
export default function Header() {
  const { pathname } = useLocation();
  const medium = useActiveMedium();
  const current = medium ? `/${MEDIUM_TO_SEGMENT[medium]}` : pathname.toLowerCase();

  // On a phone, keep the current entry in view.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const list = nav.current;
    const entry = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !entry || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = entry.offsetLeft - list.offsetLeft - REVEAL_MARGIN;
  }, [current]);

  return (
    <header className={`${site.wrap} ${styles.top}`}>
      <Link to="/" className={styles.brand} aria-label="Clap et chapitre, accueil">
        <LogoMark size={36} />
        <span>
          Clap <em>et</em> chapitre
        </span>
      </Link>

      <nav className={styles.nav} aria-label="Menu" ref={nav}>
        {[...primaryNav, ...secondaryNav].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={
              item === secondaryNav[0] ? `${styles.navLink} ${styles.navPages}` : styles.navLink
            }
            aria-current={
              current === item.to || current.startsWith(`${item.to}/`) ? 'page' : undefined
            }
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <ThemeButton />
    </header>
  );
}
