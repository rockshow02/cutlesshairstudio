import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_TTL_MS } from '../src/content/bookingBot';
import { resetBotConfigCache } from '../worker/bot/config';
import { purgeExpired } from '../worker/bot/db';
import { signMeta, verifyMetaSignature } from '../worker/bot/signature';
import { handleBot } from '../worker/bot/webhook';
import { payload } from '../worker/bot/whatsapp';
import type { Env } from '../worker/env';
import { FIXTURE, NOW, testEnv } from './helpers/botFixture';
import { testD1 } from './helpers/d1';

// Nilai uji fiktif (bukan kredensial sungguhan)
const SECRET = 'rahasia-uji-app';
const TOKEN = 'token-akses-uji-xyz';
const VERIFY = 'verifikasi-uji';
const PHONE_ID = '100200300';
const CUSTOMER = '628123456789';
const DAY = 86_400_000;

let d: ReturnType<typeof testD1>;
let sent: { url: string; auth: string; body: Record<string, unknown> }[];
let pending: Promise<unknown>[];
let fail: boolean;

const fetcher = async (url: string, init: RequestInit) => {
  sent.push({ url, auth: (init.headers as Record<string, string>).Authorization, body: JSON.parse(init.body as string) as Record<string, unknown> });
  return new Response('{}', { status: fail ? 500 : 200 });
};
const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p) };
const settle = async () => {
  await Promise.all(pending);
  pending = [];
};
const env = (config = FIXTURE as typeof FIXTURE | null): Env => ({ ...testEnv(config), BOOKING_DB: d.d1, WA_GRAPH_VERSION: 'v26.0', WA_ACCESS_TOKEN: TOKEN, WA_APP_SECRET: SECRET, WA_VERIFY_TOKEN: VERIFY, WA_PHONE_NUMBER_ID: PHONE_ID });

/** Nama profil WhatsApp pengirim di payload (contacts[].profile.name); '' = tanpa kontak */
let profile = 'Budi Uji';
const incoming = (wamid: string, message: Record<string, unknown>, phoneId = PHONE_ID) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: '1', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: phoneId }, ...(profile ? { contacts: [{ profile: { name: profile }, wa_id: CUSTOMER }] } : {}), messages: [{ id: wamid, from: CUSTOMER, timestamp: '1', ...message }] } }] }],
});
const text = (wamid: string, body: string) => incoming(wamid, { type: 'text', text: { body } });
const pick = (wamid: string, id: string, kind: 'list_reply' | 'button_reply' = 'list_reply') => incoming(wamid, { type: 'interactive', interactive: { type: kind, [kind]: { id, title: 'x' } } });

