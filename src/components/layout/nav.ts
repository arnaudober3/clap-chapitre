/** Navigation model of the public site: one bar, from the media to the pages. */

export interface NavItem {
  label: string;
  to: string;
}

/** The four media, each with a page of its own. */
export const primaryNav: NavItem[] = [
  { label: 'Films', to: '/films' },
  { label: 'Séries', to: '/series' },
  { label: 'Livres', to: '/livres' },
  { label: 'Docs', to: '/docs' },
];

/** The standalone pages, at the far end of the bar. */
export const secondaryNav: NavItem[] = [
  { label: 'Coups de cœur', to: '/coups-de-coeur' },
  { label: 'À propos', to: '/a-propos' },
];
