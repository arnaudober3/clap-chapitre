-- Le « bilan culturel » s'appelle désormais « Coups de cœur ».
--
-- Seuls ces deux textes changent en base : ils y sont enregistrés mais n'ont pas
-- de champ dans le back-office. La condition épargne un texte réécrit à la main.
-- Les tables gardent leur nom : `bilans` est du vocabulaire interne.

UPDATE page_apropos
   SET follow_copy = 'Les coups de cœur du mois arrivent dans votre boîte, jamais plus souvent.'
 WHERE follow_copy = 'Le bilan du mois arrive dans votre boîte, jamais plus souvent.';

UPDATE page_mesuivre
   SET newsletter_copy = 'Tous les coups de cœur du mois et une reco rien que pour vous.'
 WHERE newsletter_copy = 'Le bilan complet, les coups de cœur et une reco rien que pour vous.';
