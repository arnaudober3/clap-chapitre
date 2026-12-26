import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ArticleBody from '../pages/Article/ArticleBody';
import ReadNext from '../pages/Article/ReadNext';
import { anArticle } from './fixtures';
import type { PublishedArticle } from '../../shared/content';

const root = resolve(__dirname, '../..');
const bodySource = readFileSync(
  resolve(root, 'src/pages/Article/ArticleBody.tsx'),
  'utf8',
);
const relatedSource = readFileSync(
  resolve(root, 'src/pages/Article/ReadNext.tsx'),
  'utf8',
);
const css = readFileSync(
  resolve(root, 'src/pages/Article/Article.module.css'),
  'utf8',
);

// A body long enough to exercise several paragraphs and the quote.
const avis = anArticle({
  body: [
    'Il y a des films qui ressemblent à une maison qu’on quitte en septembre.',
    'On y entre par une porte ouverte.',
    'Le dîner dure vingt minutes et contient tout le film.',
    'La lumière baisse sans qu’on l’ait vue baisser.',
    'On en ressort avec du sable dans les poches.',
  ].join('\n\n'),
});
const paragraphs = avis.body!.split('\n\n');

describe('ART-3 ArticleBody', () => {
  it('renders every paragraph and the pull quote', () => {
    render(<ArticleBody article={avis} />);

    const rendered = screen.getAllByTestId('article-paragraph');
    expect(rendered).toHaveLength(paragraphs.length);
    expect(paragraphs.length).toBeGreaterThanOrEqual(5);

    expect(rendered[0].textContent).toBe(paragraphs[0]);

    const quote = screen.getByTestId('article-pull-quote');
    expect(quote.tagName).toBe('BLOCKQUOTE');
    expect(quote).toHaveTextContent(avis.pullQuote!);
  });

  it('falls back to the excerpt when there is no body, and skips empty paragraphs', () => {
    const noBody: PublishedArticle = { ...avis, body: undefined, pullQuote: undefined };
    expect(() => render(<ArticleBody article={noBody} />)).not.toThrow();

    const rendered = screen.getAllByTestId('article-paragraph');
    expect(rendered).toHaveLength(1);
    expect(rendered[0].textContent).toBe(avis.excerpt);
    expect(screen.queryByTestId('article-pull-quote')).toBeNull();
  });

  it('falls back to the excerpt for an empty or whitespace-only body too', () => {
    for (const body of ['', '   \n\n  ']) {
      const { unmount } = render(<ArticleBody article={{ ...avis, body }} />);
      const rendered = screen.getAllByTestId('article-paragraph');
      expect(rendered).toHaveLength(1);
      expect(rendered[0].textContent).toBe(avis.excerpt);
      unmount();
    }
  });

  it('renders no blockquote when the avis carries no pull quote', () => {
    render(<ArticleBody article={{ ...avis, pullQuote: undefined }} />);
    expect(screen.queryByTestId('article-pull-quote')).toBeNull();
  });
});

describe('ART-3 ReadNext', () => {
  // The links arrive resolved from /api/articles/:id — unknown ids and the cap
  // at two are the endpoint's job now, and db3 covers them.
  const related = [
    {
      ...anArticle({ id: 'l-annee-de-la-pluie', title: 'L’année de la pluie', medium: 'livre' }),
      note: 'Même façon de fouiller l’amitié qui vieillit.',
    },
    {
      ...anArticle({ id: 'les-nuits-blanches', title: 'Les nuits blanches', medium: 'serie' }),
      note: 'Pour prolonger le grain doux-amer.',
    },
  ];

  it('renders the two related cards with their links, notes, media and gradient thumbs', () => {
    const { container } = render(
      <MemoryRouter>
        <ReadNext items={related} />
      </MemoryRouter>,
    );

    expect(screen.getByText('À lire ensuite')).toBeInTheDocument();
    const cards = screen.getAllByTestId('related-card');
    expect(cards).toHaveLength(2);

    expect(cards[0]).toHaveAttribute('href', '/article/l-annee-de-la-pluie');
    expect(cards[1]).toHaveAttribute('href', '/article/les-nuits-blanches');
    expect(cards[0]).toHaveTextContent(related[0].note);
    expect(cards[1]).toHaveTextContent(related[1].note);
    expect(cards[0]).toHaveTextContent('Livre');
    expect(cards[1]).toHaveTextContent('Série');

    expect(container.querySelector('img')).toBeNull();
    expect(container.innerHTML).not.toContain('url(');
  });

  it('renders nothing — eyebrow included — when there are no neighbours', () => {
    const { container: empty } = render(
      <MemoryRouter>
        <ReadNext items={[]} />
      </MemoryRouter>,
    );
    expect(empty).toBeEmptyDOMElement();
    expect(screen.queryByText('À lire ensuite')).toBeNull();
  });
});

describe('ART-3 "Pour ceux qui…"', () => {
  it('closes the text with the line, and leaves no trace when it is missing', () => {
    const { rerender } = render(<ArticleBody article={avis} />);
    expect(screen.getByTestId('article-body').lastElementChild).toHaveTextContent(
      avis.forThoseWho!,
    );
    rerender(<ArticleBody article={{ ...avis, forThoseWho: undefined }} />);
    expect(screen.queryByTestId('article-for-those-who')).toBeNull();
  });
});

describe('ART-3 tokens', () => {
  it('uses no raw Salon hex colour literal', () => {
    expect(bodySource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(relatedSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
