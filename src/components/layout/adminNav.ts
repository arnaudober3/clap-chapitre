/** The back-office's destinations, in the order of its bar. */
export const adminNav: ReadonlyArray<{ label: string; to: string }> = [
  { label: 'Accueil', to: '/admin' },
  { label: 'Articles', to: '/admin/articles' },
  { label: 'Coups de cœur', to: '/admin/coups-de-coeur' },
  { label: 'Commentaires', to: '/admin/commentaires' },
  { label: 'Courrier du mois', to: '/admin/courrier-du-mois' },
  { label: 'À propos', to: '/admin/a-propos' },
];
