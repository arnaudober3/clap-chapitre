import { describe, expect, it } from 'vitest';
import {
  HIGHLIGHTS_IN_EMAIL,
  departureDay,
  departureDays,
  editionFor,
  hourLabel,
  hoursOn,
  instantDay,
  proposedSlot,
  slotLabel,
  slotOf,
} from '../newsletter';
import { aBilan, anArticle } from './fixtures';

/** Friday 31 July 2026, 14:30 in Paris. */
const NOW = new Date('2026-07-31T12:30:00Z');

describe('AN-1 the edition', () => {
  it('teases the first two choices and counts them all', () => {
    const three = ['un', 'deux', 'trois'].map((id) => anArticle({ id }));
    const edition = editionFor(aBilan({ avis: three }));
    expect(edition.highlights.map((item) => item.id)).toEqual(['un', 'deux']);
    expect(edition.highlights).toHaveLength(HIGHLIGHTS_IN_EMAIL);
    expect(edition.highlights[0]).toMatchObject({ medium: 'Film', hook: three[0].hook });
    expect(edition.cta).toBe('Voir les 3 coups de cœur');
    expect(editionFor(aBilan()).cta).toBe('Voir sur le site');
  });

  it('stands in for a missing mood and a missing Accroche', () => {
    const edition = editionFor(aBilan({ mood: undefined, avis: [anArticle({ hook: undefined })] }));
    expect(edition.mood).toBe('');
    expect(edition.highlights[0].hook).toBe(anArticle().excerpt);
  });
});

describe('AN-1 the departure', () => {
  it('reads a stored instant on the Paris clock, summer and winter', () => {
    expect(slotOf('2026-07-03 07:00:00')).toEqual({ date: '2026-07-03', time: '09:00' });
    expect(slotOf('2026-01-15 08:00:00')).toEqual({ date: '2026-01-15', time: '09:00' });
    // Already the next day there.
    expect(instantDay('2026-07-18 22:30:00', NOW)).toBe('19 juillet');
  });

  it('speaks days and hours', () => {
    expect(hourLabel('09:00')).toBe('9\u00a0h');
    expect(hourLabel('18:30')).toBe('18\u00a0h\u00a030');
    expect(slotLabel({ date: '2026-08-05', time: '09:00' })).toBe('mercredi 5 août à 9\u00a0h');
    expect(departureDay('2026-07-31', NOW)).toBe('Aujourd’hui');
    expect(departureDay('2026-08-01', NOW)).toBe('Demain');
    expect(departureDay('2026-08-05', NOW)).toBe('Mercredi 5 août');
    expect(departureDay('2026-09-01', NOW)).toBe('Mardi 1er septembre');
    expect(instantDay('2026-08-01 08:00:00', NOW)).toBe('1er août');
  });

  it('opens on tomorrow morning, across a month', () => {
    expect(proposedSlot(NOW)).toEqual({ date: '2026-08-01', time: '09:00' });
  });

  it('never offers an hour already gone', () => {
    expect(hoursOn('2026-07-31', NOW)[0]).toBe('15:00');
    expect(hoursOn('2026-08-01', NOW)[0]).toBe('07:00');
    expect(departureDays(NOW)[0]).toBe('2026-07-31');
    // 22:30 in Paris: nothing left today.
    expect(departureDays(new Date('2026-07-31T20:30:00Z'))[0]).toBe('2026-08-01');
  });
});
