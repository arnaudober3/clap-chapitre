import { teaser } from './richtext';
import type { SectionKind, SectionStates } from '../shared/content';

/**
 * The three sections of an article, in tab order — the single source of their
 * wording, the way `media.ts` is for the media.
 */
export const SECTION_KINDS: readonly SectionKind[] = ['critique', 'opinion', 'resume'];

export const SECTION_LABEL: Record<SectionKind, string> = {
  critique: 'Critique',
  opinion: 'Opinion',
  resume: 'Résumé',
};

/** With its article, for a sentence or a button: "Publier l’opinion". */
export const SECTION_OBJECT: Record<SectionKind, string> = {
  critique: 'la critique',
  opinion: 'l’opinion',
  resume: 'le résumé',
};

/** The state pill, agreeing in gender. An empty section has no pill. */
export function sectionStateLabel(
  kind: SectionKind,
  state: SectionStates[SectionKind],
): string {
  if (state === 'empty') return 'Vide';
  if (state === 'draft') return 'Brouillon';
  return kind === 'resume' ? 'Publié' : 'Publiée';
}

/**
 * The sentence that introduces an article wherever only one fits: cards, shares,
 * search results. The Accroche; `excerpt` stands in for an article without one,
 * and is what an article introduced by its opinion or its résumé carries.
 */
export function accrocheOf(article: { hook?: string; excerpt: string }): string {
  return article.hook ?? article.excerpt;
}

/** What `excerpt` stores when no Accroche was written: the opening of the text. */
export function standIn(body: string, title: string): string {
  // The critique marks its italic with `*`, which `plainText` leaves alone.
  return teaser(body.replace(/\*/g, '')) || title.trim();
}

/** A stored `excerpt`, unless it is only a stand-in: nobody wrote it. */
export function writtenAccroche(excerpt: string, body: string, title: string): string {
  return excerpt === standIn(body, title) || excerpt === title ? '' : excerpt;
}