async function post(body: unknown, e: Env = env(), over: { signature?: string | null; raw?: string; now?: number } = {}) {
  const raw = over.raw ?? JSON.stringify(body);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const signature = over.signature === undefined ? await signMeta(raw, SECRET) : over.signature;
  if (signature) headers['X-Hub-Signature-256'] = signature;
  return handleBot(new Request('https://situs-uji.example/api/wa-bot', { method: 'POST', headers, body: raw }), e, ctx, { now: over.now ?? NOW, fetcher });
}
const get = (query: string, e: Env = env()) => handleBot(new Request(`https://situs-uji.example/api/wa-bot?${query}`), e, ctx, { now: NOW, fetcher });
let wamidSeq = 0;
/** Satu pesan per langkah, ditunggu sampai selesai diproses (urutan pesan sama seperti pelanggan sungguhan) */
async function say(body: unknown, e: Env = env()) {
  const res = await post(body, e);
  await settle();
  return res;
}
/** Sapaan, pilihan-pilihan daftar, lalu tombol Kirim */
async function converse(picks: string[], e: Env = env()) {
  await say(text(`c.${wamidSeq++}`, 'halo'), e);
  for (const id of picks) await say(pick(`c.${wamidSeq++}`, id), e);
  await say(pick(`c.${wamidSeq++}`, 'ok', 'button_reply'), e);
}
const count = (table: string) => (d.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

beforeEach(() => {
  d = testD1('migrations-booking');
  sent = [];
  pending = [];
  fail = false;
  profile = 'Budi Uji';
  resetBotConfigCache();
});

describe('verifikasi tanda tangan Meta', () => {
  it('benar → true; salah, tanpa header, format salah, secret kosong → false', async () => {
    const body = '{"a":1}';
    const good = await signMeta(body, SECRET);
    expect(good).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(await verifyMetaSignature(body, good, SECRET)).toBe(true);
    expect(await verifyMetaSignature(body, good, 'secret-lain')).toBe(false);
    expect(await verifyMetaSignature('{"a":2}', good, SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, null, SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, good.replace('sha256=', ''), SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, 'sha256=zzzz', SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, good, '')).toBe(false);
  });
});

describe('GET: verifikasi webhook Meta', () => {
  it('token benar → 200 + hub.challenge persis', async () => {
    const res = await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=12345`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('12345');
  });
  it('token salah / mode salah / token env kosong → 403', async () => {
    expect((await get(`hub.mode=subscribe&hub.verify_token=salah&hub.challenge=1`)).status).toBe(403);
    expect((await get(`hub.mode=unsubscribe&hub.verify_token=${VERIFY}&hub.challenge=1`)).status).toBe(403);
    expect((await get('hub.mode=subscribe&hub.verify_token=&hub.challenge=1', { ...env(), WA_VERIFY_TOKEN: '' })).status).toBe(403);
  });
});

describe('POST: tanda tangan wajib, tanpa efek samping bila salah', () => {
  it.each([
    ['tanpa header', null],
    ['tanda tangan salah', `sha256=${'0'.repeat(64)}`],
    ['format salah', 'bukan-tanda-tangan'],
  ])('%s → 401, tidak ada tulisan D1 dan tidak ada pesan terkirim', async (_n, signature) => {
    const res = await post(text('wamid.1', 'halo'), env(), { signature });
    expect(res.status).toBe(401);
    await settle();
    expect(count('bot_messages') + count('bot_sessions') + count('booking_requests')).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('isi diubah setelah ditandatangani → 401', async () => {
    const signature = await signMeta(JSON.stringify(text('wamid.1', 'halo')), SECRET);
    const res = await post(text('wamid.1', 'halo!'), env(), { signature });
    expect(res.status).toBe(401);
    expect(count('bot_messages')).toBe(0);
  });

  it('app secret belum diisi di env → semua POST ditolak 401', async () => {
    const res = await post(text('wamid.1', 'halo'), { ...env(), WA_APP_SECRET: '' });
    expect(res.status).toBe(401);
  });

  it('JSON rusak tapi bertanda tangan benar → 400; terlalu besar → 413', async () => {
    expect((await post(null, env(), { raw: '{rusak' })).status).toBe(400);
    expect((await post(null, env(), { raw: 'x'.repeat(300 * 1024) })).status).toBe(413);
  });
});

describe('POST: pemrosesan', () => {
  it('balas 200 dulu; pemrosesan lewat waitUntil; sapaan + menu terkirim ke nomor pengirim dengan token dari env', async () => {
    const res = await post(text('wamid.1', 'halo'));
    expect(res.status).toBe(200);
    expect(pending).toHaveLength(1); // pemrosesan didaftarkan ke ctx.waitUntil, bukan ditunggu sebelum membalas
    await settle();
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe(`https://graph.facebook.com/v26.0/${PHONE_ID}/messages`);
    expect(sent[0].auth).toBe(`Bearer ${TOKEN}`);
    expect(sent[0].body).toMatchObject({ messaging_product: 'whatsapp', to: CUSTOMER, type: 'interactive' });
    expect(JSON.stringify(sent[0].body)).not.toContain(TOKEN);
    expect(JSON.stringify(sent[0].body)).not.toContain(SECRET);
  });

  it('idempotensi: wamid yang sama dikirim ulang Meta → tidak diproses dua kali', async () => {
    await post(text('wamid.1', 'halo'));
    await settle();
    await post(text('wamid.1', 'halo'));
    await post(text('wamid.1', 'halo'));
    await settle();
    expect(sent).toHaveLength(1);
    expect(count('bot_messages')).toBe(1);
    // satu pilihan yang dikirim ulang tidak memajukan percakapan dua kali
    await post(pick('wamid.2', 'm:book'));
    await settle();
    const after = sent.length;
    await post(pick('wamid.2', 'm:book'));
    await settle();
    expect(sent).toHaveLength(after);
  });

  it('percakapan penuh lewat webhook → satu permintaan Menunggu di D1 + balasan diterima; nomor & nama tersimpan', async () => {
    await converse(['m:book', 'b:cabang-a', 'c:0', 's:0', 'd:2026-12-29', 't:0900-1030']);
    const rows = d.db.prepare('SELECT * FROM booking_requests').all() as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    // nama dari profil WhatsApp (contacts[].profile.name), kapster = siapa saja, tanpa langkah nama/kapster
    expect(rows[0]).toMatchObject({ branch_slug: 'cabang-a', service: 'Layanan Uji 1', barber: '', day: '2026-12-29', time: '09.00–10.30', name: 'Budi Uji', wa_id: CUSTOMER, status: 'Menunggu', created_at: NOW });
    const final = sent[sent.length - 1].body as { text: { body: string } };
    expect(final.text.body).toContain('Permintaan booking kamu sudah kami terima');
    expect(final.text.body).toContain('Catatan uji: toleransi 10 menit.');
  });

  it('sesi kedaluwarsa setelah 30 menit tanpa balasan → mulai lagi dari sapaan + menu', async () => {
    await post(text('w.1', 'halo'), env(), { now: NOW });
    await post(pick('w.2', 'm:book'), env(), { now: NOW + 1_000 });
    await settle();
    expect((d.db.prepare('SELECT step FROM bot_sessions').get() as { step: string }).step).toBe('branch');
    // tepat di batas: masih berlaku
    await post(pick('w.3', 'b:cabang-a'), env(), { now: NOW + 1_000 + SESSION_TTL_MS });
    await settle();
    expect((d.db.prepare('SELECT step FROM bot_sessions').get() as { step: string }).step).toBe('category');
    // lewat 30 menit: sesi dianggap baru
    sent = [];
    await post(pick('w.4', 'c:0'), env(), { now: NOW + 1_000 + 2 * SESSION_TTL_MS + 5 });
    await settle();
    expect((d.db.prepare('SELECT step FROM bot_sessions').get() as { step: string }).step).toBe('menu');
    expect(JSON.stringify(sent[0].body)).toContain('Halo dari Studio Uji!');
  });

  it('pesan untuk nomor lain (phone_number_id berbeda) dan jenis non-teks diabaikan / dianggap teks kosong', async () => {
    await post(text('w.1', 'halo'));
    await post({ ...text('w.9', 'halo'), entry: [{ changes: [{ value: { metadata: { phone_number_id: 'lain' }, messages: [{ id: 'w.9', from: CUSTOMER, type: 'text', text: { body: 'x' } }] } }] }] });
    await settle();
    expect(count('bot_messages')).toBe(1);
    await post(incoming('w.img', { type: 'image', image: { id: 'm1' } }));
    await settle();
    expect(count('bot_messages')).toBe(2);
  });

  it('webhook status (tanpa pesan) → 200 tanpa efek', async () => {
    const res = await post({ entry: [{ changes: [{ value: { metadata: { phone_number_id: PHONE_ID }, statuses: [{ id: 'x', status: 'delivered' }] } }] }] });
    expect(res.status).toBe(200);
    await settle();
    expect(count('bot_messages')).toBe(0);
  });

  it('kirim ke Meta gagal (500): pesan tetap diklaim, tidak ada token/nomor di log', async () => {
    fail = true;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await post(text('w.1', 'halo'));
    await settle();
    const logged = JSON.stringify(spy.mock.calls);
    spy.mockRestore();
    expect(logged).toContain('500');
    for (const secret of [TOKEN, SECRET, VERIFY, CUSTOMER]) expect(logged).not.toContain(secret);
  });
});

describe('nama profil, batas per nomor, pemberitahuan privasi (lewat webhook)', () => {
  const seedPending = (n: number, status = 'Menunggu') => {
    for (let i = 0; i < n; i++) d.db.prepare("INSERT INTO booking_requests (branch_slug, branch_name, service, barber, day, time, name, wa_id, status, created_at) VALUES ('cabang-a','A','S','','2026-12-29','09.00','N',?,?,?)").run(CUSTOMER, status, NOW - 1000 - i);
  };
  const lastText = () => JSON.stringify(sent.at(-1)!.body);

  it('nama profil WhatsApp dipakai & tampil di ringkasan, tanpa langkah nama; profil kosong → nama ditanya', async () => {
    await say(text('p.1', 'halo'));
    for (const [i, id] of ['m:book', 'b:cabang-a', 'c:0', 's:0', 'd:2026-12-29', 't:0900-1030'].entries()) await say(pick(`p.${i + 2}`, id));
    expect(lastText()).toContain('Nama: Budi Uji');
    expect(sent.at(-1)!.body.type).toBe('interactive');
    // profil kosong: setelah jam, bot menanyakan nama (teks), lalu ringkasan
    sent = [];
    profile = '';
    d.db.prepare('DELETE FROM bot_sessions').run();
    await say(pick('q.1', 'm:book'));
    for (const [i, id] of ['b:cabang-a', 'c:0', 's:0', 'd:2026-12-29', 't:0900-1030'].entries()) await say(pick(`q.${i + 2}`, id));
    expect(sent.at(-1)!.body.type).toBe('text');
    expect(lastText()).toContain('tulis nama kamu');
    await say(text('q.9', 'Nama Ketik'));
    expect(lastText()).toContain('Nama: Nama Ketik');
  });

  it('Ganti nama & Pilih kapster hanya bila diminta, lalu Kirim memakai pilihan itu', async () => {
    await say(text('g.1', 'halo'));
    for (const [i, id] of ['m:book', 'b:cabang-a', 'c:0', 's:0', 'd:2026-12-29', 't:0900-1030', 'edit', 'e:name'].entries()) await say(pick(`g.${i + 2}`, id, id === 'edit' ? 'button_reply' : 'list_reply'));
    await say(text('g.20', 'Nama Pilihan'));
    await say(pick('g.21', 'edit', 'button_reply'));
    await say(pick('g.22', 'e:barber'));
    await say(pick('g.23', 'k:0'));
    await say(pick('g.24', 'ok', 'button_reply'));
    expect(d.db.prepare('SELECT name, barber FROM booking_requests').get()).toMatchObject({ name: 'Nama Pilihan', barber: 'Kapster Satu' });
  });

  it('batas 3 Menunggu per nomor: booking ke-4 dibalas sopan, tidak ada permintaan baru; yang sudah diputuskan tidak dihitung', async () => {
    seedPending(3);
    await say(text('l.1', 'halo'));
    sent = [];
    await say(pick('l.2', 'm:book'));
    // pesan sopan + tautan staf + menu; tidak masuk ke pilihan cabang
    expect(JSON.stringify(sent.map((m) => m.body))).toContain('menunggu konfirmasi staf');
    expect(JSON.stringify(sent.map((m) => m.body))).not.toContain('Mau booking di cabang mana?');
    expect(count('booking_requests')).toBe(3);
    // 2 Menunggu + 5 Dikonfirmasi: masih boleh booking
    d.db.prepare('DELETE FROM booking_requests').run();
    seedPending(2);
    seedPending(5, 'Dikonfirmasi');
    sent = [];
    await say(pick('l.3', 'm:book'));
    expect(lastText()).toContain('Mau booking di cabang mana?');
  });

  it('pemberitahuan privasi hanya di pesan pertama pelanggan baru (satu pesan, bukan tambahan), memuat tautan Kebijakan Privasi', async () => {
    await say(text('v.1', 'halo'));
    expect(sent).toHaveLength(1);
    expect(lastText()).toContain('Nama dan nomor WhatsApp kamu dipakai untuk memproses booking');
    expect(lastText()).toContain('https://situs-uji.example/kebijakan-privasi/');
    sent = [];
    await say(text('v.2', 'halo lagi'));
    expect(lastText()).not.toContain('Kebijakan Privasi');
    // sesi kedaluwarsa tetapi nomor sudah pernah tercatat: tanpa pemberitahuan ulang
    sent = [];
    const res = await post(text('v.3', 'halo'), env(), { now: NOW + 3 * SESSION_TTL_MS });
    expect(res.status).toBe(200);
    await settle();
    expect(lastText()).toContain('Halo dari Studio Uji!');
    expect(lastText()).not.toContain('Kebijakan Privasi');
  });

  it('versi Graph API dari WA_GRAPH_VERSION (kosong → bawaan kode v26.0) dan basis alamat dari WA_API_BASE', async () => {
    await say(text('x.1', 'halo'), { ...env(), WA_GRAPH_VERSION: 'v99.1' });
    expect(sent.at(-1)!.url).toBe(`https://graph.facebook.com/v99.1/${PHONE_ID}/messages`);
    await say(text('x.2', 'halo'), { ...env(), WA_GRAPH_VERSION: '', WA_API_BASE: 'http://127.0.0.1:9' });
    expect(sent.at(-1)!.url).toBe(`http://127.0.0.1:9/v26.0/${PHONE_ID}/messages`);
  });
});

describe('toggle mati (tanpa dist/booking-bot.json)', () => {
  it('GET & POST → 200 tanpa berbuat apa-apa, bahkan tanpa tanda tangan', async () => {
    const off = env(null);
    expect((await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=9`, off)).status).toBe(200);
    expect(await (await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=9`, off)).text()).toBe('ok');
    const res = await post(text('w.1', 'halo'), off, { signature: null });
    expect(res.status).toBe(200);
    await settle();
    expect(sent).toHaveLength(0);
    expect(count('bot_messages') + count('bot_sessions') + count('booking_requests')).toBe(0);
  });
});

