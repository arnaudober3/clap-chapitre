import { useState } from 'react';
import {
  cancelNewsletterSchedule,
  scheduleNewsletter,
  sendNewsletter,
  sendNewsletterTest,
} from '../../api/mutations';
import { useMutation } from '../../api/useMutation';
import { useAdminShell } from '../../components/layout/adminShell';
import { Menu } from '../../components/ui';
import { frNumber, ofMonthId, subscribersLabel } from '../../format';
import {
  EDITOR_EMAIL,
  departureDay,
  departureDays,
  hourLabel,
  hoursOn,
  proposedSlot,
  slotLabel,
  slotOf,
  type ScheduleSlot,
} from '../../newsletter';
import type { NewsletterSchedule, NewsletterStats } from '../../api/admin';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminNewsletter.module.css';

export interface SendPanelProps {
  bilanId: string;
  subject: string;
  onSubject(subject: string): void;
  stats: NewsletterStats;
  booked?: NewsletterSchedule;
  /** A brève is open: the e-mail waits until it is saved. */
  writing: boolean;
  /** Something left, was booked or was cancelled: the page's figures are stale. */
  onChanged(): void;
}

/** A menu keeps showing a value it would no longer offer. */
function withCurrent(options: string[], current: string): string[] {
  return options.includes(current) ? options : [current, ...options];
}

