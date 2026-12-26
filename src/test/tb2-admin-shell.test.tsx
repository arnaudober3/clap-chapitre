/** The bar, and what outlives a page: the unsaved-text guard and the lost session. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { adminNav } from '../components/layout/adminNav';
import { TOAST_MS } from '../components/layout/adminShell';
import { TOKEN_KEY } from '../auth/auth';
import { TEST_PASSWORD } from './credentials';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { breakWrites, dialog, more, openAdmin } from './openAdmin';
import type { D1Database } from '../../functions/types';

const PENDING = `INSERT INTO comments (id,target_type,target_id,author,is_author,body,likes,position,status)
  VALUES ('p1','article','un-dernier-ete','Sacha',0,'Très juste.',0,5,'pending');`;

let db: D1Database;

beforeEach(async () => {
  db = await useTestDb(SEED + PENDING);
});

const bar = () => within(screen.getByRole('navigation', { name: 'Menu de l’admin' }));
const title = async () =>
  (await db.prepare("SELECT title FROM articles WHERE id = 'un-dernier-ete'").first<{ title: string }>())
    ?.title;

describe('TB-2 the bar', () => {
  it('lists the six pages, the way out, and what waits to be read', async () => {
    openAdmin('/admin');
    expect(await bar().findByText('1')).toHaveAccessibleName(/1 à relire/);
    expect(bar().getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(
      adminNav.map((item) => item.to),
    );
    expect(bar().getByRole('link', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Voir le site' })).toHaveAttribute('href', '/');
  });

  it('leaves no destination on the 404, which an unknown address gets', async () => {
    for (const item of adminNav) {
      const { unmount } = openAdmin(item.to);
      expect(screen.queryByTestId('admin-not-found-page'), item.to).toBeNull();
      unmount();
    }
    openAdmin('/admin/zzz');
    expect(
      within(screen.getByTestId('admin-not-found-page')).getByRole('link', {
        name: 'Revenir à l’accueil',
      }),
    ).toHaveAttribute('href', '/admin');
    expect(screen.queryByTestId('not-found-page')).toBeNull();
  });

  it('signs out', async () => {
    const { user } = openAdmin('/admin');
    await user.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(await screen.findByTestId('admin-login-page')).toBeInTheDocument();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe('TB-2 leaving an unsaved text', () => {
  async function writeThenLeave() {
    const view = openAdmin('/admin/articles/un-dernier-ete');
    await view.user.type(await screen.findByLabelText('Titre'), ' !');
    await view.user.click(bar().getByRole('link', { name: 'À propos' }));
    return { ...view, box: await dialog() };
  }

  it('asks, and "Rester" stays', async () => {
    const { user, box } = await writeThenLeave();
    expect(box.getByRole('button', { name: 'Rester' })).toHaveFocus();
    await user.click(box.getByRole('button', { name: 'Rester' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByLabelText('Titre')).toHaveValue('Un dernier été !');
  });

  it('"Quitter" goes without saving', async () => {
    const { user, box } = await writeThenLeave();
    await user.click(box.getByRole('button', { name: 'Quitter' }));
    expect(await screen.findByTestId('admin-apropos-page')).toBeInTheDocument();
    expect(await title()).toBe('Un dernier été');
  });

  it('"Enregistrer et quitter" saves, then goes', async () => {
    const { user, box } = await writeThenLeave();
    await user.click(box.getByRole('button', { name: 'Enregistrer et quitter' }));
    expect(await screen.findByTestId('admin-apropos-page')).toBeInTheDocument();
    expect(await title()).toBe('Un dernier été !');
  });

  it('stays when that save fails', async () => {
    const { user, box } = await writeThenLeave();
    const repair = breakWrites();
    await user.click(box.getByRole('button', { name: 'Enregistrer et quitter' }));
    expect(await screen.findByText(/^Pas enregistré\./)).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByLabelText('Titre')).toHaveValue('Un dernier été !');
    repair();
  });

  it('holds a closing tab, and signing out too', async () => {
    const { user } = openAdmin('/admin/articles/un-dernier-ete');
    const closing = () => !fireEvent(window, new Event('beforeunload', { cancelable: true }));
    await screen.findByLabelText('Titre');
    expect(closing()).toBe(false);
    await user.type(screen.getByLabelText('Titre'), ' !');
    expect(closing()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect((await dialog()).getByText('Quitter sans enregistrer ?')).toBeInTheDocument();
    expect(window.localStorage.getItem(TOKEN_KEY)).not.toBeNull();
  });
});

describe('TB-2 a session that ends while writing', () => {
  it('asks for the password over the text, then saves it', async () => {
    const { user } = openAdmin('/admin/articles/un-dernier-ete');
    await user.type(await screen.findByLabelText('Titre'), ' !');
    window.localStorage.setItem(TOKEN_KEY, 'jeton.plus.valable');
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }));

    const box = await dialog();
    expect(box.getByText('Session expirée')).toBeInTheDocument();
    await user.type(box.getByLabelText('Mot de passe'), 'faux');
    await user.click(box.getByRole('button', { name: 'Se reconnecter' }));
    expect(await box.findByRole('alert')).toHaveTextContent('incorrect');

    await user.type(box.getByLabelText('Mot de passe'), TEST_PASSWORD);
    await user.click(box.getByRole('button', { name: 'Se reconnecter' }));
    await waitFor(async () => expect(await title()).toBe('Un dernier été !'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByTestId('admin-article-form')).toBeInTheDocument();
  });
});

describe('TB-2 the toast', () => {
  afterEach(() => vi.useRealTimers());

  it('goes away by itself, and "Annuler" with it', async () => {
    const { user } = openAdmin('/admin/articles/un-dernier-ete');
    await screen.findByLabelText('Titre');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await more(user, 'Dépublier la critique');
    expect(await screen.findByText('La critique n’est plus en ligne.')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(TOAST_MS));
    expect(screen.queryByText('La critique n’est plus en ligne.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
  });
});
