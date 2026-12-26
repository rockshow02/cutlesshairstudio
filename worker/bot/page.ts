import { REPLY_WINDOW_MS, BOOKING_PATH, REQUEST_STATUSES, longDate, type BotConfig } from '../../src/content/bookingBot';
import { dayWIB } from '../../src/content/waClicks';
import { isAccessAllowed } from '../access';
import type { Env } from '../env';
import { HEADERS, STYLE, dayLabel, esc } from '../stats';
import { countByStatus, decideRequest, getRequest, lastInboundAt, listRequests, type RequestRow } from './db';
import type { Out } from './flow';
import { sendOut, type SendOptions } from './whatsapp';
import { loadBotConfig } from './config';

/**
 * /booking/: daftar permintaan booking dari bot WhatsApp, dirender Worker (HTML tanpa JavaScript, tanpa skrip pihak ketiga),
 * hanya untuk pengguna yang lolos Cloudflare Access (JWT diverifikasi di sini juga, pola /statistik/ & /ulasan/).
 * Aksi (POST /booking/aksi): Konfirmasi / Tolak. Balasan ke pelanggan lewat Cloud API HANYA bila pesan terakhir pelanggan
 * kurang dari 24 jam; di luar itu status tetap berubah, tetapi tidak ada yang dikirim dan staf diberi peringatan.
 */

const ACTION_PATH = '/booking/aksi';
const MAX_BODY = 4 * 1024;

const MESSAGES: Record<string, { tone: 'ok' | 'warn'; text: string }> = {
  'konfirmasi-terkirim': { tone: 'ok', text: 'Dikonfirmasi. Balasan sudah dikirim ke pelanggan.' },
  'tolak-terkirim': { tone: 'ok', text: 'Ditolak. Balasan sudah dikirim ke pelanggan.' },
  'luar-jendela': { tone: 'warn', text: 'Status diubah, tetapi balasan TIDAK dikirim: pesan terakhir pelanggan sudah lebih dari 24 jam (batas WhatsApp; di luar itu butuh template berbayar). Hubungi pelanggan langsung lewat WhatsApp dari nomor cabang.' },
  'gagal-kirim': { tone: 'warn', text: 'Status diubah, tetapi balasan gagal dikirim (token WhatsApp belum diisi atau ditolak Meta). Hubungi pelanggan langsung lewat WhatsApp.' },
  sudah: { tone: 'warn', text: 'Permintaan ini sudah diputuskan atau tidak ada lagi.' },
};

const EXTRA_STYLE = `
.notice{border-left:3px solid var(--wa);padding:.5rem .75rem;margin:0 0 1rem;background:var(--charcoal)}
.notice.warn{border-left-color:var(--sand)}
.banner{border:1px solid var(--sand);border-radius:4px;padding:.75rem 1rem;margin:0 0 1rem;background:var(--charcoal)}
.filters{display:flex;flex-wrap:wrap;gap:.4rem;margin:0 0 .75rem}
.filters a{border:1px solid var(--line);border-radius:999px;padding:.35rem .8rem;min-height:44px;display:inline-flex;align-items:center;text-decoration:none}
.filters a[aria-current]{background:var(--wa);color:var(--ink);border-color:var(--wa)}
.req{border:1px solid var(--line);border-radius:4px;padding:1rem;margin:0 0 1rem;background:var(--charcoal)}
.req header{display:flex;flex-wrap:wrap;gap:.25rem .75rem;align-items:baseline;margin:0 0 .5rem}
.req dl{display:grid;grid-template-columns:max-content 1fr;gap:.2rem .75rem;margin:0 0 .75rem}
.req dt{color:var(--dim)}
.req dd{margin:0;overflow-wrap:anywhere}
.tag{font-size:.7rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;border:1px solid var(--line);border-radius:999px;padding:.1rem .5rem}
.tag.menunggu{background:var(--sand);color:var(--ink);border-color:var(--sand)}
.actions{display:flex;flex-wrap:wrap;gap:.5rem}
.actions .btn{flex:1 1 8rem;justify-content:center;min-height:44px}
`;

