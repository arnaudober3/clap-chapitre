import { useLocation } from 'react-router-dom';
import { MissingPage } from '../../components/ui';
import { Seo } from '../../seo/Seo';
import { NOT_FOUND_SEO } from '../../seo/staticCopy';

/** The public 404. */
export default function NotFoundPage() {
  const { pathname } = useLocation();
  return (
    <div data-testid="not-found-page">
      <Seo
        title={NOT_FOUND_SEO.title}
        description={NOT_FOUND_SEO.description}
        path={pathname}
        noindex
      />
      <MissingPage />
    </div>
  );
}
