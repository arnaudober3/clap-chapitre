import type { ReactNode } from 'react';
import { parseRichText, type Block, type Inline } from '../../richtext';
import styles from './Article.module.css';

function inline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === 'text') return node.text;
    if (node.type === 'break') return <br key={index} />;
    if (node.type === 'strong') return <strong key={index}>{inline(node.children)}</strong>;
    if (node.type === 'em') return <em key={index}>{inline(node.children)}</em>;
    return (
      <a key={index} href={node.href} rel="noopener noreferrer">
        {inline(node.children)}
      </a>
    );
  });
}

export function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'rule':
      return <hr />;
    case 'heading':
      return <h2>{inline(block.children)}</h2>;
    case 'quote':
      return <blockquote>{inline(block.children)}</blockquote>;
    case 'list':
      return (
        <ul>
          {block.items.map((item, position) => (
            <li key={position}>{inline(item)}</li>
          ))}
        </ul>
      );
    default:
      return <p data-testid="article-paragraph">{inline(block.children)}</p>;
  }
}

/** The text of an opinion or a résumé, from its stored Markdown. */
export default function RichText({ source }: { source: string }) {
  return (
    <div className={styles.prose} data-testid="article-rich-text">
      {parseRichText(source).map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}