const PAGE_HEADERS = { ...HEADERS, 'Referrer-Policy': 'same-origin' };

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<meta name="theme-color" content="#0c1014" />
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<style>${STYLE}${EXTRA_STYLE}</style>
</head>
<body><main>${body}</main></body>
</html>
`;
}

const html = (status: number, body: string) => new Response(body, { status, headers: { ...PAGE_HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });
const message = (status: number, title: string, text: string) => html(status, layout(`${title} | Cutless Hair Studio`, `<p class="kicker">Cutless Hair Studio</p><h1>${esc(title)}</h1><p class="muted">${esc(text)}</p>`));
const redirect = (location: string) => new Response(null, { status: 303, headers: { ...PAGE_HEADERS, Location: location } });

function accessEmail(request: Request): string {
  try {
    const payload = request.headers.get('Cf-Access-Jwt-Assertion')?.split('.')[1] ?? '';
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))) as { email?: unknown };
    return typeof data.email === 'string' && data.email.length <= 200 ? data.email : 'admin';
  } catch {
    return 'admin';
  }
}

const stamp = (ms: number) => {
  const d = new Date(ms + 7 * 3_600_000);
  return `${dayLabel(dayWIB(ms), false)} ${String(d.getUTCHours()).padStart(2, '0')}.${String(d.getUTCMinutes()).padStart(2, '0')} WIB`;
};

function card(r: RequestRow): string {
  const form =
    r.status === 'Menunggu'
      ? `<form method="post" action="${ACTION_PATH}"><input type="hidden" name="id" value="${r.id}" /><div class="actions"><button class="btn primary" type="submit" name="aksi" value="konfirmasi">Konfirmasi</button><button class="btn" type="submit" name="aksi" value="tolak">Tolak</button></div></form>`
      : `<p class="muted">${esc(r.status)}${r.decided_at ? ` · ${esc(stamp(r.decided_at))}` : ''}${r.decided_by ? ` · ${esc(r.decided_by)}` : ''}</p>`;
  return `<article class="req" data-request="${r.id}" data-status="${esc(r.status)}">
<header><strong>${esc(r.name)}</strong><span class="tag ${r.status === 'Menunggu' ? 'menunggu' : ''}">${esc(r.status)}</span><span class="muted">${esc(stamp(r.created_at))}</span></header>
<dl><dt>Cabang</dt><dd>${esc(r.branch_name)}</dd><dt>Layanan</dt><dd>${esc(r.service)}</dd><dt>Kapster</dt><dd>${esc(r.barber || 'Siapa saja')}</dd><dt>Hari</dt><dd>${esc(longDate(r.day))}</dd><dt>Jam</dt><dd>${esc(r.time)}</dd><dt>WhatsApp</dt><dd><a href="https://wa.me/${esc(r.wa_id)}">+${esc(r.wa_id)}</a></dd></dl>
${form}
</article>`;
}

function filterLink(label: string, params: { cabang?: string; status?: string }, current: boolean): string {
  const q = new URLSearchParams();
  if (params.cabang) q.set('cabang', params.cabang);
  if (params.status) q.set('status', params.status);
  const qs = q.toString();
  return `<a href="${BOOKING_PATH}${qs ? `?${esc(qs)}` : ''}"${current ? ' aria-current="true"' : ''}>${esc(label)}</a>`;
}

async function listPage(env: Env, config: BotConfig, url: URL, code: string): Promise<Response> {
  const db = env.BOOKING_DB!;
  const branchSlugs = config.branches.map((b) => b.slug);
  const cabang = branchSlugs.includes(url.searchParams.get('cabang') ?? '') ? url.searchParams.get('cabang')! : '';
  const statusParam = url.searchParams.get('status') ?? '';
  const status = (REQUEST_STATUSES as readonly string[]).includes(statusParam) ? statusParam : '';
  const [rows, counts] = await Promise.all([listRequests(db, { branch: cabang, status }), countByStatus(db)]);
  const waiting = counts.Menunggu ?? 0;
  const notice = MESSAGES[code];
  const canSend = Boolean(env.WA_ACCESS_TOKEN && env.WA_PHONE_NUMBER_ID);
  const body = `
