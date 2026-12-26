import { MissingPage } from '../../components/ui';

/** Any unknown /admin/** path: the public 404, whose way out stays in the back-office. */
export default function AdminNotFoundPage() {
  return <MissingPage to="/admin" cta="Revenir à l’accueil" testId="admin-not-found-page" />;
}
