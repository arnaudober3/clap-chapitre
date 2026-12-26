import { beforeEach, describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import BilanCulturelPage from '../pages/BilanCulturel';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';

/** A second, older month, so "the latest" is a choice and not the only option. */
const OLDER = `
INSERT INTO bilans (id,year,month,month_label,title,mood,status,published_at,views,likes)
VALUES ('2026-05',2026,5,'Mai','Le mois des seuils','Un mois en demi-teinte.','published','2026-06-02',900,20);
INSERT INTO bilan_avis (bilan_id,article_id,position) VALUES ('2026-05','l-annee-de-la-pluie',1);
`;

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/coups-de-coeur" element={<BilanCulturelPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('BC-5 BilanCulturelPage', () => {
  beforeEach(() => {
    useTestDb(SEED + OLDER);
  });

  it('shows the latest month, its mood and its selection', async () => {
    renderAt('/coups-de-coeur');
    expect(await screen.findByText('Un mois de lumière rasante.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Coups de cœur' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Choisir un mois, Juillet 2026' }),
    ).toBeInTheDocument();
    const cards = screen.getAllByTestId('review-card');
    expect(cards.map((card) => card.getAttribute('href'))).toEqual([
      '/article/un-dernier-ete',
      '/article/l-annee-de-la-pluie',
    ]);
  });

  it('shows an older month and its own selection at ?mois=<older id>', async () => {
    renderAt('/coups-de-coeur?mois=2026-05');
    expect(await screen.findByText('Un mois en demi-teinte.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choisir un mois, Mai 2026' })).toBeInTheDocument();
    expect(screen.getAllByTestId('review-card')).toHaveLength(1);
  });

  it('opens the list of months, and goes to the one picked', async () => {
    const user = userEvent.setup();
    renderAt('/coups-de-coeur');
    await screen.findByText('Un mois de lumière rasante.');
    const trigger = screen.getByRole('button', { name: /Choisir un mois/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    const panel = screen.getByTestId('month-panel');
    expect(within(panel).getByRole('heading', { name: '2026' })).toBeInTheDocument();
    const links = await within(panel).findAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Juillet', 'Mai']);
    expect(links[0]).toHaveAttribute('aria-current', 'true');

    await user.click(links[1]);
    expect(screen.queryByTestId('month-panel')).toBeNull();
    expect(await screen.findByText('Un mois en demi-teinte.')).toBeInTheDocument();
  });

  it('closes the list on Escape and gives the focus back', async () => {
    const user = userEvent.setup();
    renderAt('/coups-de-coeur');
    const trigger = await screen.findByRole('button', { name: /Choisir un mois/ });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('month-panel')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('falls back to the latest month on an unknown one', async () => {
    // The endpoint answers 404 for a month that is not there; the page asks for
    // the newest one rather than showing a dead end, since ?mois= comes from a
    // link that may simply have aged.
    renderAt('/coups-de-coeur?mois=2099-13');
    expect(await screen.findByText('Un mois de lumière rasante.')).toBeInTheDocument();
  });

  it('shows the empty state when there is no month at all', async () => {
    // An empty database — which is what the site ships with.
    useTestDb();
    renderAt('/coups-de-coeur');
    expect(await screen.findByTestId('page-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('month-picker')).toBeNull();
  });
});
