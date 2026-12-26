import type { Medium } from '../shared/content';

/**
 * The four media, each with its URL segment (/films·/series·/livres·/docs), its
 * plural display label and its singular one. Single source of truth for
 * medium ↔ route ↔ wording.
 */
export const MEDIA: Array<{
  medium: Medium;
  segment: string;
  label: string;
  /** The heading of the medium's page: the label in full. */
  heading: string;
  /** Singular display label ("Film") — feeds read plural, an avis reads singular. */
  one: string;
}> = [
  { medium: 'film', segment: 'films', label: 'Films', heading: 'Films', one: 'Film' },
  { medium: 'serie', segment: 'series', label: 'Séries', heading: 'Séries', one: 'Série' },
  { medium: 'livre', segment: 'livres', label: 'Livres', heading: 'Livres', one: 'Livre' },
  { medium: 'doc', segment: 'docs', label: 'Docs', heading: 'Documentaires', one: 'Documentaire' },
];

/** Resolve a Medium to its URL segment (e.g. 'film' → 'films'). */
export const MEDIUM_TO_SEGMENT = Object.fromEntries(
  MEDIA.map((m) => [m.medium, m.segment]),
) as Record<Medium, string>;

/** Singular display label ('film' → 'Film') — hero eyebrows and card labels. */
export const MEDIUM_LABEL = Object.fromEntries(
  MEDIA.map((m) => [m.medium, m.one]),
) as Record<Medium, string>;

/** Medium → the heading of its page ('doc' → 'Documentaires'). */
export const MEDIUM_HEADING = Object.fromEntries(
  MEDIA.map((m) => [m.medium, m.heading]),
) as Record<Medium, string>;
