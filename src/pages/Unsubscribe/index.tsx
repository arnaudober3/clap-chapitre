import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '../../api/useMutation';
import { unsubscribeNewsletter } from '../../api/mutations';
import { useHideFollowForm } from '../../components/layout/followForm';
import { Seo } from '../../seo/Seo';
import site from '../../components/ui/site.module.css';

/**
 * `/desinscription?token=...` — where the newsletter's "Se désabonner" link
 * lands. The link itself is a plain URL with no side effect (mail clients and
 * scanners prefetch links), so the actual unsubscribe happens here, once, on
 * mount, rather than on the click that opened this page.
 */
export default function UnsubscribePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const mutation = useMutation(unsubscribeNewsletter);
  const { run } = mutation;
  // Not the moment to offer the subscription.
  useHideFollowForm();

  // Guards against React 18 StrictMode's double-invoke in dev, and against the
  // token changing under an already-fired request.
  const fired = useRef<string>();

  useEffect(() => {
    if (!token || fired.current === token) return;
    fired.current = token;
    void run(token);
  }, [token, run]);

  const failed = mutation.status === 'error';
  const badLink = !token || (failed && mutation.error?.isNotFound);
  const [title, copy] = badLink
    ? ['Ce lien ne fonctionne plus', 'Ouvrez le lien de désinscription du dernier e-mail reçu.']
    : failed
      ? ['Désinscription', 'Elle n’est pas passée. Réessayez dans un instant.']
      : mutation.status === 'done'
        ? ['Vous êtes désabonné·e', 'Vous ne recevrez plus d’e-mails de Clap et chapitre.']
        : ['Désinscription…', 'Un instant.'];

  return (
    <section className={site.note} data-testid="unsubscribe-page" aria-live="polite">
      <Seo
        title="Désinscription"
        description="Se désabonner du courrier du mois."
        path="/desinscription"
        noindex
      />
      <h1 className={`${site.h1} ${site.mid}`}>{title}</h1>
      <p className={site.lead}>{copy}</p>
      {failed && !badLink ? (
        <button type="button" className={site.btn} onClick={() => void run(token)}>
          Réessayer
        </button>
      ) : (
        <Link to="/" className={`${site.btn} ${site.btnLine}`}>
          Voir les derniers articles
        </Link>
      )}
    </section>
  );
}
