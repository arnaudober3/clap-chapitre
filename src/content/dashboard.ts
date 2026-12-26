/**
 * The dashboard's wording. The figures come from `GET /api/admin/dashboard`,
 * dates in ISO; what they are called is decided here.
 */
import { dayLabel, frNumber, monthName } from '../format';
import type { DashboardData, Period } from '../api/admin';

export const PERIODS: ReadonlyArray<{ id: Period; label: string }> = [
  { id: '7j', label: '7 jours' },
  { id: '30j', label: '30 jours' },
  { id: '12m', label: '12 mois' },
];

export const DEFAULT_PERIOD: Period = '30j';

/** What the deltas compare with. */
export const COMPARED_WITH: Record<Period, string> = {
  '7j': 'Évolution par rapport aux 7 jours précédents',
  '30j': 'Évolution par rapport aux 30 jours précédents',
  '12m': 'Évolution par rapport aux 12 mois précédents',
};

export const KPI_LABEL: Record<DashboardData['kpis'][number]['key'], string> = {
  views: 'Vues',
  likes: 'J’aime',
  comments: 'Commentaires',
  shares: 'Partages',
};

/** "+12 %", "−3 %", "Autant" */
export function deltaLabel(percent: number): string {
  if (percent === 0) return 'Autant';
  return `${percent > 0 ? '+' : '−'}${frNumber(Math.abs(percent))}\u00a0%`;
}

/** "3 août" for a day, "août 2026" for a month. */
export function pointLabel(date: string): string {
  if (date.length > 7) return dayLabel(date);
  return `${monthName(Number(date.slice(5, 7))).toLowerCase()} ${date.slice(0, 4)}`;
}

/** A leaderboard's bar, as a share of the most read. */
export function shareOf(views: number, best: number): string {
  return `${best > 0 ? Math.round((views / best) * 100) : 0}%`;
}
