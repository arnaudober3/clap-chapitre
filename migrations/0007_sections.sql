-- Un article, trois onglets : la critique, l'opinion et le résumé d'une même
-- œuvre, chacun écrit et publié séparément.
--
-- La critique reste dans `articles` — ses colonnes (accroche, « Pour ceux
-- qui… », corps, citation) lui sont propres, et le bilan les édite. L'opinion et
-- le résumé, qui n'ont qu'une phrase de présentation et un texte, ont leur
-- table. Une section absente est une section vide.
--
-- `articles.status` et `published_at` décrivent désormais l'article ENTIER : en
-- ligne dès qu'une section l'est, daté par celle qui l'introduit — la première
-- publiée dans l'ordre critique, opinion, résumé.

PRAGMA foreign_keys = ON;

CREATE TABLE article_sections (
  article_id   TEXT NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('opinion', 'resume')),
  -- La phrase de présentation, celle que montrent les listes.
  excerpt      TEXT NOT NULL DEFAULT '',
  -- Markdown restreint, voir src/richtext.ts.
  body         TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL CHECK (status IN ('draft', 'published')),
  published_at TEXT,
  PRIMARY KEY (article_id, kind),
  CHECK ((status = 'published') = (published_at IS NOT NULL))
);

-- 1 = l'article est en ligne par une autre section, mais sa critique ne l'est
-- pas. Le défaut est juste pour toutes les lignes existantes : jusqu'ici,
-- publier un article, c'était publier sa critique.
ALTER TABLE articles ADD COLUMN critique_held INTEGER NOT NULL DEFAULT 0
  CHECK (critique_held IN (0, 1));

-- Ce que le public a le droit de lire, et rien d'autre. Toute requête publique
-- passe par ici plutôt que par `articles` : une critique retenue y a ses textes
-- masqués, et l'extrait est celui de la section qui introduit l'article.
-- (`ORDER BY kind` : 'opinion' avant 'resume', c'est aussi l'ordre éditorial.)
CREATE VIEW published_articles AS
SELECT
  a.id, a.title, a.medium, a.cover, a.author, a.status, a.published_at,
  a.updated_at, a.likes, a.views, a.genre_meta, a.critique_held,
  CASE WHEN a.critique_held = 0 THEN a.excerpt ELSE coalesce(
    (SELECT s.excerpt FROM article_sections s
      WHERE s.article_id = a.id AND s.status = 'published'
      ORDER BY s.kind LIMIT 1), '') END AS excerpt,
  CASE WHEN a.critique_held = 0 THEN a.hook END AS hook,
  CASE WHEN a.critique_held = 0 THEN a.for_those_who END AS for_those_who,
  CASE WHEN a.critique_held = 0 THEN a.body END AS body,
  CASE WHEN a.critique_held = 0 THEN a.reading_time END AS reading_time,
  CASE WHEN a.critique_held = 0 THEN a.pull_quote END AS pull_quote,
  CASE WHEN a.critique_held = 0 THEN a.related_to_title END AS related_to_title,
  CASE WHEN a.critique_held = 0 THEN a.related_to_note END AS related_to_note
FROM articles a
WHERE a.status = 'published';
