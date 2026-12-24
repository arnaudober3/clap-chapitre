-- Un e-mail par section : la critique, l'opinion et le résumé d'un article
-- s'annoncent séparément, chacun une seule fois. La clé passe donc de l'article
-- au couple (article, section) — SQLite ne change pas une clé primaire en place,
-- d'où la table refaite.
--
-- Une annonce déjà partie revient à la section qui présentait l'article : la
-- critique, sauf si elle est retenue.
--
-- À lancer AVANT de déployer le code qui la lit. Le défaut 'critique' est ce qui
-- laisse l'ancien code, qui ignore la colonne, continuer d'écrire entre-temps.

PRAGMA foreign_keys = ON;

CREATE TABLE article_announcements_par_section (
  article_id       TEXT NOT NULL,
  kind             TEXT NOT NULL DEFAULT 'critique'
                   CHECK (kind IN ('critique', 'opinion', 'resume')),
  subject          TEXT NOT NULL,
  title            TEXT NOT NULL,
  sent_at          TEXT NOT NULL,
  recipient_count  INTEGER NOT NULL DEFAULT 0,
  failure_count    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, kind)
);

INSERT INTO article_announcements_par_section
  (article_id, kind, subject, title, sent_at, recipient_count, failure_count)
SELECT
  n.article_id,
  coalesce(
    (SELECT s.kind FROM article_sections s
       JOIN articles a ON a.id = s.article_id
      WHERE s.article_id = n.article_id AND a.critique_held = 1 AND s.status = 'published'
      ORDER BY s.kind LIMIT 1),
    'critique'),
  n.subject, n.title, n.sent_at, n.recipient_count, n.failure_count
FROM article_announcements n;

DROP TABLE article_announcements;
ALTER TABLE article_announcements_par_section RENAME TO article_announcements;
CREATE INDEX idx_article_announcements_sent_at ON article_announcements (sent_at);
