import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { adminNav } from './adminNav';
import { useAdminShell } from './adminShell';
import { useAdminComments } from '../../api/admin';
import { onContentChanged, onCommentsChanged } from '../../api/adminEvents';
import { useAuth } from '../../auth/AuthContext';
import { LogoMark, SiteIcon, ThemeButton } from '../ui';
import { REVEAL_MARGIN } from './Header';
import site from '../ui/site.module.css';
import layout from './Layout.module.css';
import styles from './AdminLayout.module.css';

/** The back-office's one bar: the public one's shape, its own destinations. */
export default function AdminHeader() {
  const { pathname } = useLocation();
  const { signOut } = useAuth();
  const { leave } = useAdminShell();
  const { data, reload } = useAdminComments('pending', 1, 1);
  const pending = data?.pending ?? 0;

  useEffect(() => onCommentsChanged(reload), [reload]);
  // A deleted article takes its comments with it.
  useEffect(() => onContentChanged(reload), [reload]);

  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const list = nav.current;
    const entry = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !entry || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = entry.offsetLeft - list.offsetLeft - REVEAL_MARGIN;
    // The count widens its entry, and moves the ones after it.
  }, [pathname, pending]);

  return (
    <header className={`${site.wrap} ${layout.top} ${styles.top}`}>
      <Link to="/admin" className={layout.brand} aria-label="Admin, accueil">
        <LogoMark size={36} />
        <span>
          Clap <em>et</em> chapitre
        </span>
        <span className={styles.tag}>Admin</span>
      </Link>

      <nav className={`${layout.nav} ${styles.nav}`} aria-label="Menu de l’admin" ref={nav}>
        {adminNav.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={layout.navLink}
            aria-current={
              pathname === item.to || (item.to !== '/admin' && pathname.startsWith(`${item.to}/`))
                ? 'page'
                : undefined
            }
          >
            {item.label}
            {item.to === '/admin/commentaires' && pending > 0 && (
              <span className={styles.count} aria-label={`, ${pending} à relire`}>
                {pending}
              </span>
            )}
          </Link>
        ))}
      </nav>

      <div className={styles.tools}>
        <Link to="/" className={site.icon} aria-label="Voir le site" title="Voir le site">
          <SiteIcon name="out" size={20} />
        </Link>
        <ThemeButton />
        <button
          type="button"
          className={site.icon}
          aria-label="Se déconnecter"
          title="Se déconnecter"
          onClick={() => leave(signOut)}
        >
          <SiteIcon name="logout" size={20} />
        </button>
      </div>
    </header>
  );
}
