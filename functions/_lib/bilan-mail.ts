/**
 * Where a month's e-mail stands: sent, booked, or neither. The back-office shows
 * it beside the month, and taking a month offline cancels what was booked — a
 * departure with nothing behind it could only fail.
 */
import type { D1Database, D1PreparedStatement } from '../types';
import type { Row } from './rows';
import type { BilanMail } from '../../shared/content';

export function mailRows(db: D1Database, bilanId?: string): D1PreparedStatement {
  const sql = `SELECT bilan_id, status, subject, sent_at, scheduled_at
                 FROM newsletter_sends WHERE status IN ('sent', 'scheduled')`;
  return bilanId ? db.prepare(`${sql} AND bilan_id = ?`).bind(bilanId) : db.prepare(sql);
}

export function mailOf(rows: Row[], bilanId: string): BilanMail | null {
  const own = rows.filter((row) => row.bilan_id === bilanId);
  const row = own.find((entry) => entry.status === 'sent') ?? own[0];
  if (!row) return null;
  return row.status === 'sent'
    ? { sentAt: String(row.sent_at) }
    : { scheduledAt: String(row.scheduled_at), subject: String(row.subject) };
}

export function cancelBooking(db: D1Database, bilanId: string): D1PreparedStatement {
  return db
    .prepare(`DELETE FROM newsletter_sends WHERE bilan_id = ? AND status = 'scheduled'`)
    .bind(bilanId);
}