<p class="kicker">Cutless Hair Studio</p>
<h1>Permintaan booking</h1>
${canSend ? '' : '<div class="banner" data-banner="no-token"><strong>Balasan ke pelanggan belum aktif.</strong> Token WhatsApp belum diisi, jadi Konfirmasi/Tolak hanya mengubah status (docs/bot-booking.md).</div>'}
${notice ? `<p class="notice ${notice.tone}" role="status" data-notice="${esc(code)}">${esc(notice.text)}</p>` : ''}
<div class="cards"><div class="card"><b data-summary="menunggu">${waiting}</b><span>Menunggu keputusan</span></div></div>
<nav class="filters" aria-label="Filter cabang">${filterLink('Semua cabang', { status }, !cabang)}${config.branches.map((b) => filterLink(b.name, { cabang: b.slug, status }, cabang === b.slug)).join('')}</nav>
<nav class="filters" aria-label="Filter status">${filterLink('Semua status', { cabang }, !status)}${REQUEST_STATUSES.map((s) => filterLink(s, { cabang, status: s }, status === s)).join('')}</nav>
<section aria-labelledby="t-daftar"><h2 id="t-daftar">Daftar (${rows.length})</h2>${rows.length ? rows.map(card).join('') : '<p class="empty">Belum ada permintaan.</p>'}</section>
<p class="note">Bot hanya mencatat permintaan; ia tidak mengecek atau menjanjikan slot. Pastikan slot tersedia sebelum menekan Konfirmasi. Data pelanggan dihapus otomatis setelah ${config.retentionDays} hari.</p>`;
  return html(200, layout(waiting ? `(${waiting}) Permintaan booking | Cutless Hair Studio` : 'Permintaan booking | Cutless Hair Studio', body));
}

function decisionText(r: RequestRow, config: BotConfig, ok: boolean): Out {
  const detail = `• ${r.branch_name}\n• ${r.service}${r.barber ? ` (${r.barber})` : ''}\n• ${longDate(r.day)}, ${r.time}`;
  return ok
    ? { type: 'text', body: `Booking kamu dikonfirmasi ✅\n${detail}${config.confirmed ? `\n\n${config.confirmed}` : ''}` }
    : { type: 'text', body: `Maaf, permintaan booking kamu belum bisa kami penuhi.\n${detail}${config.rejected ? `\n\n${config.rejected}` : ''}\nKamu bisa mengirim permintaan lain lewat menu kapan saja.` };
}

export interface BookingOptions extends SendOptions {
  now?: number;
  accessFetcher?: (url: string) => Promise<Response>;
}

async function handleAction(request: Request, env: Env, config: BotConfig, now: number, options: BookingOptions): Promise<Response> {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return message(403, 'Akses ditolak', 'Permintaan tidak berasal dari halaman ini.');
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return message(413, 'Terlalu besar', 'Isian terlalu besar.');
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) return message(413, 'Terlalu besar', 'Isian terlalu besar.');
  const form = new URLSearchParams(raw);
  const id = Number(form.get('id'));
  const action = form.get('aksi') ?? '';
  if (!Number.isInteger(id) || id < 1 || !['konfirmasi', 'tolak'].includes(action)) return message(400, 'Permintaan tidak valid', 'Aksi atau permintaan tidak dikenal.');
  const db = env.BOOKING_DB!;
  const to = (code: string) => redirect(`${BOOKING_PATH}?s=${code}#r-${id}`);
  const row = await getRequest(db, id);
  if (!row || !(await decideRequest(db, id, action === 'konfirmasi' ? 'Dikonfirmasi' : 'Ditolak', accessEmail(request), now))) return to('sudah');
  // Jendela 24 jam Cloud API: kirim hanya bila pesan terakhir pelanggan < 24 jam yang lalu
  const inbound = await lastInboundAt(db, row.wa_id);
  if (inbound === null || now - inbound >= REPLY_WINDOW_MS) return to('luar-jendela');
  const sent = await sendOut(env, row.wa_id, decisionText(row, config, action === 'konfirmasi'), options);
  return to(sent ? `${action}-terkirim` : 'gagal-kirim');
}

export async function handleBooking(request: Request, env: Env, options: BookingOptions = {}): Promise<Response> {
  if (!(await isAccessAllowed(request, env, { now: options.now, fetcher: options.accessFetcher }))) {
    return message(403, 'Akses ditolak', 'Halaman ini hanya untuk pemilik & staf. Buka lewat login Cloudflare Access (kode dari email).');
  }
  const config = await loadBotConfig(env, options.now);
  if (!config) return message(404, 'Tidak ditemukan', 'Halaman tidak ada.');
  const url = new URL(request.url);
  const now = options.now ?? Date.now();
  if (url.pathname === '/booking') return new Response(null, { status: 301, headers: { ...PAGE_HEADERS, Location: `${BOOKING_PATH}${url.search}` } });
  if (url.pathname !== BOOKING_PATH && url.pathname !== ACTION_PATH) return message(404, 'Tidak ditemukan', 'Halaman tidak ada.');
  if (!env.BOOKING_DB) return message(503, 'Bot booking belum aktif', 'Database cutless-booking belum terhubung ke website (lihat docs/bot-booking.md).');
  if (url.pathname === ACTION_PATH) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...PAGE_HEADERS, Allow: 'POST' } });
    return handleAction(request, env, config, now, options);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { ...PAGE_HEADERS, Allow: 'GET, HEAD' } });
  const code = url.searchParams.get('s') ?? '';
  return listPage(env, config, url, code in MESSAGES ? code : '');
}
