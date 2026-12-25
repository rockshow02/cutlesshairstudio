import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { REPLY_WINDOW_MS } from '../src/content/bookingBot';
import { resetAccessCache } from '../worker/access';
import { resetBotConfigCache } from '../worker/bot/config';
import { insertRequest, saveSession } from '../worker/bot/db';
import { EMPTY } from '../worker/bot/flow';
import { handleBooking } from '../worker/bot/page';
import worker from '../worker/index';
import type { Env } from '../worker/env';
import { FIXTURE, NOW, testEnv } from './helpers/botFixture';
import { testD1 } from './helpers/d1';

const TEAM = 'https://tim-uji.cloudflareaccess.com';
const AUD = 'aud-booking-uji';
const ORIGIN = 'https://situs-uji.example';
const CUSTOMER = '628123456789';
const TOKEN = 'token-akses-uji-xyz';

const b64url = (data: ArrayBuffer | Uint8Array | string) => Buffer.from(typeof data === 'string' ? data : data instanceof Uint8Array ? data : new Uint8Array(data)).toString('base64url');
let keys: CryptoKeyPair;
let jwks: { keys: JsonWebKey[] };
async function jwt() {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ aud: [AUD], iss: TEAM, email: 'staf@contoh.id', exp: NOW / 1000 + 600 }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}
const accessFetcher = async (url: string) => (url === `${TEAM}/cdn-cgi/access/certs` ? Response.json(jwks) : new Response('', { status: 404 }));

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  jwks = { keys: [{ ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1' } as JsonWebKey] };
});

let d: ReturnType<typeof testD1>;
let sent: { to: string; text: string }[];
const fetcher = async (_url: string, init: RequestInit) => {
  const b = JSON.parse(init.body as string) as { to: string; text: { body: string } };
  sent.push({ to: b.to, text: b.text.body });
  return new Response('{}');
};
const env = (over: Partial<Env> = {}): Env => ({ ...testEnv(FIXTURE), BOOKING_DB: d.d1, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, WA_ACCESS_TOKEN: TOKEN, WA_PHONE_NUMBER_ID: '1', ...over });

const request = async (path: string, init: RequestInit & { token?: string | null; origin?: string | null } = {}, e = env()) => {
  const token = init.token === undefined ? await jwt() : init.token;
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (token) headers['Cf-Access-Jwt-Assertion'] = token;
  if (init.method === 'POST' && init.origin !== null) headers.Origin = init.origin ?? ORIGIN;
  return handleBooking(new Request(`${ORIGIN}${path}`, { ...init, headers }), e, { now: NOW, accessFetcher, fetcher });
};
const decide = async (id: number, aksi: string, over: { origin?: string | null; token?: string | null } = {}) =>
  request('/booking/aksi', { method: 'POST', body: new URLSearchParams({ id: String(id), aksi }).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, ...over });

const seed = async (over: { slug?: string; name?: string; inbound?: number | null; created?: number; waId?: string } = {}) => {
  const waId = over.waId ?? CUSTOMER;
  await insertRequest(d.d1, waId, { branchSlug: over.slug ?? 'cabang-a', branchName: over.slug === 'cabang-b' ? 'Cabang Uji B' : 'Cabang Uji A', service: 'Layanan Uji 1', barber: 'Kapster Satu', date: '2026-12-29', time: '09.00–10.30', name: over.name ?? 'Budi <b>Uji</b>' }, over.created ?? NOW - 60_000);
  if (over.inbound !== null) await saveSession(d.d1, waId, EMPTY, over.inbound ?? NOW - 3_600_000);
  return (d.db.prepare('SELECT MAX(id) AS id FROM booking_requests').get() as { id: number }).id;
};
const status = (id: number) => d.db.prepare('SELECT status, decided_by FROM booking_requests WHERE id = ?').get(id) as { status: string; decided_by: string | null };

beforeEach(() => {
  d = testD1('migrations-booking');
  sent = [];
  resetAccessCache();
  resetBotConfigCache();
});

describe('/booking/: akses (Cloudflare Access, pola /statistik/)', () => {
  it('tanpa JWT / JWT palsu / Access belum dikonfigurasi → 403 tanpa data', async () => {
    await seed();
    for (const res of [await request('/booking/', { token: null }), await request('/booking/', { token: 'palsu' }), await request('/booking/', {}, env({ ACCESS_TEAM_DOMAIN: '', ACCESS_AUD: '' }))]) {
      expect(res.status).toBe(403);
      expect(await res.text()).not.toContain('Budi');
    }
    expect((await decide(1, 'konfirmasi', { token: null })).status).toBe(403);
    expect(status(1).status).toBe('Menunggu');
  });

  it('header: noindex, no-store, CSP tanpa skrip pihak ketiga; HTML tanpa <script> dan tanpa sumber eksternal', async () => {
    await seed();
    const res = await request('/booking/');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const csp = res.headers.get('content-security-policy')!;
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toMatch(/script-src/);
    const html = await res.text();
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/(src|href)="https?:\/\/(?!wa\.me)/);
    expect(html).toContain('<meta name="viewport"');
  });

  it('/booking → 301 ke /booking/', async () => {
    const res = await request('/booking');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/booking/');
  });
});

describe('/booking/: daftar & filter', () => {
  it('terbaru di atas; teks pelanggan di-escape; filter cabang & status', async () => {
    const a = await seed({ name: 'Pertama', created: NOW - 3 * 3_600_000, waId: '628000000001' });
    const b = await seed({ slug: 'cabang-b', name: 'Kedua', created: NOW - 2 * 3_600_000, waId: '628000000002' });
    const c = await seed({ name: 'Ketiga <img src=x onerror=alert(1)>', created: NOW - 3_600_000, waId: '628000000003' });
    d.db.prepare("UPDATE booking_requests SET status = 'Ditolak' WHERE id = ?").run(a);
    const html = await (await request('/booking/')).text();
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x');
    const order = [c, b, a].map((id) => html.indexOf(`data-request="${id}"`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    const onlyB = await (await request('/booking/?cabang=cabang-b')).text();
    expect(onlyB).toContain(`data-request="${b}"`);
    expect(onlyB).not.toContain(`data-request="${c}"`);
    const waiting = await (await request('/booking/?status=Menunggu')).text();
    expect(waiting).not.toContain(`data-request="${a}"`);
    expect(waiting).toContain(`data-request="${b}"`);
    expect(waiting).toMatch(/data-summary="menunggu">2</);
    // nilai filter tak dikenal diabaikan (bukan masuk SQL)
    expect((await request("/booking/?cabang=x'%20OR%201=1--&status=Apa")).status).toBe(200);
  });
});

describe('/booking/aksi: Konfirmasi & Tolak + jendela 24 jam', () => {
  it('Konfirmasi dengan pesan terakhir pelanggan < 24 jam → status berubah, balasan terkirim (teks CMS ikut)', async () => {
    const id = await seed({ inbound: NOW - REPLY_WINDOW_MS + 60_000 });
    const res = await decide(id, 'konfirmasi');
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/booking/?s=konfirmasi-terkirim#r-${id}`);
    expect(status(id)).toEqual({ status: 'Dikonfirmasi', decided_by: 'staf@contoh.id' });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(CUSTOMER);
    expect(sent[0].text).toContain('dikonfirmasi');
    expect(sent[0].text).toContain('Sampai ketemu.');
    expect(sent[0].text).toContain('Selasa, 29 Des 2026');
  });

  it('Tolak (< 24 jam) → Ditolak + balasan penolakan', async () => {
    const id = await seed();
    await decide(id, 'tolak');
    expect(status(id).status).toBe('Ditolak');
    expect(sent[0].text).toContain('belum bisa kami penuhi');
    expect(sent[0].text).toContain('Mohon maaf.');
  });

  it('pesan terakhir pelanggan ≥ 24 jam → status berubah tapi TIDAK ada pesan terkirim, peringatan jelas di halaman', async () => {
    const id = await seed({ inbound: NOW - REPLY_WINDOW_MS });
    const res = await decide(id, 'konfirmasi');
    expect(res.headers.get('location')).toBe(`/booking/?s=luar-jendela#r-${id}`);
    expect(status(id).status).toBe('Dikonfirmasi');
    expect(sent).toHaveLength(0);
    const html = await (await request('/booking/?s=luar-jendela')).text();
    expect(html).toContain('TIDAK dikirim');
    expect(html).toContain('24 jam');
  });

  it('data sesi pelanggan sudah terhapus (retensi) → diperlakukan di luar jendela, tidak mengirim', async () => {
    const id = await seed({ inbound: null });
    expect((await decide(id, 'tolak')).headers.get('location')).toContain('luar-jendela');
    expect(sent).toHaveLength(0);
  });

  it('token WhatsApp belum diisi: status berubah, tidak terkirim, ada penjelasan; banner di halaman', async () => {
    const id = await seed();
    const res = await request('/booking/aksi', { method: 'POST', body: new URLSearchParams({ id: String(id), aksi: 'konfirmasi' }).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, env({ WA_ACCESS_TOKEN: '' }));
    expect(res.headers.get('location')).toContain('gagal-kirim');
    expect(status(id).status).toBe('Dikonfirmasi');
    expect(sent).toHaveLength(0);
    expect(await (await request('/booking/', {}, env({ WA_ACCESS_TOKEN: '' }))).text()).toContain('data-banner="no-token"');
  });

  it('permintaan yang sudah diputuskan tidak bisa diputuskan lagi dan tidak mengirim ulang', async () => {
    const id = await seed();
    await decide(id, 'konfirmasi');
    sent = [];
    const again = await decide(id, 'tolak');
    expect(again.headers.get('location')).toContain('s=sudah');
    expect(status(id).status).toBe('Dikonfirmasi');
    expect(sent).toHaveLength(0);
  });

  it('CSRF & masukan jelek: Origin lain/hilang → 403; aksi/id tidak valid → 400; GET ke /booking/aksi → 405', async () => {
    const id = await seed();
    expect((await decide(id, 'konfirmasi', { origin: 'https://jahat.example' })).status).toBe(403);
    expect((await decide(id, 'konfirmasi', { origin: null })).status).toBe(403);
    expect((await decide(id, 'hapus')).status).toBe(400);
    expect((await decide(NaN, 'tolak')).status).toBe(400);
    expect((await request('/booking/aksi')).status).toBe(405);
    expect(status(id).status).toBe('Menunggu');
    expect(sent).toHaveLength(0);
  });
});

describe('toggle mati: Worker meneruskan /booking* ke aset (301 ke beranda) dan 404 untuk konfigurasi', () => {
  const ctx = { waitUntil: () => {} };
  it('tanpa booking-bot.json → /booking/ & /booking diteruskan ke ASSETS (public/_redirects: 301 ke beranda)', async () => {
    const off = { ...testEnv(null), BOOKING_DB: d.d1, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
    for (const path of ['/booking/', '/booking', '/booking/aksi']) {
      const res = await worker.fetch(new Request(`${ORIGIN}${path}`), off, ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe('/');
    }
  });
  it('toggle aktif: /booking/ tanpa JWT → 403; /booking-bot.json tidak disajikan ke publik', async () => {
    const on = { ...env(), ASSETS: testEnv(FIXTURE).ASSETS };
    expect((await worker.fetch(new Request(`${ORIGIN}/booking/`), on, ctx)).status).toBe(403);
    expect((await worker.fetch(new Request(`${ORIGIN}/booking-bot.json`), on, ctx)).status).toBe(404);
    // rute lama di bawah /booking/ tidak ditangani bot: diteruskan ke aset (dan _redirects: 301 ke beranda)
    expect((await worker.fetch(new Request(`${ORIGIN}/booking/saya`), on, ctx)).status).toBe(404);
  });
});
