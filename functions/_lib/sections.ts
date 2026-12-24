/**
 * The three sections of an article — critique, opinion, résumé — and what their
 * separate publications add up to.
 *
 * The critique lives in `articles`, the other two in `article_sections`. Since
 * each is published on its own, `articles.status` / `published_at` are derived:
 * live as soon as one section is, dated by the first published one in editorial
 * order. `critique_held` marks the one case those two cannot express — the
 * article is live, its critique is not — and the `published_articles` view is
 * what reads it. **Public queries go through that view, never `articles`.**
 */
import { publication, type Publication } from './write';
import type { ArticleInput } from './inputs';
import type { Row } from './rows';
import type { AdminSection, SecondaryKind, SectionStates } from '../../shared/content';

/** In editorial order: the first published one introduces the article. */
export const SECONDARY_KINDS = ['opinion', 'resume'] as const satisfies readonly SecondaryKind[];

/** What a write needs to know about the article as it stands. */
export interface ExistingArticle {
  published_at: string | null;
  critique_held: number;
}

export interface ArticlePublication extends Publication {
  critique_held: 0 | 1;
  sections: Array<{ kind: SecondaryKind; excerpt: string; body: string } & Publication>;
}

/**
 * Each section keeps its own first publication date, and the article's pair
 * follows from them. A critique that was held back carries no date of its own
 * yet: the one on the row belongs to another section, and reusing it would
 * backdate the critique.
 */
export function publishSections(
  input: ArticleInput,
  existing?: ExistingArticle,
  dates: ReadonlyMap<string, string | null> = new Map(),
): ArticlePublication {
  const critique = publication(
    input.status,
    existing && !existing.critique_held ? existing.published_at : null,
  );
  const sections = input.sections.map((section) => ({
    kind: section.kind,
    excerpt: section.excerpt,
    body: section.body,
    ...publication(section.status, dates.get(section.kind)),
  }));

  const ordered = SECONDARY_KINDS.map((kind) => sections.find((entry) => entry.kind === kind));
  const intro = [critique, ...ordered].find((entry) => entry?.status === 'published');

  return {
    status: intro ? 'published' : 'draft',
    published_at: intro?.published_at ?? null,
    critique_held: intro && critique.status === 'draft' ? 1 : 0,
    sections,
  };
}

/** `[{kind, published_at}]` → the dates `publishSections` keeps. */
export function sectionDates(rows: Row[]): Map<string, string | null> {
  return new Map(
    rows.map((row) => [
      String(row.kind),
      typeof row.published_at === 'string' ? row.published_at : null,
    ]),
  );
}

/** An `article_sections` row as the editor reads it, drafts included. */
export function rowToAdminSection(row: Row): AdminSection {
  return {
    kind: row.kind as SecondaryKind,
    status: row.status === 'published' ? 'published' : 'draft',
    excerpt: String(row.excerpt ?? ''),
    body: String(row.body ?? ''),
  };
}

/** The critique's own state, which the article's `status` no longer gives. */
export function critiqueStatus(row: Row): 'draft' | 'published' {
  return row.status === 'published' && row.critique_held !== 1 ? 'published' : 'draft';
}

/** The listing's three state columns. */
export const SECTION_STATE_COLUMNS = `
  a.critique_held,
  (a.excerpt = '' AND a.hook IS NULL AND a.body IS NULL AND a.for_those_who IS NULL)
    AS critique_empty,
  (SELECT s.status FROM article_sections s
    WHERE s.article_id = a.id AND s.kind = 'opinion') AS opinion_status,
  (SELECT s.status FROM article_sections s
    WHERE s.article_id = a.id AND s.kind = 'resume') AS resume_status
`;

export function rowToSectionStates(row: Row): SectionStates {
  const secondary = (value: unknown) =>
    value === 'published' || value === 'draft' ? value : 'empty';
  const critique = critiqueStatus(row);
  return {
    critique: critique === 'draft' && row.critique_empty === 1 ? 'empty' : critique,
    opinion: secondary(row.opinion_status),
    resume: secondary(row.resume_status),
  };
}
