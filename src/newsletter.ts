/**
 * "Le courrier du mois" is not written by hand: it is composed from a month, so
 * this module maps a real `Bilan` onto what the preview shows — the same shape
 * `functions/_lib/newsletter-email.ts` builds for the real send — and speaks the
 * dates of a send. Pure, network-free.
 */
import type { Bilan } from '../shared/content';
import { MEDIUM_LABEL } from './media';
import { accrocheOf } from './sections';
import { dayLabel } from './format';

/** One coup de cœur as the e-mail renders it. */
export interface NewsletterHighlight {
  id: string;
  /** 'Film', 'Série'… */
  medium: string;
  title: string;
  /** The avis' Accroche. */
  hook: string;
  /** Cover art — an R2 object key, or '' for no image yet. */
  cover: string;
}

/** A whole edition, ready to preview. Its heading is the subject the editor types. */
export interface NewsletterEdition {
  mood: string;
  highlights: NewsletterHighlight[];
  /** The label of the button, which counts the whole selection. */
  cta: string;
}

/** A departure on the Paris calendar: a sortable ISO day and a 24h "HH:MM" time. */
export interface ScheduleSlot {
  date: string;
  time: string;
}

/** The newsletter is a teaser: it shows the first two and sends the reader to the site. */
export const HIGHLIGHTS_IN_EMAIL = 2;

/** Where "M'envoyer un test" goes. The server has no notion of "the editor's e-mail". */
export const EDITOR_EMAIL = 'marie-zoe@clapetchapitre.fr';

/** How far ahead a departure can be booked, today included. */
const DAYS_AHEAD = 14;

/** The hours offered. Nobody is written to at night. */
const FIRST_HOUR = 7;
const LAST_HOUR = 22;

export function editionFor(bilan: Bilan): NewsletterEdition {
  const count = bilan.avis.length;
  return {
    mood: bilan.mood ?? '',
    cta: count > HIGHLIGHTS_IN_EMAIL ? `Voir les ${count} coups de cœur` : 'Voir sur le site',
    highlights: bilan.avis.slice(0, HIGHLIGHTS_IN_EMAIL).map((avis) => ({
      id: avis.id,
      medium: MEDIUM_LABEL[avis.medium],
      title: avis.title,
      hook: accrocheOf(avis),
      cover: avis.cover,
    })),
  };
}

/** What a month's e-mail wears: two theme tokens and three files of `public/courrier/`. */
export interface MonthDesign {
  /** Names of custom properties, without `var()`. */
  background: string;
  edge: string;
  paysage: string;
  rabat: string;
  timbre: string;
}

/** Whether Easter Sunday falls in March — the Gregorian computus. */
function easterInMarch(year: number): boolean {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = Math.floor((a + 11 * d + 22 * e) / 451);
  return Math.floor((d + e - 7 * f + 114) / 31) === 3;
}

/**
 * The design of the month an edition covers, whenever it is sent. The Easter eggs of
 * `timbre-04` go to March when Easter does, and April then takes the spare stamp.
 * `functions/_lib/newsletter-email.ts` has the same rule.
 */
export function monthDesign(year: number, month: number): MonthDesign {
  const number = String(month).padStart(2, '0');
  let stamp = number;
  if ((month === 3 || month === 4) && easterInMarch(year)) stamp = month === 3 ? '04' : 'livre';
  return {
    background: `--month-${number}`,
    edge: `--month-${number}-edge`,
    paysage: `paysage-${number}.png`,
    rabat: `rabat-${number}.png`,
    timbre: `timbre-${stamp}.png`,
  };
}

/** A stored UTC instant ("2026-07-18 07:00:00"), as the clock reads in Paris. */
export function slotOf(utcInstant: string): ScheduleSlot {
  return parisSlot(new Date(`${utcInstant.replace(' ', 'T')}Z`));
}

function parisSlot(date: Date): ScheduleSlot {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
}

/** "18 juillet", the Paris day of a stored instant. */
export function instantDay(utcInstant: string, now: Date = new Date()): string {
  return dayLabel(slotOf(utcInstant).date, now);
}

/** "9 h", "9 h 30" */
export function hourLabel(time: string): string {
  const [hour, minute] = time.split(':');
  return `${Number(hour)}\u00a0h${minute === '00' ? '' : `\u00a0${minute}`}`;
}

function weekday(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const label = new Date(year, month - 1, day).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return label.replace(/\b1 /, '1er ');
}

/** "mercredi 5 août à 9 h" */
export function slotLabel(slot: ScheduleSlot): string {
  return `${weekday(slot.date)} à ${hourLabel(slot.time)}`;
}

function daysAfter(date: string, count: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + count)).toISOString().slice(0, 10);
}

/** The hours a day still offers: all of them, except on the day itself. */
export function hoursOn(date: string, now: Date = new Date()): string[] {
  const today = parisSlot(now);
  return Array.from(
    { length: LAST_HOUR - FIRST_HOUR + 1 },
    (_, index) => `${String(FIRST_HOUR + index).padStart(2, '0')}:00`,
  ).filter((time) => date > today.date || time > today.time);
}

/** A day the way it is said: "Demain", "Mercredi 5 août". */
export function departureDay(date: string, now: Date = new Date()): string {
  const today = parisSlot(now).date;
  if (date === today) return 'Aujourd’hui';
  if (date === daysAfter(today, 1)) return 'Demain';
  const label = weekday(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** The days a departure can be booked on. */
export function departureDays(now: Date = new Date()): string[] {
  const today = parisSlot(now).date;
  return Array.from({ length: DAYS_AHEAD }, (_, index) => daysAfter(today, index)).filter(
    (date) => hoursOn(date, now).length > 0,
  );
}

/** What the form opens on: tomorrow morning. */
export function proposedSlot(now: Date = new Date()): ScheduleSlot {
  return { date: daysAfter(parisSlot(now).date, 1), time: '09:00' };
}
