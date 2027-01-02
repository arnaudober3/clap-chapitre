/**
 * The back-office reads, all of them behind the admin token.
 *
 * Same shape as `content.ts` — one hook per view — with one difference that
 * matters: every request here goes out with `admin: true`, and a 401 signs the
 * editor out through `client.ts`. These endpoints return view counts and
 * unpublished drafts, so an anonymous caller must get nothing, not a filtered
 * version.
 */
import { useMemo } from 'react';
import { useApi, type Query } from './useApi';
import { toArticle, toBilan, toPublishedArticle } from './map';
import type { ArticleQuery } from '../content/query';
import type {
  AdminSection,
  Article,
  Bilan,
  BilanMail,
  Breve,
  PublishedArticle,
  SectionStates,
  WireArticle,
  WireBilan,
  WirePublishedArticle,
  SectionKind,
} from '../../shared/content';

const ADMIN = { admin: true } as const;

type Mapped<T> = Omit<Query<unknown>, 'data'> & { data?: T };

function useMapped<W, T>(query: Query<W>, map: (wire: W) => T): Mapped<T> {
  const data = useMemo(() => (query.data ? map(query.data) : undefined), [query.data]);
  return { ...query, data };
}

/**
 * Turn a listing query into a query string, leaving out what means "no filter".
 *
 * Omitting rather than sending `status=all` keeps the URL — and therefore the
 * deduplication key and anything reading a network log — readable.
 */
function articleParams(query: ArticleQuery, count: number): string {
  const params = new URLSearchParams({ sort: query.sort, perPage: String(count) });
  if (query.status !== 'all') params.set('status', query.status);
  if (query.medium !== 'all') params.set('medium', query.medium);
  if (query.search.trim()) params.set('search', query.search.trim());
  return params.toString();
}

/** A row of the listing: the avis, and where each of its sections stands. */
export type AdminArticleItem = Article & { sections: SectionStates };

export interface AdminArticleList {
  items: AdminArticleItem[];
  total: number;
  page: number;
  perPage: number;
  /** The unfiltered totals of the "32 articles · 2 brouillons" line. */
  catalogue: { total: number; drafts: number };
}

export function useAdminArticles(query: ArticleQuery, count: number): Mapped<AdminArticleList> {
  const result = useApi<{
    items: Array<WireArticle & { sections: SectionStates }>;
    total: number;
    page: number;
    perPage: number;
    catalogue: { total: number; drafts: number };
  }>(`/api/admin/articles?${articleParams(query, count)}`, ADMIN);

  return useMapped(result, (payload) => ({
    ...payload,
    items: payload.items.map((item) => ({ ...toArticle(item), sections: item.sections })),
  }));
}

/** An article offered under "À lire ensuite", and why. */
export interface RelatedArticle {
  id: string;
  title: string;
  cover: string;
  note: string;
}

/**
 * One avis as the editor opens it: the avis itself, plus when each section was
 * mailed to the subscribers — a UTC instant, no key for one that never was.
 */
export interface AdminArticle {
  related: RelatedArticle[];
  /** `status` is the whole article's: published as soon as one section is. */
  article: Article;
  critiqueStatus: 'draft' | 'published';
  /** The opinion and the résumé, those that exist. */
  sections: AdminSection[];
  announcedAt: Partial<Record<SectionKind, string>>;
  /** Whether this deployment offers proof copies — local and Preview only. */
  testSends: boolean;
}

/** One avis for the editor — a draft included, which the public route refuses. */
export function useAdminArticle(id: string | undefined): Mapped<AdminArticle> {
  const result = useApi<{
    article: WireArticle;
    related: RelatedArticle[];
    critiqueStatus: 'draft' | 'published';
    sections: AdminSection[];
    announcedAt: Partial<Record<SectionKind, string>>;
    testSends?: boolean;
  }>(
    id ? `/api/admin/articles/${encodeURIComponent(id)}` : null,
    ADMIN,
  );
  return useMapped(result, (payload) => ({
    article: toArticle(payload.article),
    related: payload.related,
    critiqueStatus: payload.critiqueStatus,
    sections: payload.sections,
    announcedAt: payload.announcedAt,
    testSends: payload.testSends === true,
  }));
}

/** A month with no bilan yet; `id` is 'AAAA-MM'. */
export interface BilanMonth {
  id: string;
  year: number;
  month: number;
}

/** One month of the listing: its first covers, and where its e-mail stands. */
export type AdminBilanItem = Bilan & { covers: string[]; mail: BilanMail | null };

export interface AdminBilanList {
  items: AdminBilanItem[];
  /** The month that can be started, if any. */
  next?: BilanMonth;
}

export function useAdminBilans(): Mapped<AdminBilanList> {
  const result = useApi<{
    items: Array<WireBilan & { covers: string[]; mail: BilanMail | null }>;
    next: BilanMonth | null;
  }>('/api/admin/bilans', ADMIN);

  return useMapped(result, (payload) => ({
    items: payload.items.map((item) => ({
      ...toBilan(item),
      covers: item.covers,
      mail: item.mail,
    })),
    next: payload.next ?? undefined,
  }));
}