describe('payload Cloud API', () => {
  it('tombol & daftar sesuai bentuk API; terpotong ke batas karakter', () => {
    const list = payload(CUSTOMER, { type: 'list', body: 'x'.repeat(2000), button: 'Tombol yang terlalu panjang sekali', rows: [{ id: 'a', title: 'J'.repeat(40), description: 'D'.repeat(100) }] }) as { interactive: { type: string; body: { text: string }; action: { button: string; sections: { rows: { title: string; description: string }[] }[] } } };
    expect(list.interactive.type).toBe('list');
    expect(list.interactive.body.text.length).toBe(1024);
    expect(list.interactive.action.button.length).toBeLessThanOrEqual(20);
    expect(list.interactive.action.sections[0].rows[0].title.length).toBe(24);
    expect(list.interactive.action.sections[0].rows[0].description.length).toBe(72);
    const buttons = payload(CUSTOMER, { type: 'buttons', body: 'b', buttons: [1, 2, 3, 4].map((i) => ({ id: `i${i}`, title: 'Judul tombol panjang sekali' })) }) as { interactive: { action: { buttons: { reply: { title: string } }[] } } };
    expect(buttons.interactive.action.buttons).toHaveLength(3);
    expect(buttons.interactive.action.buttons[0].reply.title.length).toBeLessThanOrEqual(20);
  });
});

