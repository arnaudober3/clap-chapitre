/**
 * One hook per view — the replacement for the selectors that used to live in
 * `src/mock/`.
 *
 * Each hook owns the URL it reads and the mapping that follows, so a page states
 * what it wants ("the film feed", "this avis and everything around it") instead
 * of assembling a query string. Filtering and sorting happen in SQL, at the
 * endpoint; nothing here re-filters what the server already narrowed.
 *
 * The mapping runs in a `useMemo` keyed on the payload: it rebuilds date strings
 * for a whole list, and a render that touches nothing should not redo it.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiGet } from './client';
import { useApi, type Query } from './useApi';
import { toComment, toPublishedArticle, toPublishedBilan, toSection } from './map';
import type {
  Comment,
  Medium,
  PublishedArticle,
  PublishedBilan,
  Section,
  WireComment,
  WirePublishedArticle,
  WirePublishedBilan,
  WireSection,
} from '../../shared/content';
import type { AProposContent } from '../content/apropos';
import type { MeSuivreContent } from '../content/mesuivre';

export type { AProposContent } from '../content/apropos';
export type { MeSuivreContent } from '../content/mesuivre';

/** A view whose payload has been mapped, keeping the query's own state. */
type Mapped<T> = Omit<Query<unknown>, 'data'> & { data?: T };

function useMapped<W, T>(query: Query<W>, map: (wire: W) => T): Mapped<T> {
  const data = useMemo(() => (query.data ? map(query.data) : undefined), [query.data]);
  return { ...query, data };
}

/* -------------------------------------------------------------------------- */
/* Avis                                                                        */
/* -------------------------------------------------------------------------- */

/** The newest avis, of a medium or of all four: the home hero and the cards under it. */
export function useFeed(medium: Medium | undefined, limit?: number): Mapped<PublishedArticle[]> {
  const params = new URLSearchParams();
  if (medium) params.set('medium', medium);
  if (limit) params.set('limit', String(limit));
  const query = useApi<{ items: WirePublishedArticle[] }>(`/api/feed?${params}`);
  return useMapped(query, (payload) => payload.items.map(toPublishedArticle));
}

interface WireArticleList {
  items: WirePublishedArticle[];
  total: number;
}

export interface ArticlePages extends Mapped<PublishedArticle[]> {
  /** There are more than what is on screen. */
  hasMore: boolean;
  /** The state of "Afficher plus", apart from the page's own. */
  moreStatus: 'idle' | 'loading' | 'error';
  more(): void;
}

/**
 * Every avis of a medium, `perPage` at a time, each page added under the last.
 *
 * The caller mounts one per medium (a `key`, or a route of its own): the pages
 * piled up belong to the medium they were asked for.
 */
export function useArticlePages(medium: Medium, perPage: number): ArticlePages {
  const path = (page: number) =>
    `/api/articles?${new URLSearchParams({ medium, page: String(page), perPage: String(perPage) })}`;

  const first = useMapped(useApi<WireArticleList>(path(1)), (payload) => ({
    items: payload.items.map(toPublishedArticle),
    total: payload.total,
  }));
  const [added, setAdded] = useState<PublishedArticle[]>([]);
  const [page, setPage] = useState(1);
  const [moreStatus, setMoreStatus] = useState<ArticlePages['moreStatus']>('idle');

  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);

  function more() {
    if (moreStatus === 'loading') return;
    const controller = new AbortController();
    request.current = controller;
    setMoreStatus('loading');
    apiGet<WireArticleList>(path(page + 1), { signal: controller.signal })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setAdded((current) => [...current, ...payload.items.map(toPublishedArticle)]);
        setPage(page + 1);
        setMoreStatus('idle');
      })
      .catch(() => {
        if (!controller.signal.aborted) setMoreStatus('error');
      });
  }

  const data = useMemo(() => {
    if (!first.data) return undefined;
    // An avis published meanwhile pushes the last one of a page onto the next.
    const byId = new Map([...first.data.items, ...added].map((item) => [item.id, item]));
    return [...byId.values()];
  }, [first.data, added]);

  return {
    ...first,
    data,
    hasMore: page * perPage < (first.data?.total ?? 0),
    moreStatus,
    more,
  };
}

/** An avis with the note explaining why it is worth reading next. */
export type RelatedArticle = PublishedArticle & { note: string };

