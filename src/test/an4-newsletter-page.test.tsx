/** "Courrier du mois": the preview, and the three things that can be done with it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { EDITOR_EMAIL } from '../newsletter';
import { SEED } from './fixtures';
import { setResendOutcome, useTestDb } from './api-server';
import { dialog, openAdmin } from './openAdmin';
import type { D1Database } from '../../functions/types';

const TWO_MONTHS = `${SEED}
INSERT INTO bilans (id,year,month,month_label,title,mood,status,published_at)
VALUES ('2026-06',2026,6,'Juin','Un mois plus calme',NULL,'published','2026-07-02');
INSERT INTO bilan_avis (bilan_id,article_id,position) VALUES ('2026-06','un-dernier-ete',1);
INSERT INTO newsletter_subscribers (email,status,subscribed_at,unsubscribe_token) VALUES
  ('a@exemple.fr','subscribed','2026-08-01 10:00:00','tok-a'),
  ('b@exemple.fr','subscribed','2026-08-01 10:00:00','tok-b');
`;

let db: D1Database;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-08-03T10:00:00Z') });
  db = await useTestDb(TWO_MONTHS);
});
afterEach(() => {
  vi.useRealTimers();
});

const sends = async () =>
  (
    await db
      .prepare('SELECT bilan_id, subject, status, scheduled_at FROM newsletter_sends')
      .all()
  ).results;
const preview = async () =>
  within(await screen.findByRole('region', { name: 'Aperçu de l’e-mail' }));

describe('AN-4 the preview', () => {
  it('opens on the newest month, headed by the subject as it is typed', async () => {
    const { user } = openAdmin('/admin/courrier-du-mois');
    const subject = await screen.findByLabelText('Objet');
    expect(subject).toHaveValue('Les longues soirées');
    const mail = await preview();
    expect(mail.getByText('Un mois de lumière rasante.')).toBeInTheDocument();
    expect(mail.getAllByTestId('mail-highlight')).toHaveLength(2);

    await user.type(subject, ' !');
    expect(mail.getByRole('heading', { name: 'Les longues soirées !' })).toBeInTheDocument();
  });

  it('switches month, and can be opened on one', async () => {
    const { user, unmount } = openAdmin('/admin/courrier-du-mois');
    await user.click(await screen.findByRole('button', { name: 'Mois : Juillet 2026' }));
    await user.click(screen.getByRole('button', { name: 'Juin 2026' }));
    await waitFor(() => expect(screen.getByLabelText('Objet')).toHaveValue('Un mois plus calme'));
    unmount();

    openAdmin('/admin/courrier-du-mois?mois=2026-06');
    expect(await screen.findByLabelText('Objet')).toHaveValue('Un mois plus calme');
  });

  it('has nothing to compose without a published month', async () => {
    await useTestDb();
    openAdmin('/admin/courrier-du-mois');
    expect(
      await screen.findByText('Le courrier se compose à partir d’un mois publié.'),
    ).toBeInTheDocument();
  });
});

describe('AN-4 sending', () => {
  it('asks first, sends to everyone, and is then done with that month', async () => {
    const { user } = openAdmin('/admin/courrier-du-mois');
    await user.click(await screen.findByRole('button', { name: 'Envoyer' }));
    const box = await dialog();
    expect(box.getByText('Envoyer à 2 abonné·es ?')).toBeInTheDocument();
    expect(await sends()).toEqual([]);

    await user.click(box.getByRole('button', { name: 'Envoyer' }));
    expect(await screen.findByText('Courrier envoyé à 2 abonné·es.')).toBeInTheDocument();
    expect(await screen.findByText('Le 3 août, à 2 abonné·es.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Envoyer' })).toBeNull();
    expect(screen.getByTestId('newsletter-send')).toHaveTextContent('Courrier de juillet');
  });

  it('says so when it did not leave, and stays ready to', async () => {
    setResendOutcome('fail');
    const { user } = openAdmin('/admin/courrier-du-mois');
    await user.click(await screen.findByRole('button', { name: 'M’envoyer un test' }));
    expect(await screen.findByText('Le test n’est pas parti. Réessayez.')).toBeInTheDocument();
    setResendOutcome('ok');
    await user.click(screen.getByRole('button', { name: 'M’envoyer un test' }));
    expect(await screen.findByText(`Test envoyé à ${EDITOR_EMAIL}.`)).toBeInTheDocument();
    expect(await sends()).toEqual([]);
  });

  it('cannot go out without a subject', async () => {
    const { user } = openAdmin('/admin/courrier-du-mois');
    await user.clear(await screen.findByLabelText('Objet'));
    for (const name of ['Envoyer', 'Programmer', 'M’envoyer un test']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });
});

describe('AN-4 booking a departure', () => {
  it('proposes tomorrow at nine, books the day and hour picked, in Paris time', async () => {
    const { user } = openAdmin('/admin/courrier-du-mois');
    await user.click(await screen.findByRole('button', { name: 'Programmer' }));
    expect(screen.getByRole('button', { name: 'Jour : Demain' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Heure : 9/ }));
    await user.click(screen.getByRole('button', { name: /^18/ }));
    await user.click(screen.getByRole('button', { name: 'Programmer' }));

    expect(await screen.findByText('Départ programmé.')).toBeInTheDocument();
    expect(await screen.findByText(/^mardi 4 août à 18\sh$/)).toBeInTheDocument();
    expect(await sends()).toEqual([
      {
        bilan_id: '2026-07',
        subject: 'Les longues soirées',
        status: 'scheduled',
        scheduled_at: '2026-08-04 16:00:00',
      },
    ]);
  });

  it('books the new subject again, moves the departure, and undoes a cancellation', async () => {
    await db.exec(`INSERT INTO newsletter_sends (id,bilan_id,subject,title,status,scheduled_at)
      VALUES ('dep','2026-07','Mon objet','T','scheduled','2026-08-05 07:00:00');`);
    const { user } = openAdmin('/admin/courrier-du-mois');
    expect(await screen.findByText(/^mercredi 5 août à 9\sh$/)).toBeInTheDocument();
    expect(screen.getByLabelText('Objet')).toHaveValue('Mon objet');

    await user.type(screen.getByLabelText('Objet'), ' neuf');
    await user.click(screen.getByRole('button', { name: 'Enregistrer l’objet' }));
    await waitFor(async () => expect((await sends())[0]).toMatchObject({ subject: 'Mon objet neuf' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Enregistrer l’objet' })).toBeNull(),
    );

    await user.click(screen.getByRole('button', { name: 'Annuler le départ' }));
    expect(await screen.findByText('Départ annulé.')).toBeInTheDocument();
    expect(await sends()).toEqual([]);
    await user.click(await screen.findByRole('button', { name: 'Annuler' }));
    await waitFor(async () =>
      expect((await sends())[0]).toMatchObject({
        subject: 'Mon objet neuf',
        scheduled_at: '2026-08-05 07:00:00',
      }),
    );
  });
});
