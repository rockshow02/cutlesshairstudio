import { REQUEST_STATUSES, type RequestStatus } from '../../src/content/bookingBot';
import type { D1Database } from '../env';
import type { BookingInput, Draft, Session } from './flow';

/** Akses D1 bot booking (migrations/0002_bot_booking.sql). Semua nilai lewat bind(), tidak ada SQL dari masukan. */

const MESSAGE_KEEP_MS = 8 * 86_400_000;
const DAY_MS = 86_400_000;

export interface RequestRow {
  id: number;
  branch_slug: string;
  branch_name: string;
  service: string;
  barber: string;
  day: string;
  time: string;
  name: string;
  wa_id: string;
  status: RequestStatus;
  created_at: number;
  decided_at: number | null;
  decided_by: string | null;
}

/** true = pesan baru (diklaim); false = kiriman ulang yang sudah pernah diproses */
export async function claimMessage(db: D1Database, wamid: string, now: number): Promise<boolean> {
  const r = await db.prepare('INSERT OR IGNORE INTO bot_messages (wamid, received_at) VALUES (?, ?)').bind(wamid, now).run();
  return r.meta.changes > 0;
}

export interface StoredSession {
  session: Session;
  updatedAt: number;
  lastInboundAt: number;
}

export async function getSession(db: D1Database, waId: string): Promise<StoredSession | null> {
  const { results } = await db.prepare('SELECT step, draft, page, updated_at, last_inbound_at FROM bot_sessions WHERE wa_id = ?').bind(waId).all<{ step: Session['step']; draft: string; page: number; updated_at: number; last_inbound_at: number }>();
  const r = results[0];
  if (!r) return null;
  let draft: Draft;
  try {
    draft = JSON.parse(r.draft) as Draft;
  } catch {
    draft = {};
  }
  return { session: { step: r.step, draft, page: r.page }, updatedAt: r.updated_at, lastInboundAt: r.last_inbound_at };
}

export const saveSession = (db: D1Database, waId: string, session: Session, now: number) =>
  db
    .prepare(
      `INSERT INTO bot_sessions (wa_id, step, draft, page, updated_at, last_inbound_at) VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT (wa_id) DO UPDATE SET step = excluded.step, draft = excluded.draft, page = excluded.page, updated_at = excluded.updated_at, last_inbound_at = excluded.last_inbound_at`,
    )
    .bind(waId, session.step, JSON.stringify(session.draft), session.page, now, now)
    .run();

export const insertRequest = (db: D1Database, waId: string, b: BookingInput, now: number) =>
  db
    .prepare('INSERT INTO booking_requests (branch_slug, branch_name, service, barber, day, time, name, wa_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(b.branchSlug, b.branchName, b.service, b.barber, b.date, b.time, b.name, waId, 'Menunggu', now)
    .run();

export async function listRequests(db: D1Database, filter: { branch?: string; status?: string } = {}, limit = 200): Promise<RequestRow[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.branch) {
    where.push('branch_slug = ?');
    params.push(filter.branch);
  }
  if (filter.status && (REQUEST_STATUSES as readonly string[]).includes(filter.status)) {
    where.push('status = ?');
    params.push(filter.status);
  }
  const sql = `SELECT * FROM booking_requests${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC, id DESC LIMIT ?`;
  return (await db.prepare(sql).bind(...params, limit).all<RequestRow>()).results;
}

/** Permintaan Menunggu milik satu nomor (batas MAX_PENDING_PER_NUMBER) */
export async function countPending(db: D1Database, waId: string): Promise<number> {
  return (await db.prepare("SELECT COUNT(*) AS n FROM booking_requests WHERE wa_id = ? AND status = 'Menunggu'").bind(waId).all<{ n: number }>()).results[0]?.n ?? 0;
}

export async function countByStatus(db: D1Database): Promise<Record<string, number>> {
  const { results } = await db.prepare('SELECT status, COUNT(*) AS n FROM booking_requests GROUP BY status').all<{ status: string; n: number }>();
  return Object.fromEntries(results.map((r) => [r.status, r.n]));
}

export async function getRequest(db: D1Database, id: number): Promise<RequestRow | null> {
  return (await db.prepare('SELECT * FROM booking_requests WHERE id = ?').bind(id).all<RequestRow>()).results[0] ?? null;
}

/** Hanya permintaan yang masih Menunggu yang bisa diputuskan; true = berubah */
export async function decideRequest(db: D1Database, id: number, status: 'Dikonfirmasi' | 'Ditolak', by: string, now: number): Promise<boolean> {
  const r = await db.prepare("UPDATE booking_requests SET status = ?, decided_at = ?, decided_by = ? WHERE id = ? AND status = 'Menunggu'").bind(status, now, by, id).run();
  return r.meta.changes > 0;
}

/** Pesan terakhir pelanggan (epoch ms), null = tidak pernah / sudah dihapus */
export async function lastInboundAt(db: D1Database, waId: string): Promise<number | null> {
  return (await db.prepare('SELECT last_inbound_at AS t FROM bot_sessions WHERE wa_id = ?').bind(waId).all<{ t: number }>()).results[0]?.t ?? null;
}

/** Hapus data pribadi yang melewati retensi: permintaan, sesi (nomor & nama), dan id pesan lama. Mengembalikan jumlah permintaan terhapus. */
export async function purgeExpired(db: D1Database, retentionDays: number, now: number): Promise<number> {
  const cutoff = now - retentionDays * DAY_MS;
  const requests = await db.prepare('DELETE FROM booking_requests WHERE created_at < ?').bind(cutoff).run();
  await db.prepare('DELETE FROM bot_sessions WHERE last_inbound_at < ?').bind(cutoff).run();
  await db.prepare('DELETE FROM bot_messages WHERE received_at < ?').bind(now - MESSAGE_KEEP_MS).run();
  return requests.meta.changes;
}