export default function SendPanel({
  bilanId,
  subject,
  onSubject,
  stats,
  booked,
  writing,
  onChanged,
}: SendPanelProps) {
  const { toast, ask } = useAdminShell();
  const send = useMutation(sendNewsletter);
  const test = useMutation(sendNewsletterTest);
  const book = useMutation(scheduleNewsletter);
  const cancel = useMutation(cancelNewsletterSchedule);
  /** The slot being chosen; absent while the form is closed. */
  const [slot, setSlot] = useState<ScheduleSlot>();

  const departure = booked && slotOf(booked.scheduledAt);
  const readers = subscribersLabel(stats.total);
  const titled = subject.trim() !== '';
  const ready = titled && !writing;

  function askSend() {
    ask({
      title: `Envoyer à ${readers} ?`,
      text: `Le courrier ${ofMonthId(bilanId)} part tout de suite. Il ne pourra pas être rattrapé.`,
      ok: 'Envoyer',
      onOk: async () => {
        const sent = await send.run(bilanId, subject.trim());
        if (!sent) return;
        const lost = sent.failureCount > 0 ? `, ${sent.failureCount} non remis` : '';
        toast(`Courrier envoyé à ${subscribersLabel(sent.recipientCount)}${lost}.`);
        onChanged();
      },
    });
  }

  async function schedule({ date, time }: ScheduleSlot, said: string) {
    if (!(await book.run(bilanId, subject.trim(), date, time))) return;
    setSlot(undefined);
    toast(said);
    onChanged();
  }

  async function unbook() {
    if (!booked || !departure) return;
    const done = await cancel.run(bilanId).then(() => true);
    if (!done) return;
    toast('Départ annulé.', {
      undo: () => {
        scheduleNewsletter(bilanId, booked.subject, departure.date, departure.time).then(
          onChanged,
          () => toast('Le départ n’est pas programmé. Réessayez.'),
        );
      },
    });
    onChanged();
  }

  async function sendTest() {
    if (await test.run(bilanId, subject.trim(), EDITOR_EMAIL)) {
      toast(`Test envoyé à ${EDITOR_EMAIL}.`);
    }
  }

  function changeDay(date: string) {
    if (!slot) return;
    const hours = hoursOn(date);
    setSlot({ date, time: hours.includes(slot.time) ? slot.time : hours[0] });
  }

  return (
    <section data-testid="newsletter-send-panel">
      <div className={admin.f}>
        <label htmlFor="newsletter-subject">Objet</label>
        <input
          id="newsletter-subject"
          className={site.field}
          value={subject}
          placeholder="Les longues soirées"
          onChange={(event) => onSubject(event.target.value)}
        />
      </div>
      <p>
        <b className={admin.ink}>{readers}</b>{' '}
        <span className={site.small}>
          {stats.monthDelta > 0 ? '+' : stats.monthDelta < 0 ? '−' : ''}
          {frNumber(Math.abs(stats.monthDelta))} en 30 jours
        </span>
      </p>

      {slot ? (
        <>
          <div className={styles.when}>
            <div className={admin.f}>
              <span className={admin.lab}>Jour</span>
              <Menu
                label="Jour"
                options={withCurrent(departureDays(), slot.date).map((id) => ({
                  id,
                  label: departureDay(id),
                }))}
                value={slot.date}
                onChange={changeDay}
              />
            </div>
            <div className={admin.f}>
              <span className={admin.lab}>Heure</span>
              <Menu
                label="Heure"
                options={withCurrent(hoursOn(slot.date), slot.time).map((id) => ({
                  id,
                  label: hourLabel(id),
                }))}
                value={slot.time}
                onChange={(time) => setSlot({ ...slot, time })}
                end
              />
            </div>
          </div>
          {book.error && !book.pending && (
            <p className={site.err} role="alert">
              Le départ n’est pas programmé. Réessayez.
            </p>
          )}
          <button
            type="button"
            className={`${site.btn} ${admin.wide}`}
            disabled={book.pending || !ready}
            onClick={() => void schedule(slot, 'Départ programmé.')}
          >
            {book.pending ? 'Enregistrement…' : 'Programmer'}
          </button>
          <button
            type="button"
            className={`${site.btn} ${site.btnLine} ${admin.wide}`}
            onClick={() => {
              setSlot(undefined);
              book.reset();
            }}
          >
            Annuler
          </button>
        </>
      ) : booked && departure ? (
        <>
          <p>
            Départ <b className={admin.ink}>{slotLabel(departure)}</b>
          </p>
          {/* The subject leaves with the booking: a new one has to be booked again. */}
          {subject.trim() !== booked.subject && titled && (
            <button
              type="button"
              className={`${site.btn} ${admin.wide}`}
              disabled={book.pending}
              onClick={() => void schedule(departure, 'Objet enregistré.')}
            >
              {book.pending ? 'Enregistrement…' : 'Enregistrer l’objet'}
            </button>
          )}
          <button
            type="button"
            className={`${site.btn} ${site.btnLine} ${admin.wide}`}
            onClick={() => setSlot(departure)}
          >
            Modifier
          </button>
          <button
            type="button"
            className={`${admin.link} ${admin.centred}`}
            disabled={cancel.pending}
            onClick={() => void unbook()}
          >
            Annuler le départ
          </button>
          {cancel.error && !cancel.pending && (
            <p className={site.err} role="alert">
              Le départ n’est pas annulé. Réessayez.
            </p>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            className={`${site.btn} ${writing ? site.btnLine : ''} ${admin.wide}`}
            disabled={send.pending || !ready}
            onClick={askSend}
          >
            {send.pending ? 'Envoi…' : 'Envoyer'}
          </button>
          <button
            type="button"
            className={`${site.btn} ${site.btnLine} ${admin.wide}`}
            disabled={send.pending || !ready}
            onClick={() => setSlot(proposedSlot())}
          >
            Programmer
          </button>
          {send.error && !send.pending && (
            <p className={site.err} role="alert">
              Le courrier n’est pas parti. Réessayez.
            </p>
          )}
        </>
      )}

      {writing ? (
        <p className={`${site.small} ${styles.first}`}>Enregistrez d’abord la brève.</p>
      ) : (
        <button
          type="button"
          className={`${admin.link} ${admin.centred}`}
          disabled={test.pending || !ready}
          onClick={() => void sendTest()}
        >
          {test.pending ? 'Envoi du test…' : 'M’envoyer un test'}
        </button>
      )}
      {test.error && !test.pending && (
        <p className={site.err} role="alert">
          Le test n’est pas parti. Réessayez.
        </p>
      )}
    </section>
  );
}
