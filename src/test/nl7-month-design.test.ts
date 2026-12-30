/** The monthly e-mail's design: the preview and the real send must agree on it. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { monthDesign as sent } from '../../functions/_lib/newsletter-email';
import { monthDesign as previewed } from '../newsletter';

const tokens = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name: string) => new RegExp(`${name}:\\s*(#[0-9a-f]{6});`).exec(tokens)?.[1];

describe('NL-7 the month design', () => {
  it('is the same on both sides, and made of files that exist, from 2026 to 2040', () => {
    for (let year = 2026; year <= 2040; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        const mail = sent(year, month);
        const preview = previewed(year, month);
        expect({
          ...preview,
          background: token(preview.background),
          edge: token(preview.edge),
        }).toEqual(mail);
        for (const file of [mail.paysage, mail.rabat, mail.timbre]) {
          expect(existsSync(`public/courrier/${file}`), file).toBe(true);
        }
      }
    }
  });

  it('gives the Easter stamp to the month Easter falls in', () => {
    const inMarch = [];
    for (let year = 2026; year <= 2040; year += 1) {
      const [march, april] = [sent(year, 3).timbre, sent(year, 4).timbre];
      if (march === 'timbre-04.png') {
        inMarch.push(year);
        expect(april).toBe('timbre-livre.png');
      } else {
        expect([march, april]).toEqual(['timbre-03.png', 'timbre-04.png']);
      }
    }
    expect(inMarch).toEqual([2027, 2032, 2035]);
  });

  it('moves nothing but the stamp', () => {
    expect(sent(2027, 3)).toEqual({ ...sent(2026, 3), timbre: 'timbre-04.png' });
    expect(sent(2027, 4)).toEqual({ ...sent(2026, 4), timbre: 'timbre-livre.png' });
  });
});