/** One month in full, for the editor and the e-mail — which alone shows its brèves. */
export function useAdminBilan(
  id: string | undefined,
): Mapped<{ bilan: Bilan; mail: BilanMail | null; breves: Breve[] }> {
  const result = useApi<{ bilan: WireBilan; mail: BilanMail | null; breves: Breve[] }>(
    id ? `/api/admin/bilans/${encodeURIComponent(id)}` : null,
    ADMIN,
  );
  return useMapped(result, (payload) => ({
    bilan: toBilan(payload.bilan),
    mail: payload.mail,
    breves: payload.breves,
  }));
}

/** The month a new bilan would cover: the current one. Absent once it has its bilan. */
export function useNextBilanMonth(): Mapped<BilanMonth | undefined> {
  const result = useApi<{ next: BilanMonth | null }>(
    '/api/admin/bilans/next',
    ADMIN,
  );
  return useMapped(result, (payload) => payload.next ?? undefined);
}

/**
 * The avis the bilan editor can add as coups de cœur: published only, newest
 * first, and a wide page because the picker shows the whole catalogue.
 */
export function usePickerArticles(): Mapped<PublishedArticle[]> {
  const result = useApi<{ items: WirePublishedArticle[] }>(
    '/api/admin/articles?status=published&sort=recent&perPage=1000',
    ADMIN,
  );
  return useMapped(result, (payload) => payload.items.map(toPublishedArticle));
}

export type Period = '7j' | '30j' | '12m';

export interface DashboardData {
  period: Period;
  todo: {
    /** The months whose booked e-mail never left. */
    missed: string[];
    comments: { count: number; oldest: string | null };
    /** The latest month, online and not mailed yet. */
    mail: { bilanId: string; subscribers: number } | null;
    months: Array<{ id: string; updatedAt: string }>;
    sections: Array<{ id: string; title: string; section: SectionKind; updatedAt: string }>;
  };
  kpis: Array<{ key: 'views' | 'likes' | 'comments' | 'shares'; value: number; deltaPct: number }>;
  leaderboard: Array<{ id: string; kind: 'article' | 'bilan'; title: string; views: number }>;
  /** `AAAA-MM-JJ` per day, or `AAAA-MM` per month over a year. */
  series: Array<{ date: string; views: number }>;
}

/** The whole tableau de bord: six cards, one request. */
export function useAdminDashboard(period: Period): Query<DashboardData> {
  return useApi<DashboardData>(`/api/admin/dashboard?period=${period}`, ADMIN);
}

/** One entry of the moderation queue. ISO dates, as everywhere on the wire. */
export interface ModerationComment {
  id: string;
  targetType: 'article' | 'bilan';
  targetId: string;
  /** The avis' or month's title — the queue mixes every thread. */
  targetTitle: string;
  canReply: boolean;
  /** Marie-Zoé's answer, once there is one. */
  reply?: string;
  author: string;
  body: string;
  date?: string;
  createdAt?: string;
  likes: number;
  status: 'pending' | 'approved';
}

export interface ModerationList {
  items: ModerationComment[];
  total: number;
  page: number;
  perPage: number;
  /** The whole backlog, unfiltered — the nav badge reads it. */
  pending: number;
}

/**
 * The moderation queue. Defaults to what is waiting, since that is the only
 * reason to open the screen; `status: 'all'` shows everything.
 */
export function useAdminComments(
  status: 'pending' | 'approved' = 'pending',
  page = 1,
  perPage?: number,
): Query<ModerationList> {
  const params = new URLSearchParams({ page: String(page), status });
  if (perPage !== undefined) params.set('perPage', String(perPage));
  return useApi<ModerationList>(`/api/admin/comments?${params}`, ADMIN);
}

/** The audience figures the "Abonnés" card shows. */
export interface NewsletterStats {
  total: number;
  /** Net subscribers gained over the trailing 30 days — negative when unsubscribes win. */
  monthDelta: number;
}

/**
 * A real send — "Derniers envois": a monthly edition (`kind: 'bilan'`) or an
 * article's section (`kind: 'avis'`, whose `bilanId` is empty).
 */
export interface NewsletterSendRecord {
  kind: 'bilan' | 'avis';
  id: string;
  bilanId: string;
  articleId: string;
  /** Which section went out; null for a monthly edition. */
  section: SectionKind | null;
  title: string;
  subject: string;
  sentAt: string;
  recipientCount: number;
  failureCount: number;
}

/** A booked, not-yet-fired send. */
export interface NewsletterSchedule {
  bilanId: string;
  subject: string;
  scheduledAt: string;
}

export interface NewsletterData {
  stats: NewsletterStats;
  sends: NewsletterSendRecord[];
  scheduled: NewsletterSchedule[];
}

/** The newsletter page in one request: audience, send history, and what is booked. */
export function useAdminNewsletter(): Query<NewsletterData> {
  return useApi<NewsletterData>('/api/admin/newsletter', ADMIN);
}
