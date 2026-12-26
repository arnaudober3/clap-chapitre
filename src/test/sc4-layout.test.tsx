import { beforeEach, describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Layout from '../components/layout/Layout';
import { MissingPage } from '../components/ui';
import { ThemeProvider } from '../theme/ThemeContext';
import { AuthProvider } from '../auth/AuthContext';
import { aMeSuivre, SEED } from './fixtures';
import { useTestDb } from './api-server';

function renderLayout(initialPath = '/') {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/perdu" element={<MissingPage />} />
              <Route path="*" element={<div>page body</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ThemeProvider>,
  );
}

const menu = () => within(screen.getByRole('navigation', { name: 'Menu' }));

beforeEach(() => {
  useTestDb(SEED);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SC-4 header', () => {
  it('holds the brand, which leads home, and one menu', () => {
    renderLayout();
    expect(screen.getByRole('link', { name: 'Clap et chapitre, accueil' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(menu().getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Films',
      'Séries',
      'Livres',
      'Docs',
      'Coups de cœur',
      'À propos',
    ]);
    // Nothing is hidden behind a button on a phone any more.
    expect(screen.queryByRole('button', { name: /menu/i })).toBeNull();
  });

  it('marks the entry of the current route, and that one only', () => {
    renderLayout('/livres');
    const current = menu()
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.textContent)).toEqual(['Livres']);
  });

  it('switches between light and dark from one button', async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(screen.getByRole('button', { name: 'Passer au thème sombre' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    await user.click(screen.getByRole('button', { name: 'Passer au thème clair' }));
    expect(document.documentElement).not.toHaveAttribute('data-theme', 'dark');
  });
});

describe('SC-4 footer', () => {
  it('lists the networks of "Me suivre", each in a new tab', async () => {
    renderLayout();
    const networks = within(await screen.findByRole('navigation', { name: 'Réseaux' }));
    const links = networks.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      aMeSuivre().socials.map((social) => social.url),
    );
    for (const link of links) expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('subscribes for real, once the address holds up', async () => {
    const user = userEvent.setup();
    const db = await useTestDb(SEED);
    renderLayout();
    const field = screen.getByLabelText('Votre e-mail');

    await user.type(field, 'sacha');
    await user.click(screen.getByRole('button', { name: 'S’abonner' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Il manque quelque chose');
    expect(field).toHaveAttribute('aria-invalid', 'true');

    await user.type(field, '@exemple.fr');
    expect(screen.queryByRole('alert')).toBeNull();
    // Past the three seconds under which the server takes a form for a script's.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000);
    await user.click(screen.getByRole('button', { name: 'S’abonner' }));
    expect(await screen.findByText('C’est noté, à bientôt par e-mail.')).toBeInTheDocument();

    const row = await db
      .prepare('SELECT email FROM newsletter_subscribers')
      .first<{ email: string }>();
    expect(row?.email).toBe('sacha@exemple.fr');
  });

  it('still subscribes from a tab left open for days', async () => {
    const user = userEvent.setup();
    const db = await useTestDb(SEED);
    renderLayout();
    await user.type(screen.getByLabelText('Votre e-mail'), 'sacha@exemple.fr');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3 * 24 * 60 * 60 * 1000);
    await user.click(screen.getByRole('button', { name: 'S’abonner' }));
    await screen.findByText('C’est noté, à bientôt par e-mail.');
    const row = await db
      .prepare('SELECT count(*) AS total FROM newsletter_subscribers')
      .first<{ total: number }>();
    expect(row?.total).toBe(1);
  });

  it('says so when the subscription did not go through, and keeps the address', async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.type(screen.getByLabelText('Votre e-mail'), 'sacha@exemple.fr');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    await user.click(screen.getByRole('button', { name: 'S’abonner' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’inscription n’est pas passée.');
    expect(screen.getByLabelText('Votre e-mail')).toHaveValue('sacha@exemple.fr');
  });

  it('offers no subscription on a page with nothing to follow', () => {
    renderLayout('/perdu');
    expect(screen.queryByTestId('follow-form')).toBeNull();
  });
});
