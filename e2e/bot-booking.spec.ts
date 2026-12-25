import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { E2E_NOW_HEADER } from '../worker/clock';
import { signMeta } from '../worker/bot/signature';
import { test } from './helpers';

/**
 * Bot booking WhatsApp (Worker lokal + D1 lokal, npm run e2e:server; Cloud API TIRUAN di 127.0.0.1:8798, tanpa Meta sungguhan):
 *  - webhook: verifikasi GET, tanda tangan salah 401, percakapan penuh → permintaan Menunggu di /booking/
 *  - admin /booking/: 403 tanpa Access, ramah 360 px & desktop, tanpa skrip; Konfirmasi mengirim balasan (< 24 jam)
 *  - pesan terakhir pelanggan > 24 jam: status berubah, TIDAK ada pesan terkirim, ada peringatan
 *  - saklar mati (build varian "uniform", :8788): tanpa booking-bot.json, tidak di sitemap/llms.txt, _redirects 301 /booking
 * Nilai secret di bawah hanya konstanta uji yang dipasang npm run e2e:server lewat --var (bukan kredensial).
 */
test.skip(!!process.env.E2E_BASE_URL, 'butuh Worker lokal dengan D1 lokal (npm run e2e:server)');

const APP_SECRET = 'e2e-bukan-rahasia';
const VERIFY = 'e2e-verifikasi';
const PHONE_ID = 'e2e-nomor';
const TEAM = 'http://127.0.0.1:8799';
const AUD = 'e2e-statistik';
const UNIFORM_URL = 'http://localhost:8788';
const DAY = 86_400_000;

interface Sent {
  to: string;
  type: string;
  text?: string;
  rows?: { id: string; title: string }[];
  buttons?: { id: string; title: string }[];
}

let cloud: Server | undefined;
let jwks: Server | undefined;
const outbox: Sent[] = [];
let privateKey: CryptoKey;
const kid = `e2e-bot-${Date.now()}`;
const b64url = (d: ArrayBuffer | string) => Buffer.from(typeof d === 'string' ? d : new Uint8Array(d)).toString('base64url');

