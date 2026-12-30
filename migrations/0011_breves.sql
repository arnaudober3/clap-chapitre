-- Les brèves : des mini-articles écrits pour « Le courrier du mois », et pour lui
-- seul. Aucune route publique ne lit cette table — ni le mois, ni le fil, ni le
-- plan du site : elles n'existent que dans l'admin et dans l'e-mail.
--
-- `position` porte l'ordre choisi. La liste d'un mois est réécrite d'un bloc
-- (`reorder` dans functions/_lib/write.ts), jamais renumérotée.
--
-- À lancer AVANT de déployer le code qui la lit.

PRAGMA foreign_keys = ON;

CREATE TABLE bilan_breves (
  id        TEXT PRIMARY KEY,
  bilan_id  TEXT NOT NULL REFERENCES bilans (id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  medium    TEXT NOT NULL CHECK (medium IN ('film', 'serie', 'livre', 'doc')),
  title     TEXT NOT NULL,
  body      TEXT NOT NULL,
  -- Une clé R2, ou '' : la brève se passe d'image.
  cover     TEXT NOT NULL DEFAULT '',
  UNIQUE (bilan_id, position)
);
