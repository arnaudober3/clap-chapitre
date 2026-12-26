import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { subscribeNewsletter } from '../../api/mutations';
import { isPlausibleEmail } from '../../validation';
import Honeypot from './Honeypot';
import SiteIcon from './SiteIcon';
import styles from './site.module.css';

const INVALID = 'Il manque quelque chose dans cette adresse, par exemple le @.';
const FAILED = 'L’inscription n’est pas passée. Réessayez dans un instant.';

/**
 * The server takes a stamp older than half a day for a script's, and this form
 * sits in a footer that outlives every navigation: a tab left open overnight
 * would be thanked and never subscribed. An hour says "a while ago" just as well.
 */
const LONG_AGO_MS = 60 * 60 * 1000;

/**
 * The footer's subscription to "le courrier du mois". It carries the same two
 * guards as `CommentComposer`: the honeypot, and when the form was opened.
 */
export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'open' | 'pending' | 'done'>('open');
  const [error, setError] = useState<string>();
  const openedAt = useRef(Date.now());
  const trap = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === 'pending') return;
    if (!isPlausibleEmail(email)) {
      setError(INVALID);
      return;
    }

    setStatus('pending');
    setError(undefined);
    try {
      await subscribeNewsletter({
        email: email.trim(),
        trap: trap.current?.value ?? '',
        openedAt: Math.max(openedAt.current, Date.now() - LONG_AGO_MS),
      });
      setStatus('done');
    } catch (cause: unknown) {
      setStatus('open');
      setError(
        cause instanceof ApiError && cause.status === 422
          ? INVALID
          : cause instanceof ApiError && cause.status === 429
            ? cause.message
            : FAILED,
      );
    }
  }

  if (status === 'done') {
    return (
      <p className={styles.ok} role="status">
        <SiteIcon name="check" />
        C’est noté, à bientôt par e-mail.
      </p>
    );
  }

  return (
    // `noValidate`: the sentence below replaces the browser's own bubble.
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.row}>
        <input
          type="email"
          autoComplete="email"
          className={error === INVALID ? `${styles.field} ${styles.fieldBad}` : styles.field}
          placeholder="vous@exemple.fr"
          aria-label="Votre e-mail"
          aria-invalid={error === INVALID}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(undefined);
          }}
        />
        <button type="submit" className={styles.btn} disabled={status === 'pending'}>
          {status === 'pending' ? 'Envoi…' : 'S’abonner'}
        </button>
      </div>
      <Honeypot ref={trap} />
      {error && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