async function accessJwt() {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid }));
  const body = b64url(JSON.stringify({ aud: [AUD], iss: TEAM, email: 'staf@contoh.id', exp: Math.floor(Date.now() / 1000) + 600 }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

test.describe('bot booking', () => {
  test.beforeAll(async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    privateKey = pair.privateKey;
    const keys = JSON.stringify({ keys: [{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid }] });
    // Access tiruan: spec lain (ulasan) memakai port yang sama; jalankan bergantian (workers: 1)
    jwks = createServer((req, res) => {
      if (req.url === '/cdn-cgi/access/certs') res.writeHead(200, { 'Content-Type': 'application/json' }).end(keys);
      else res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => jwks!.listen(8799, '127.0.0.1', resolve));
    cloud = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const b = JSON.parse(raw || '{}') as { to: string; type: string; text?: { body: string }; interactive?: { type: string; body: { text: string }; action: { sections?: { rows: { id: string; title: string }[] }[]; buttons?: { reply: { id: string; title: string } }[] } } };
        const i = b.interactive;
        outbox.push({
          to: b.to,
          type: i?.type ?? b.type,
          text: b.text?.body ?? i?.body.text,
          rows: i?.action.sections?.flatMap((s) => s.rows),
          buttons: i?.action.buttons?.map((x) => x.reply),
        });
        res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"messages":[{"id":"x"}]}');
      });
    });
    await new Promise<void>((resolve) => cloud!.listen(8798, '127.0.0.1', resolve));
  });
  test.afterAll(async () => {
    await new Promise((resolve) => jwks?.close(resolve));
    await new Promise((resolve) => cloud?.close(resolve));
  });

  const unique = (project: string, tag: string) => ({ wa: `6289${String(Date.now()).slice(-8)}${tag}`, name: `Uji ${project}-${tag}-${String(Date.now()).slice(-5)}` });
  const mine = (wa: string) => outbox.filter((m) => m.to === wa);
  let counter = 0;

  /** Nama profil WhatsApp pengirim di payload (contacts[].profile.name) */
  let profile = '';
  const webhook = (wa: string, body: unknown) => JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: PHONE_ID }, ...(profile ? { contacts: [{ profile: { name: profile }, wa_id: wa }] } : {}), ...(body as object) } }] }] });
  const inbound = (wa: string, message: Record<string, unknown>) => webhook(wa, { messages: [{ id: `wamid.e2e.${Date.now()}.${counter++}`, from: wa, timestamp: '1', ...message }] });

  async function send(request: import('@playwright/test').APIRequestContext, raw: string, at?: number) {
    return request.post('/api/wa-bot', { data: raw, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': await signMeta(raw, APP_SECRET), ...(at ? { [E2E_NOW_HEADER]: String(at) } : {}) } });
  }

  /** Kirim satu masukan pelanggan lalu tunggu balasan bot yang menutup langkah itu (daftar/tombol atau teks) */
  async function say(request: import('@playwright/test').APIRequestContext, wa: string, input: { text?: string; id?: string; raw?: string }, at?: number, last: 'interactive' | 'text' = 'interactive') {
    const before = mine(wa).length;
    const message = input.id
      ? { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: input.id, title: 'x' } } }
      : { type: 'text', text: { body: input.text ?? 'halo' } };
    const res = await send(request, input.raw ?? inbound(wa, message), at);
    expect(res.status()).toBe(200);
    await expect.poll(() => mine(wa).length > before && (last === 'text' ? mine(wa).at(-1)!.type === 'text' : mine(wa).at(-1)!.type !== 'text')).toBe(true);
    return mine(wa).at(-1)!;
  }

  /** Percakapan standar: baris pertama tiap daftar; nama dari profil WhatsApp, kapster "Siapa saja"; sampai Kirim */
  async function book(request: import('@playwright/test').APIRequestContext, wa: string, name: string, at?: number) {
    profile = name;
    await say(request, wa, { text: 'halo' }, at);
    let m = await say(request, wa, { id: 'm:book' }, at);
    let steps = 0;
    while (m.type === 'list' && steps++ < 12) m = await say(request, wa, { id: m.rows![0].id }, at); // cabang → (kategori) → layanan → hari → jam
    // ringkasan: tombol Kirim / Ubah / Batal, nama profil, kapster siapa saja
    expect(m.type).toBe('button');
    expect(m.buttons!.map((b) => b.title)).toEqual(['Kirim', 'Ubah', 'Batal']);
    expect(m.text).toContain(`Nama: ${name}`);
    expect(m.text).toContain('Kapster: Siapa saja');
    return sendOk(request, wa, at);
  }
  async function sendOk(request: import('@playwright/test').APIRequestContext, wa: string, at?: number) {
    const done = await say(request, wa, { raw: inbound(wa, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'ok', title: 'Kirim' } } }) }, at, 'text');
    expect(done.text).toContain('Permintaan booking kamu sudah kami terima');
    expect(done.text).toContain('Catatan uji: toleransi keterlambatan berlaku.');
    return done;
  }

  test('webhook: verifikasi GET benar/salah; POST tanpa/salah tanda tangan → 401', async ({ request }) => {
    const ok = await request.get(`/api/wa-bot?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=777`);
    expect(ok.status()).toBe(200);
    expect(await ok.text()).toBe('777');
    expect((await request.get('/api/wa-bot?hub.mode=subscribe&hub.verify_token=salah&hub.challenge=777')).status()).toBe(403);
    const raw = inbound('628100000000', { type: 'text', text: { body: 'halo' } });
    expect((await request.post('/api/wa-bot', { data: raw, headers: { 'Content-Type': 'application/json' } })).status()).toBe(401);
    expect((await request.post('/api/wa-bot', { data: raw, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': `sha256=${'0'.repeat(64)}` } })).status()).toBe(401);
    expect(mine('628100000000')).toHaveLength(0);
  });

  test('admin /booking/ tanpa JWT Access → 403; tidak di sitemap/llms.txt; konfigurasi bot tidak terbuka', async ({ request }) => {
    expect((await request.get('/booking/')).status()).toBe(403);
    expect((await request.get('/booking/', { headers: { 'Cf-Access-Jwt-Assertion': 'palsu' } })).status()).toBe(403);
    expect((await request.post('/booking/aksi', { form: { id: '1', aksi: 'konfirmasi' } })).status()).toBe(403);
    for (const file of ['/sitemap.xml', '/llms.txt']) expect(await (await request.get(file)).text()).not.toContain('/booking');
    expect((await request.get('/booking-bot.json')).status()).toBe(404);
  });

  test('percakapan penuh → permintaan di /booking/ → Konfirmasi mengirim balasan; sapaan CMS; idempotensi', async ({ request, page }, testInfo) => {
    const { wa, name } = unique(testInfo.project.name, '1');
    profile = name;
    const greeting = await say(request, wa, { text: 'halo' });
    expect(greeting.text).toContain('Halo dari bot uji!');
    // pelanggan baru: pemberitahuan privasi di pesan yang sama (menunggu persetujuan pemilik)
    expect(greeting.text).toContain('Nama dan nomor WhatsApp kamu dipakai untuk memproses booking');
    expect(greeting.text).toContain('/kebijakan-privasi/');
    expect(greeting.rows!.map((r) => r.title)).toEqual(['Booking', 'Harga & layanan', 'Lokasi & jam buka', 'Bicara dengan staf']);
    // pelanggan yang sama sudah menyapa di atas: lanjut booking tanpa pemberitahuan ulang
    await book(request, wa, name);

    // kiriman ulang pesan yang sama tidak menggandakan permintaan
    const dup = inbound(wa, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'ok', title: 'Kirim' } } });
    expect((await send(request, dup)).status()).toBe(200);
    expect((await send(request, dup)).status()).toBe(200);

    await page.setExtraHTTPHeaders({ 'Cf-Access-Jwt-Assertion': await accessJwt() });
    const res = await page.goto('/booking/');
    expect(res?.status()).toBe(200);
    expect(res?.headers()['x-robots-tag']).toBe('noindex, nofollow');
    await expect(page.getByRole('heading', { name: 'Permintaan booking' })).toBeVisible();
    const card = page.locator('[data-request]', { hasText: name });
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('data-status', 'Menunggu');
    await expect(card).toContainText(`+${wa}`);
    // tanpa skrip pihak ketiga & tanpa JavaScript
    expect(await page.locator('script').count()).toBe(0);

    await page.getByRole('link', { name: 'Menunggu', exact: true }).click();
    await expect(page.locator('[data-request]', { hasText: name })).toHaveCount(1);

    const before = mine(wa).length;
    await page.locator('[data-request]', { hasText: name }).getByRole('button', { name: 'Konfirmasi' }).click();
    await expect(page.locator('[data-notice="konfirmasi-terkirim"]')).toBeVisible();
    await expect(page.locator('[data-request]', { hasText: name })).toHaveAttribute('data-status', 'Dikonfirmasi');
    expect(mine(wa)).toHaveLength(before + 1);
    expect(mine(wa).at(-1)!.text).toContain('dikonfirmasi');
    expect(mine(wa).at(-1)!.text).toContain('Sampai jumpa (uji).');
    // tidak bisa diputuskan dua kali
    await expect(page.locator('[data-request]', { hasText: name }).getByRole('button')).toHaveCount(0);
  });

  test('Ubah → Ganti nama & Pilih kapster hanya bila diminta; nama profil kosong → nama ditanya sekali', async ({ request, page }, testInfo) => {
    const { wa, name } = unique(testInfo.project.name, '4');
    profile = name;
    await say(request, wa, { text: 'halo' });
    let m = await say(request, wa, { id: 'm:book' });
    let steps = 0;
    while (m.type === 'list' && steps++ < 12) m = await say(request, wa, { id: m.rows![0].id });
    expect(m.type).toBe('button');
    const press = (id: string, kind: 'button_reply' | 'list_reply') =>
      say(request, wa, { raw: inbound(wa, { type: 'interactive', interactive: { type: kind, [kind]: { id, title: 'x' } } }) }, undefined, 'interactive');
    const edit = await press('edit', 'button_reply');
    expect(edit.rows!.map((r) => r.title)).toEqual(expect.arrayContaining(['Ganti nama', 'Ulangi dari awal', 'Kembali']));
    const ask = await say(request, wa, { raw: inbound(wa, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'e:name', title: 'x' } } }) }, undefined, 'text');
    expect(ask.text).toContain('Tulis nama');
    const newName = `${name} Baru`;
    m = await say(request, wa, { text: newName });
    expect(m.text).toContain(`Nama: ${newName}`);
    if (edit.rows!.some((r) => r.title === 'Pilih kapster')) {
      await press('edit', 'button_reply');
      const barbers = await press('e:barber', 'list_reply');
      expect(barbers.rows!.at(-1)!.title).toBe('Siapa saja');
      m = await press(barbers.rows![0].id, 'list_reply');
      expect(m.text).not.toContain('Kapster: Siapa saja');
    }
    await sendOk(request, wa);
    await page.setExtraHTTPHeaders({ 'Cf-Access-Jwt-Assertion': await accessJwt() });
    await page.goto('/booking/');
    await expect(page.locator('[data-request]', { hasText: newName })).toHaveCount(1);
  });

  test('profil WhatsApp tanpa nama: bot menanyakan nama sekali setelah jam, lalu ringkasan', async ({ request }, testInfo) => {
    const { wa } = unique(testInfo.project.name, '5');
    profile = '';
    await say(request, wa, { text: 'halo' });
    let m = await say(request, wa, { id: 'm:book' });
    let steps = 0;
    while (m.type === 'list' && steps++ < 12) m = await say(request, wa, { id: m.rows![0].id }, undefined, m.text?.startsWith('Pilih jam') ? 'text' : 'interactive');
    // setelah memilih jam, tanpa nama profil bot meminta nama (teks)
    expect(m.type).toBe('text');
    expect(m.text).toContain('tulis nama kamu');
    const summary = await say(request, wa, { text: 'Nama Ketik Uji' });
    expect(summary.text).toContain('Nama: Nama Ketik Uji');
  });

  test('batas 3 permintaan Menunggu per nomor: permintaan ke-4 dibalas sopan dan tidak masuk daftar', async ({ request, page }, testInfo) => {
    const { wa, name } = unique(testInfo.project.name, '6');
    for (let i = 0; i < 3; i++) await book(request, wa, `${name}-${i}`);
    profile = name;
    const before = mine(wa).length;
    const res = await send(request, inbound(wa, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'm:book', title: 'x' } } }));
    expect(res.status()).toBe(200);
    await expect.poll(() => mine(wa).length).toBeGreaterThan(before);
    await expect.poll(() => mine(wa).slice(before).some((m) => m.text?.includes('menunggu konfirmasi staf'))).toBe(true);
    expect(mine(wa).slice(before).some((m) => m.text?.includes('Mau booking di cabang mana?'))).toBe(false);
    await page.setExtraHTTPHeaders({ 'Cf-Access-Jwt-Assertion': await accessJwt() });
    await page.goto('/booking/');
    await expect(page.locator('[data-request]', { hasText: wa })).toHaveCount(3);
  });

  test('pesan terakhir pelanggan > 24 jam: status berubah, tidak ada pesan terkirim, peringatan jelas', async ({ request, page }, testInfo) => {
    const { wa, name } = unique(testInfo.project.name, '2');
    await book(request, wa, name, Date.now() - 2 * DAY);
    await page.setExtraHTTPHeaders({ 'Cf-Access-Jwt-Assertion': await accessJwt() });
    await page.goto('/booking/');
    const before = mine(wa).length;
    await page.locator('[data-request]', { hasText: name }).getByRole('button', { name: 'Tolak' }).click();
    const notice = page.locator('[data-notice="luar-jendela"]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('TIDAK dikirim');
    await expect(notice).toContainText('24 jam');
    await expect(page.locator('[data-request]', { hasText: name })).toHaveAttribute('data-status', 'Ditolak');
    expect(mine(wa)).toHaveLength(before);
  });

  test('ramah HP & desktop: tanpa scroll horizontal, tombol ≥ 44 px, filter cabang & status', async ({ request, page }, testInfo) => {
    const { wa, name } = unique(testInfo.project.name, '3');
    await book(request, wa, name);
    await page.setExtraHTTPHeaders({ 'Cf-Access-Jwt-Assertion': await accessJwt() });
    await page.goto('/booking/');
    await expect(page.locator('[data-request]', { hasText: name })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    for (const button of await page.locator('[data-request] button').all()) {
      const box = await button.boundingBox();
      if (box) expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const branchLinks = page.getByRole('navigation', { name: 'Filter cabang' }).getByRole('link');
    expect(await branchLinks.count()).toBeGreaterThanOrEqual(3);
    await page.getByRole('navigation', { name: 'Filter cabang' }).getByRole('link', { name: 'Cibubur' }).click();
    await expect(page.locator('[data-request]', { hasText: name })).toHaveCount(0);
    await page.getByRole('navigation', { name: 'Filter cabang' }).getByRole('link', { name: 'Bogor Bantarjati' }).click();
    await expect(page.locator('[data-request]', { hasText: name })).toHaveCount(1);
  });
});

test.describe('bot booking: saklar mati (build varian "uniform")', () => {
  test('tanpa booking-bot.json; tidak di sitemap/llms.txt; _redirects mengalihkan /booking ke beranda', async ({ request }) => {
    // vite preview tidak menjalankan Worker/_redirects: berkas hasil build dibaca langsung (301 sungguhan diuji di Worker: tests/bot-admin.test.ts)
    expect(existsSync('dist-e2e-uniform/booking-bot.json')).toBe(false);
    expect(existsSync('dist-e2e-uniform/booking')).toBe(false);
    const redirects = readFileSync('dist-e2e-uniform/_redirects', 'utf8');
    expect(redirects).toContain('/booking     /   301');
    expect(redirects).toContain('/booking/*   /   301');
    for (const file of ['/sitemap.xml', '/llms.txt']) expect(await (await request.get(`${UNIFORM_URL}${file}`)).text()).not.toContain('/booking');
  });
});
