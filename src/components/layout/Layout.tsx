import { useLayoutEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import { ActiveMediumProvider } from './activeMedium';
import { FollowFormProvider } from './followForm';
import site from '../ui/site.module.css';
import styles from './Layout.module.css';

/**
 * A new page opens at its top. Going back is the browser's to restore.
 *
 * A component rather than a hook of <Layout>, so its effect runs before the
 * page's own: the article measures where its poster lands (`posterFlight.ts`),
 * and that has to be after the scroll.
 */
function ScrollToTop({ pathname }: { pathname: string }) {
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation === 'POP' || window.scrollY === 0) return;
    window.scrollTo(0, 0);
    // The navigation type belongs to the path it came with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return null;
}

/**
 * The public shell: one bar, the page, the footer.
 *
 * The providers wrap all three because they carry signals that travel upward:
 * the page knows which medium it is showing and whether there is anything to
 * follow, and the header and the footer — its siblings — are what read that.
 *
 * `data-shell` scopes the few tokens the public site does not share with the
 * back-office (`tokens.css`).
 */
export default function Layout() {
  // Keyed on the path, so two addresses served by one component (/films →
  // /series, an avis → the next) never share its state. The query is left out:
  // `?mois=` changes the month inside a page that stays.
  const { pathname } = useLocation();

  return (
    <ActiveMediumProvider>
      <FollowFormProvider>
        <div className={site.shell} data-shell="site">
          <ScrollToTop pathname={pathname} />
          <Header />
          <main className={`${site.wrap} ${styles.page}`} key={pathname}>
            <Outlet />
          </main>
          <Footer />
        </div>
      </FollowFormProvider>
    </ActiveMediumProvider>
  );
}
