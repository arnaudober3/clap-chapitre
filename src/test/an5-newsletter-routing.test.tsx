import { beforeEach, describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { editionLabel } from '../newsletter';
import { aBilan, SEED } from './fixtures';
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

describe('AN-5 admin newsletter routing', () => {
  it('renders the newsletter inside the admin shell at /admin/courrier-du-mois', async () => {
    renderAt('/admin/courrier-du-mois');
    expect(await screen.findByTestId('admin-newsletter-page')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-not-found-page')).toBeNull();
    expect(screen.queryByTestId('not-found-page')).toBeNull();
  });

  it('follows the address it had as "Newsletter"', async () => {
    renderAt('/admin/newsletter');
    expect(await screen.findByTestId('admin-newsletter-page')).toBeInTheDocument();
  });

  it('marks the rail entry as the current section', async () => {
    renderAt('/admin/courrier-du-mois');
    const active = screen
      .getAllByRole('link', { name: 'Courrier du mois' })
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(active.length).toBeGreaterThan(0);
  });

  it('hands the edition month to the shell top bar for mobile', async () => {
    renderAt('/admin/courrier-du-mois');
    const header = within(screen.getByRole('banner'));
    expect(
      await header.findAllByText(`Édition ${editionLabel(aBilan())}`),
    ).not.toHaveLength(0);
  });

  it('is where the dashboard newsletter CTA leads', async () => {
    const user = userEvent.setup();
    renderAt('/admin');
    // The dashboard fetches its cards; the CTA is part of the newsletter one.
    await user.click(await screen.findByRole('link', { name: 'Envoyer' }));
    expect(await screen.findByTestId('admin-newsletter-page')).toBeInTheDocument();
  });
});
