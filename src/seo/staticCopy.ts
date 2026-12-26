/**
 * Hand-written SEO copy for pages/states that don't have their own excerpt to
 * draw from — the home page, the medium pages, 404, admin.
 */
import type { Medium } from '../../shared/content';

export const HOME_DESCRIPTION =
  'Clap et chapitre : les avis de Marie-Zoé sur films, séries, livres et documentaires.';

/** The title is the medium's heading, in `src/media.ts`. */
export const MEDIUM_SEO: Record<Medium, { description: string }> = {
  film: {
    description:
      'Les critiques de films de Marie-Zoé : sorties et redécouvertes qui valent le détour.',
  },
  serie: {
    description: 'Les avis sur les séries suivies par Marie-Zoé, saison après saison.',
  },
  livre: {
    description: "Les lectures de Marie-Zoé : romans, essais et récits qui méritent d'être ouverts.",
  },
  doc: {
    description: 'Les documentaires regardés et racontés par Marie-Zoé.',
  },
};

export const COUPS_DE_COEUR_DESCRIPTION =
  'Chaque mois, les coups de cœur de Marie-Zoé sur Clap et chapitre.';

export const NOT_FOUND_SEO = {
  title: 'Page introuvable',
  description: "Cette page n'existe pas ou plus sur Clap et chapitre.",
};

export const APROPOS_FALLBACK_DESCRIPTION = 'À propos de Marie-Zoé et de Clap et chapitre.';

export const ADMIN_TITLE = 'Espace admin';
export const ADMIN_LOGIN_TITLE = 'Connexion';
