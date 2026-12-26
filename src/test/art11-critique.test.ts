/**
 * The critique's dialect. Every text written since the site opened is stored in
 * it: opening one and saving it must not change a character.
 */
import { describe, expect, it } from 'vitest';
import { domToCritique, parseCritique } from '../critique';
import { richTextNodes } from '../richtext';

function roundTrip(source: string): string {
  const box = document.createElement('div');
  box.append(...richTextNodes(parseCritique(source)));
  return domToCritique(box);
}

function fromHtml(html: string): string {
  const box = document.createElement('div');
  box.innerHTML = html;
  return domToCritique(box);
}

describe('ART-11 the critique', () => {
  it.each([
    ['paragraphs', 'Un.\n\nDeux.'],
    ['marks', 'Un *mot*, un **autre**, ***les deux*** et **gras *puis* gras**.'],
    ['quote and rule', '> Rien n’explose.\n\n---\n\nFin.'],
    ['heading', '## La maison\n\nTexte.'],
    ['hard break', 'Une ligne  \nune autre'],
    ['what looks like a mark of the other sections', 'mot_cle, [sic] et 3 - 2'],
    ['escaped stars', '5 \\* 3'],
  ])('survives opening and saving: %s', (_name, source) => {
    expect(roundTrip(source)).toBe(source);
  });

  it('reads a lone line break as the space it shows as', () => {
    expect(roundTrip('Une ligne\nqui continue')).toBe('Une ligne qui continue');
  });

  it('is stable: saving twice changes nothing more', () => {
    for (const source of ['Un * seul', '**pas fermé', '# pas un titre', '- pas une liste', '\\']) {
      const once = roundTrip(source);
      expect(roundTrip(once)).toBe(once);
    }
  });

  it('writes what the editor produces', () => {
    expect(fromHtml('<p>Une <i>belle</i> <b>série</b>.</p><h2>Titre</h2>')).toBe(
      'Une *belle* **série**.\n\n## Titre',
    );
    // Typed, not meant: a star stays a star.
    expect(fromHtml('<p>*pas italique*</p>')).toBe('\\*pas italique\\*');
  });
});
