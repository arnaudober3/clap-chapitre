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
