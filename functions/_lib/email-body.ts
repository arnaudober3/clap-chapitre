/**
 * A section's text as inline-styled e-mail HTML. The parsing is the page's own —
 * two parsers would end up disagreeing on what a reader sees — and everything the
 * editor typed is escaped here.
 */
import { critiqueBlocks, tokenize } from '../../src/critique';
import { parseRichText, type Inline } from '../../src/richtext';
import type { SectionKind } from '../../shared/content';
import { escapeHtml } from './html';

const TEXT = "font:400 16px/1.65 Georgia,serif;color:#3f2e20;";
const PARAGRAPH = `<p style="${TEXT}margin:16px 0 0;">`;
const QUOTE = `<blockquote style="font:italic 400 17px/1.55 Georgia,serif;color:#5a4130;margin:20px 0 0;padding:0 0 0 16px;border-left:3px solid #d8a24a;">`;
const RULE = '<hr style="border:0;border-top:1px solid #e6dcc8;margin:24px 0 0;" />';

function critiqueInline(text: string): string {
  return tokenize(text)
    .map((segment) => {
      let html = escapeHtml(segment.text);
      if ('italic' in segment) html = `<em>${html}</em>`;
      if ('bold' in segment) html = `<strong>${html}</strong>`;
      return html;
    })
    .join('');
}

function richInline(nodes: Inline[], siteOrigin: string): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return escapeHtml(node.text);
      if (node.type === 'break') return '<br />';
      const inner = richInline(node.children, siteOrigin);
      if (node.type === 'link') {
        // A path on the site means nothing in an inbox.
        const href = node.href.startsWith('/') ? `${siteOrigin}${node.href}` : node.href;
        return `<a href="${escapeHtml(href)}" style="color:#b0502f;">${inner}</a>`;
      }
      return `<${node.type}>${inner}</${node.type}>`;
    })
    .join('');
}

export function emailBody(kind: SectionKind, source: string, siteOrigin: string): string {
  if (kind === 'critique') {
    return critiqueBlocks(source)
      .map((block) => {
        if (block.type === 'hr') return RULE;
        const inner = critiqueInline(block.content);
        return block.type === 'quote' ? `${QUOTE}${inner}</blockquote>` : `${PARAGRAPH}${inner}</p>`;
      })
      .join('\n');
  }
  return parseRichText(source)
    .map((block) => {
      if (block.type === 'rule') return RULE;
      if (block.type === 'list') {
        const items = block.items.map(
          (item) => `<li style="margin:6px 0 0;">${richInline(item, siteOrigin)}</li>`,
        );
        return `<ul style="${TEXT}margin:16px 0 0;padding:0 0 0 22px;">${items.join('')}</ul>`;
      }
      const inner = richInline(block.children, siteOrigin);
      if (block.type === 'heading') {
        return `<h2 style="font:600 20px/1.35 Georgia,serif;color:#3f2e20;margin:28px 0 0;">${inner}</h2>`;
      }
      return block.type === 'quote' ? `${QUOTE}${inner}</blockquote>` : `${PARAGRAPH}${inner}</p>`;
    })
    .join('\n');
}
