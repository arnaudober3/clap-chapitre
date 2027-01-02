/** The months' listing: by year, with what each holds and where its e-mail stands. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { useTestDb } from './api-server';
import { openAdmin } from './openAdmin';

const CATALOGUE = `
INSERT INTO articles (id,title,medium,excerpt,cover,author,status,published_at)
VALUES ('un','Un','film','E.','','M','published','2026-06-01'),
       ('deux','Deux','livre','E.','','M','published','2026-06-02');
INSERT INTO bilans (id,year,month,month_label,title,status,published_at,views,likes) VALUES
  ('2026-08',2026,8,'Août','T','draft',NULL,0,0),
  ('2026-07',2026,7,'Juillet','T','published','2026-08-02',3420,148),
  ('2026-06',2026,6,'Juin','T','published','2026-07-02',1,0),
  ('2025-12',2025,12,'Décembre','T','published','2026-01-02',10,2);
INSERT INTO bilan_avis (bilan_id,article_id,position) VALUES ('2026-07','un',0),('2026-07','deux',1);
INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,scheduled_at,sent_at) VALUES
  ('a','2026-06','S','T','scheduled','2026-09-14 07:00:00',NULL),
  ('b','2025-12','S','T','sent',NULL,'2026-01-03 08:00:00');
`;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-10T12:00:00Z') });
  await useTestDb(CATALOGUE);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('AB-3 the months', () => {
  it('lists every month under its year, newest first, drafts included', async () => {
    openAdmin('/admin/coups-de-coeur');
    const rows = await screen.findAllByTestId('bilan-row');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual(
      ['2026-08', '2026-07', '2026-06', '2025-12'].map((id) => `/admin/coups-de-coeur/${id}`),
    );
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['2026', '2025']);
  });

  it('says where each e-mail stands, and shows the covers and the figures', async () => {
    openAdmin('/admin/coups-de-coeur');
    const [august, july, june, december] = await screen.findAllByTestId('bilan-row');
    expect(august).toHaveTextContent('Brouillon');
    expect(august).not.toHaveTextContent('vues');
    expect(july).toHaveTextContent('À envoyer');
    expect(july).toHaveTextContent(/3\s420\svues/);
    expect(within(july).getAllByTestId('cover')).toHaveLength(2);
    expect(june).toHaveTextContent('Départ le 14 septembre');
    expect(june).toHaveTextContent(/1\svue(?!s)/);
    expect(december).toHaveTextContent('Envoyé le3 janvier');
  });

  it('offers the current month only while it has not been started', async () => {
    vi.setSystemTime(new Date('2026-08-20T12:00:00Z'));
    openAdmin('/admin/coups-de-coeur');
    await screen.findAllByTestId('bilan-row');
    expect(screen.queryByRole('link', { name: /^Préparer/ })).toBeNull();
  });

  it('offers it by its name on an empty site', async () => {
    await useTestDb();
    openAdmin('/admin/coups-de-coeur');
    expect(await screen.findByText('Aucun mois publié pour l’instant.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Préparer septembre 2026' })).toHaveAttribute(
      'href',
      '/admin/coups-de-coeur/nouveau',
    );
  });
});
