/**
 * The rich text of an opinion or a résumé: what is stored, what is rendered, and
 * the editor's round trip between the two.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import RichText from '../pages/Article/RichText';
import {
  domToRichText,
  parseRichText,
  readingTime,
  richTextNodes,
  safeHref,
  teaser,
} from '../richtext';

/** Through the DOM and back, as opening an avis and saving it does. */
function roundTrip(source: string): string {
  const box = document.createElement('div');
  box.append(...richTextNodes(parseRichText(source)));
  return domToRichText(box);
}

function fromHtml(html: string): string {
  const box = document.createElement('div');
  box.innerHTML = html;
  return domToRichText(box);
}

describe('ART-9 stored text', () => {
  it('survives opening and saving unchanged, whatever it contains', () => {
    const source = [
      '## La maison',
      'Un **été** au bord de _l’eau_,\ndeux lignes et **_les deux_**.',
      '- un\n- [deux](https://exemple.fr/a%5Fb)',
      '> Rien n’explose.\n> Tout se déplace.',
      '---',
      'Fin.',
    ].join('\n\n');
    expect(roundTrip(source)).toBe(source);
  });

  it('keeps characters that look like formatting as characters', () => {
    const text = '- pas une liste, 5 * 3, mot_cle [sic] et \\';
    const box = document.createElement('div');
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    box.append(paragraph);

    const stored = domToRichText(box);
    expect(parseRichText(stored)).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text }] },
    ]);
    expect(roundTrip(stored)).toBe(stored);
  });

  it('reads what browsers actually produce', () => {
    expect(fromHtml('Un<div>Deux</div><div><br></div>')).toBe('Un\n\nDeux');
    expect(fromHtml('<p><ul><li>a</li><li>b</li></ul></p>')).toBe('- a\n- b');
    expect(fromHtml('<blockquote><p>a</p><p>b</p></blockquote>')).toBe('> a\n> b');
    expect(fromHtml('<p><b>a</b><i> </i></p><h2><br></h2>')).toBe('**a**');
    expect(fromHtml('<p><br></p>')).toBe('');
    // Typed around a mark: the browser's space. Before a « ? »: the writer's.
    expect(fromHtml('<p><b>a</b>&nbsp;puis quoi&nbsp;?</p>')).toBe('**a** puis quoi\u00a0?');
  });
});

describe('ART-9 rendering', () => {
  it('renders each block with its own element', () => {
    render(<RichText source={'## Titre\n\nUn **mot**.\n\n- a\n- b\n\n> citation\n\n---'} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Titre' })).toBeInTheDocument();
    expect(screen.getByText('mot').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('citation').tagName).toBe('BLOCKQUOTE');
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('never turns stored text into markup or an unsafe link', () => {
    render(
      <RichText source={'<img src=x onerror=alert(1)>\n\n[clic](javascript:alert)\n\n[ici](//evil.fr)'} />,
    );
    expect(document.querySelector('img')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('clic')).toBeInTheDocument();
    expect(safeHref('/article/x')).toBe('/article/x');
    expect(safeHref('/\\evil.fr')).toBeUndefined();
  });
});

describe('ART-9 derived figures', () => {
  it('counts words, not markup, and never says zero minutes', () => {
    expect(readingTime('court')).toBe('1 min de lecture');
    expect(readingTime(Array(600).fill('**mot**').join(' '))).toBe('3 min de lecture');
  });

  it('cuts a teaser on a word', () => {
    expect(teaser('## Un\n\ndeux trois', 9)).toBe('Un deux…');
    expect(teaser('Bref.')).toBe('Bref.');
  });
});