describe('retensi data pribadi', () => {
  const seedRequest = (createdAt: number, waId = CUSTOMER) =>
    d.db.prepare("INSERT INTO booking_requests (branch_slug, branch_name, service, barber, day, time, name, wa_id, status, created_at) VALUES ('cabang-a','A','S','','2026-12-29','09.00','N',?,'Menunggu',?)").run(waId, createdAt);

  it('purgeExpired menghapus permintaan & sesi lebih tua dari retensi (nomor & nama ikut hilang), menyisakan yang baru', async () => {
    seedRequest(NOW - 91 * DAY, '628000000001');
    seedRequest(NOW - 89 * DAY, '628000000002');
    d.db.prepare("INSERT INTO bot_sessions (wa_id, step, draft, page, updated_at, last_inbound_at) VALUES ('628000000001','menu','{}',0,?,?)").run(NOW - 91 * DAY, NOW - 91 * DAY);
    d.db.prepare("INSERT INTO bot_sessions (wa_id, step, draft, page, updated_at, last_inbound_at) VALUES ('628000000002','menu','{}',0,?,?)").run(NOW - DAY, NOW - DAY);
    d.db.prepare("INSERT INTO bot_messages (wamid, received_at) VALUES ('lama', ?), ('baru', ?)").run(NOW - 9 * DAY, NOW - DAY);
    expect(await purgeExpired(d.d1, 90, NOW)).toBe(1);
    expect((d.db.prepare('SELECT wa_id FROM booking_requests').all() as { wa_id: string }[]).map((r) => r.wa_id)).toEqual(['628000000002']);
    expect((d.db.prepare('SELECT wa_id FROM bot_sessions').all() as { wa_id: string }[]).map((r) => r.wa_id)).toEqual(['628000000002']);
    expect((d.db.prepare('SELECT wamid FROM bot_messages').all() as { wamid: string }[]).map((r) => r.wamid)).toEqual(['baru']);
  });

  it('retensi mengikuti retensiHari (7 hari): 8 hari lalu terhapus, 6 hari lalu tetap', async () => {
    seedRequest(NOW - 8 * DAY, '628000000001');
    seedRequest(NOW - 6 * DAY, '628000000002');
    await purgeExpired(d.d1, 7, NOW);
    expect(count('booking_requests')).toBe(1);
  });

  it('penghapusan saat tulis: permintaan baru menghapus yang lewat retensi (retensiHari dari konfigurasi)', async () => {
    seedRequest(NOW - 40 * DAY, '628000000001');
    const cfg = { ...FIXTURE, retentionDays: 30 };
    await converse(['m:book', 'b:cabang-a', 'c:0', 's:0', 'd:2026-12-29', 't:0900-1030'], env(cfg));
    expect((d.db.prepare('SELECT wa_id FROM booking_requests').all() as { wa_id: string }[]).map((r) => r.wa_id)).toEqual([CUSTOMER]);
  });
});