/**
 * The bilan an avis belongs to, reduced to what its link shows.
 *
 * Not a `PublishedBilan`: the link needs a month and a link, and sending the
 * whole month — its avis included — to render two words would make the avis
 * request carry the bilan request inside it.
 */
export interface BilanCrumb {
  id: string;
  monthLabel: string;
  year: number;
  title: string;
}

export interface ArticleView {
  /** Its critique fields are absent when the critique is not published. */
  article: PublishedArticle;
  hasCritique: boolean;
  /** The published opinion and résumé, in tab order. */
  sections: Section[];
  related: RelatedArticle[];
  prev?: PublishedArticle;
  next?: PublishedArticle;
  bilan?: BilanCrumb;
  comments: Comment[];
}

interface WireArticleView {
  article: WirePublishedArticle;
  hasCritique: boolean;
  sections: WireSection[];
  related: Array<WirePublishedArticle & { note: string }>;
  prev: WirePublishedArticle | null;
  next: WirePublishedArticle | null;
  bilan: BilanCrumb | null;
  comments: WireComment[];
}

/**
 * Everything the avis page renders, in one request.
 *
 * `id` may be absent — a malformed route — in which case the hook stays idle
 * rather than asking the server about the empty string.
 */
export function useArticleView(id: string | undefined): Mapped<ArticleView> {
  // `admin: true` sends the editor's own bearer token when they're signed in,
  // so the server can tell their own visits apart from a reader's and leave
  // them out of the view count. Anonymous visitors send nothing extra.
  const query = useApi<WireArticleView>(
    id ? `/api/articles/${encodeURIComponent(id)}` : null,
    { admin: true },
  );
  return useMapped(query, (payload) => ({
    article: toPublishedArticle(payload.article),
    hasCritique: payload.hasCritique,
    sections: payload.sections.map((entry) => toSection(entry, payload.article.title)),
    related: payload.related.map((item) => ({ ...toPublishedArticle(item), note: item.note })),
    prev: payload.prev ? toPublishedArticle(payload.prev) : undefined,
    next: payload.next ? toPublishedArticle(payload.next) : undefined,
    bilan: payload.bilan ?? undefined,
    comments: payload.comments.map(toComment),
  }));
}

/* -------------------------------------------------------------------------- */
/* Bilans                                                                      */
/* -------------------------------------------------------------------------- */

/** A month as the listings show it, without opening it. */
export type BilanSummary = PublishedBilan & { avisCount: number; covers: string[] };

/** Every published month, newest first. */
export function useBilanList(): Mapped<BilanSummary[]> {
  const query = useApi<{
    items: Array<WirePublishedBilan & { avisCount: number; covers: string[] }>;
  }>('/api/bilans');
  return useMapped(query, (payload) =>
    payload.items.map((item) => ({
      ...toPublishedBilan(item),
      avisCount: item.avisCount,
      covers: item.covers,
    })),
  );
}

export interface BilanView {
  bilan: PublishedBilan;
  comments: Comment[];
}

/**
 * One month and its thread.
 *
 * `id` is a month ('2026-07') or the literal `latest`, which spares the page a
 * round-trip through the list just to learn the newest id. Passing `null` keeps
 * the hook idle — that is how the page arms its fallback request without firing
 * it on every visit.
 */
export function useBilanView(id: string | null): Mapped<BilanView> {
  // Same reasoning as `useArticleView`: the editor's own reads of a bilan
  // they just published should not count as an audience view.
  const query = useApi<{ bilan: WirePublishedBilan; comments: WireComment[] }>(
    id ? `/api/bilans/${encodeURIComponent(id)}` : null,
    { admin: true },
  );
  return useMapped(query, (payload) => ({
    bilan: toPublishedBilan(payload.bilan),
    comments: payload.comments.map(toComment),
  }));
}

/* -------------------------------------------------------------------------- */
/* Pages éditoriales                                                           */
/* -------------------------------------------------------------------------- */

/** Read by the public page and by its admin editor alike — nothing here is privileged. */
export function useAPropos(): Query<AProposContent> {
  return useApi<AProposContent>('/api/pages/apropos');
}

/** Its editor's, and the public footer's, which lists the networks. */
export function useMeSuivre(): Query<MeSuivreContent> {
  return useApi<MeSuivreContent>('/api/pages/me-suivre');
}
