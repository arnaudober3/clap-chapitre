import { Outlet, useLocation } from 'react-router-dom';
import AdminHeader from './AdminHeader';
import { AdminShellProvider } from './adminShell';
import { ScrollToTop } from './Layout';
import { Seo } from '../../seo/Seo';
import { ADMIN_TITLE } from '../../seo/staticCopy';
import site from '../ui/site.module.css';
import styles from './AdminLayout.module.css';

/**
 * The back-office's shell: the public site's look, with its own bar and what
 * outlives a page (`adminShell.tsx`). A page never remounts because of a query
 * string, which is only ever a filter here.
 */
export default function AdminLayout() {
  const { pathname } = useLocation();

  return (
    <div className={site.shell}>
      <Seo title={ADMIN_TITLE} path={pathname} noindex />
      <AdminShellProvider>
        <ScrollToTop pathname={pathname} />
        <AdminHeader />
        <main className={`${site.wrap} ${styles.page}`}>
          <Outlet />
        </main>
      </AdminShellProvider>
    </div>
  );
}
