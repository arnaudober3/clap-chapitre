/** The admin's home: what waits, then the audience. */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { SEED } from './fixtures';
import { useTestDb } from './api-server';
import { openAdmin } from './openAdmin';

/** Six views in the last 30 days, two of them in the last 7; three in the 30 before. */
const EVENTS = `
INSERT INTO view_hits (target_type, target_id, viewed_at) VALUES
  ${[1, 2, 10, 12, 15, 25, 31, 40, 50]
    .map((days) => `('article', 'un-dernier-ete', datetime('now', '-${days} days'))`)
    .join(',')};
INSERT INTO comments (id,target_type,target_id,author,is_author,body,likes,position,status,created_at) VALUES
  ('p1','article','un-dernier-ete','Sacha',0,'A',0,5,'pending','2026-08-02 10:00:00'),
  ('p2','article','un-dernier-ete','Alix',0,'B',0,6,'pending','2026-08-04 10:00:00');
INSERT INTO bilans (id,year,month,month_label,title,status) VALUES ('2026-08',2026,8,'Août','T','draft');
INSERT INTO article_sections (article_id, kind, excerpt, body, status) VALUES
  ('l-annee-de-la-pluie', 'opinion', 'A', 'Texte.', 'draft');
`;

const kpi = (label: string) =>
  screen.getAllByTestId('kpi').find((node) => within(node).queryByText(label))!;

describe('TB-3 what waits', () => {
  beforeEach(async () => {
    await useTestDb(SEED + EVENTS);
  });

  it('lists it by urgency, each on its way to where it is done', async () => {
    openAdmin('/admin');
    const todo = within(await screen.findByTestId('todo-list'));
    const rows = todo.getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/admin/commentaires',
      '/admin/courrier-du-mois?mois=2026-07',
      '/admin/coups-de-coeur/2026-08',
      ...rows.slice(3).map((row) => row.getAttribute('href')),
    ]);
    expect(rows[0]).toHaveTextContent('2 commentaires à relire');
    expect(rows[0]).toHaveTextContent('Le plus ancien attend depuis le 2 août');
    expect(rows[1]).toHaveTextContent('Courrier de juillet');
    expect(rows[2]).toHaveTextContent('Août 2026');
    const drafts = rows.slice(3).map((row) => row.textContent);
    expect(drafts).toHaveLength(2);
    expect(drafts.some((text) => /Contre-champs.*Critique en brouillon/.test(text!))).toBe(true);
    expect(drafts.some((text) => /pluie.*Opinion en brouillon · modifiée/.test(text!))).toBe(true);
  });

  it('opens an article on the section that waits', async () => {
    const { user } = openAdmin('/admin');
    await user.click(await screen.findByRole('link', { name: /Opinion en brouillon/ }));
    expect(await screen.findByRole('tab', { name: /^Opinion/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('puts an e-mail that never left first', async () => {
    await useTestDb(`${SEED}${EVENTS}
      INSERT INTO newsletter_sends (id,bilan_id,subject,title,status)
      VALUES ('x','2026-07','S','T','failed');`);
    openAdmin('/admin');
    const [first, ...others] = within(await screen.findByTestId('todo-list')).getAllByRole('link');
    expect(first).toHaveTextContent('Le courrier de juillet n’est pas parti');
    expect(others.some((row) => row.textContent?.includes('Courrier de juillet'))).toBe(false);
  });
});

describe('TB-3 the audience', () => {
  it('counts the period on screen against the one before', async () => {
    await useTestDb(SEED + EVENTS);
    const { user } = openAdmin('/admin');
    await screen.findByTestId('audience');
    expect(kpi('Vues')).toHaveTextContent(/^6Vues\+100\s%$/);
    expect(kpi('J’aime')).toHaveTextContent('Autant');
    expect(screen.getByRole('img', { name: 'Vues par jour, 6 au total' }).children).toHaveLength(30);

    await user.click(screen.getByRole('button', { name: '7 jours' }));
    await waitFor(() => expect(kpi('Vues')).toHaveTextContent(/^2Vues/));
    expect(screen.getByText('Évolution par rapport aux 7 jours précédents')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '12 mois' }));
    const chart = await screen.findByRole('img', { name: 'Vues par mois, 9 au total' });
    expect(chart.children).toHaveLength(12);
  });

  it('ranks articles and months together, each linking to its own editor', async () => {
    await useTestDb(SEED + EVENTS);
    openAdmin('/admin');
    const audience = within(await screen.findByTestId('audience'));
    expect(audience.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/admin/coups-de-coeur/2026-07',
      '/admin/articles/un-dernier-ete',
      '/admin/articles/l-annee-de-la-pluie',
    ]);
  });

  it('says so while there is nothing to do and nothing to count', async () => {
    await useTestDb();
    openAdmin('/admin');
    expect(
      await screen.findByText('Rien n’attend. Tout ce qui est écrit est en ligne.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Les premiers chiffres arriveront avec les premières visites.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Vues par/ })).toBeNull();
  });
});
