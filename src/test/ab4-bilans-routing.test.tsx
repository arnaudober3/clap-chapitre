import { beforeEach, describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';

// The pages these routes render read the API, so the suite needs content.
beforeEach(() => {
  useTestDb(SEED);
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('AB-4 admin bilans routing', () => {
  it('renders the listing inside the admin shell at /admin/coups-de-coeur', async () => {
    renderAt('/admin/coups-de-coeur');
    expect(await screen.findByTestId('admin-bilans-page')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-not-found-page')).toBeNull();
    // The public bilan page must not be the one that answered.
    expect(screen.queryByTestId('bilan-culturel-page')).toBeNull();
  });

  it('marks the rail entry as the current section', async () => {
    renderAt('/admin/coups-de-coeur');
    const active = screen
      .getAllByRole('link', { name: /Coups de cœur/ })
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(active.length).toBeGreaterThan(0);
  });

  it('renders the editor inside the admin shell for a new bilan and for a month', async () => {
    for (const path of ['/admin/coups-de-coeur/nouveau', '/admin/coups-de-coeur/2026-07']) {
      const { unmount } = renderAt(path);
      expect(await screen.findByTestId('admin-bilan-form-page')).toBeInTheDocument();
      expect(screen.queryByTestId('admin-not-found-page')).toBeNull();
      expect(screen.queryByTestId('not-found-page')).toBeNull();
      unmount();
    }
  });

  it('keeps naming the section in the shell header while the editor is open', async () => {
    renderAt('/admin/coups-de-coeur/2026-07');
    // Same reading as the article form: the shell says which section you are
    // in, the page's own breadcrumb says what you are editing.
    const header = within(screen.getByRole('banner'));
    expect(header.getAllByText('Coups de cœur').length).toBeGreaterThan(0);
    expect(header.queryByText('Un mois à contre-courant')).toBeNull();
  });

  it('sends an unknown month back to the listing', async () => {
    renderAt('/admin/coups-de-coeur/2099-99');
    expect(await screen.findByTestId('admin-bilans-page')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-bilan-form-page')).toBeNull();
  });

  it('follows the addresses from when the section was "Bilan culturel"', async () => {
    const admin = renderAt('/admin/bilans/2026-07');
    expect(await screen.findByTestId('admin-bilan-form-page')).toBeInTheDocument();
    admin.unmount();

    const month = renderAt('/bilan-culturel?mois=2026-07');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Juillet 2026' }),
    ).toBeInTheDocument();
    month.unmount();

    renderAt('/bilan-culturel/archives');
    expect(await screen.findByTestId('bilan-culturel-archives-page')).toBeInTheDocument();
  });
});
