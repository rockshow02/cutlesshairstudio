import { DEFAULT_RETENTION_DAYS, SESSION_TTL_MS, type BotConfig } from '../../src/content/bookingBot';
import { nowOf } from '../clock';
import type { Env } from '../env';
import { loadBotConfig } from './config';
import { claimMessage, countPending, getSession, insertRequest, purgeExpired, saveSession } from './db';
import { EMPTY, handle, type Input } from './flow';
import { SIGNATURE_HEADER, safeEqual, verifyMetaSignature } from './signature';
import { sendAll, type SendOptions } from './whatsapp';

/**
 * /api/wa-bot: webhook WhatsApp Cloud API.
 *   GET   verifikasi Meta (hub.mode, hub.verify_token, hub.challenge)
 *   POST  pesan masuk; WAJIB tanda tangan X-Hub-Signature-256 valid (salah → 401 tanpa efek samping); balas 200 cepat,
 *         pemrosesan lewat ctx.waitUntil; id pesan (wamid) disimpan agar kiriman ulang Meta diabaikan.
 * Toggle bookingBot.enabled mati (dist/booking-bot.json tidak ada) → 200 tanpa berbuat apa-apa.
 */

const MAX_BODY = 256 * 1024;

export interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}

export interface BotOptions extends SendOptions {
  now?: number;
}

const ok = () => new Response('ok', { status: 200, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
const status = (code: number) => new Response(null, { status: code, headers: { 'Cache-Control': 'no-store' } });

interface InboundMessage {
  id: string;
  from: string;
  input: Input;
  /** contacts[].profile.name dari payload Meta (kosong bila tidak ada) */
  profileName: string;
}

/** Pesan teks / pilihan tombol & daftar dari payload Meta; jenis lain (gambar, suara, dst.) dianggap teks kosong → menu */
export function parseMessages(body: unknown, phoneNumberId: string): InboundMessage[] {
  const out: InboundMessage[] = [];
  const entries = (body as { entry?: unknown[] } | null)?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] } | null)?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as { value?: { metadata?: { phone_number_id?: string }; messages?: unknown[]; contacts?: { wa_id?: unknown; profile?: { name?: unknown } }[] } } | null)?.value;
      // Hanya pesan ke nomor bot ini
      if (!value || (phoneNumberId && value.metadata?.phone_number_id !== phoneNumberId) || !Array.isArray(value.messages)) continue;
      const names = new Map<string, string>();
      for (const c of Array.isArray(value.contacts) ? value.contacts : []) if (typeof c?.wa_id === 'string' && typeof c.profile?.name === 'string') names.set(c.wa_id, c.profile.name);
      for (const m of value.messages as Record<string, unknown>[]) {
        const id = typeof m.id === 'string' ? m.id : '';
        const from = typeof m.from === 'string' ? m.from : '';
        if (!id || !/^\d{6,20}$/.test(from)) continue;
        const interactive = m.interactive as { button_reply?: { id?: unknown }; list_reply?: { id?: unknown } } | undefined;
        const picked = interactive?.button_reply?.id ?? interactive?.list_reply?.id;
        const textBody = (m.text as { body?: unknown } | undefined)?.body;
        const input: Input = typeof picked === 'string' ? { kind: 'id', id: picked } : { kind: 'text', text: typeof textBody === 'string' ? textBody : '' };
        out.push({ id, from, input, profileName: names.get(from) ?? '' });
      }
    }
  }
  return out;
}

/** Satu pesan: klaim wamid → muat sesi → mesin status → simpan → (permintaan) → balas */
export async function processMessage(env: Env, config: BotConfig, msg: InboundMessage, now: number, options: SendOptions = {}): Promise<void> {
  const db = env.BOOKING_DB;
  if (!db || !(await claimMessage(db, msg.id, now))) return;
  const stored = await getSession(db, msg.from);
  const live = stored && now - stored.updatedAt <= SESSION_TTL_MS ? stored.session : null;
  const result = handle(live, msg.input, config, now, { profileName: msg.profileName, firstContact: stored === null, pending: await countPending(db, msg.from) });
  await saveSession(db, msg.from, result.session ?? EMPTY, now);
  if (result.submit) {
    await insertRequest(db, msg.from, result.submit, now);
    await purgeExpired(db, config.retentionDays || DEFAULT_RETENTION_DAYS, now);
  }
  await sendAll(env, msg.from, result.out, options);
}

export async function handleBot(request: Request, env: Env, ctx: Ctx, options: BotOptions = {}): Promise<Response> {
  const config = await loadBotConfig(env, options.now);
  if (!config) return ok();
  if (request.method === 'GET') {
    const q = new URL(request.url).searchParams;
    if (q.get('hub.mode') === 'subscribe' && (await safeEqual(q.get('hub.verify_token') ?? '', env.WA_VERIFY_TOKEN ?? ''))) {
      return new Response(q.get('hub.challenge') ?? '', { status: 200, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return status(403);
  }
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, POST', 'Cache-Control': 'no-store' } });
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return status(413);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) return status(413);
  if (!(await verifyMetaSignature(raw, request.headers.get(SIGNATURE_HEADER), env.WA_APP_SECRET ?? ''))) return status(401);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return status(400);
  }
  const now = options.now ?? nowOf(request, env);
  const messages = parseMessages(body, env.WA_PHONE_NUMBER_ID ?? '');
  if (messages.length) {
    ctx.waitUntil(
      (async () => {
        for (const msg of messages) {
          try {
            await processMessage(env, config, msg, now, options);
          } catch {
            console.error('bot: pesan gagal diproses');
          }
        }
      })(),
    );
  }
  return ok();
}
