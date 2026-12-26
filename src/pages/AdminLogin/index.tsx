import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Seo } from '../../seo/Seo';
import { ADMIN_LOGIN_TITLE } from '../../seo/staticCopy';
import { LogoMark } from '../../components/ui';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from '../../components/layout/AdminLayout.module.css';

/**
 * Sign-in for the back-office, outside its shell: a visitor who is not signed in
 * should not be shown a menu they cannot use.
 *
 * On success, sends them back to the page `RequireAuth` turned them away from.
 */
interface FromState {
  from?: { pathname?: string };
}

export default function AdminLoginPage() {
  const { status, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as FromState | null)?.from?.pathname ?? '/admin';

  // Already signed in: this page has nothing to offer.
  if (status === 'authenticated') {
    return <Navigate to="/admin" replace />;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const result = await signIn(username, password);
    setSubmitting(false);
    if (result.ok) {
      navigate(from, { replace: true });
      return;
    }
    setPassword('');
    setError(result.error);
  }

  return (
    <div className={site.shell}>
      <Seo title={ADMIN_LOGIN_TITLE} path="/admin/login" noindex />
      <main className={`${styles.login} ${site.enter}`} data-testid="admin-login-page">
        <LogoMark size={44} />
        <h1 className={`${site.h1} ${site.mid}`}>Admin</h1>

        <form onSubmit={(event) => void onSubmit(event)}>
          <div className={admin.f}>
            <label htmlFor="login-username">Identifiant</label>
            <input
              id="login-username"
              className={site.field}
              type="text"
              value={username}
              autoComplete="username"
              autoFocus
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>

          <div className={admin.f}>
            <label htmlFor="login-password">Mot de passe</label>
            <input
              id="login-password"
              className={site.field}
              type="password"
              value={password}
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
            />
            {error && (
              <p className={site.err} role="alert">
                {error}
              </p>
            )}
          </div>

          <button type="submit" className={`${site.btn} ${admin.wide}`} disabled={submitting}>
            {submitting ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        <Link to="/" className={`${admin.link} ${admin.centred}`}>
          Voir le site
        </Link>
      </main>
    </div>
  );
}
