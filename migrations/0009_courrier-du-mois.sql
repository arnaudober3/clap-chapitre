-- La newsletter s'appelle partout « Le courrier du mois ». Sur « Me suivre », ce
-- nom est déjà le titre du bloc : son surtitre dit désormais comment on le reçoit.
--
-- Ce surtitre n'a pas de champ dans le back-office. La condition épargne un texte
-- réécrit à la main.

UPDATE page_mesuivre
   SET newsletter_eyebrow = 'Par e-mail'
 WHERE newsletter_eyebrow = 'La newsletter';
