/**
 * Bot booking WhatsApp di sisi build & konfigurasi: toggle default mati (tanpa berkas konfigurasi, tanpa jejak di
 * sitemap/llms.txt), isi booking-bot.json diambil dari konten situs, skema pengaturan, wrangler.jsonc, dan tidak ada rahasia di repo.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bookingBotConfig, llmsTxt, sitemap } from '../scripts/vite-content-plugin';
import { settingsSchema } from '../src/content/schema';
import { contentFixture, rawFixture } from './helpers/contentFixture';

const on = (over: Record<string, unknown> = {}) => {
  const base = contentFixture();
  return { ...base, settings: { ...base.settings, bookingBot: { ...base.settings.bookingBot, enabled: true, ...over } } };
};

describe('toggle bookingBot.enabled', () => {
  it('bawaan skema = mati, retensi 90 hari; settings.json asli juga mati', () => {
    const parsed = settingsSchema.parse(structuredClone(rawFixture.settings));
    expect(parsed.bookingBot).toMatchObject({ enabled: false, retensiHari: 90 });
    const real = JSON.parse(readFileSync('src/content/settings.json', 'utf8')) as { bookingBot: { enabled: boolean } };
    expect(real.bookingBot.enabled).toBe(false);
    expect(settingsSchema.safeParse(real).success).toBe(true);
  });

  it('mati → tidak ada konfigurasi (berkas tidak dibuat); sitemap & llms.txt tanpa /booking', () => {
    const bundle = contentFixture();
    expect(bookingBotConfig(bundle)).toBeNull();
    expect(sitemap(bundle)).not.toContain('booking');
    expect(llmsTxt(bundle, [], [], [], Date.UTC(2026, 11, 28))).not.toMatch(/\/booking|booking-bot/);
  });

  it('aktif: halaman admin tetap tidak masuk sitemap/llms.txt', () => {
    const bundle = on();
    expect(sitemap(bundle)).not.toContain('/booking');
    expect(llmsTxt(bundle, [], [], [], Date.UTC(2026, 11, 28))).not.toContain('/booking');
  });
});

describe('isi dist/booking-bot.json (dari konten situs, bukan ditulis ulang di kode)', () => {
  it('cabang Aktif, layanan & harga, kapster, jam buka, teks CMS', () => {
    const base = on({ greetingMessage: 'Sapa uji', receivedMessage: 'Terima uji', retensiHari: 30 });
    base.branches = base.branches.map((b, i) => (i === 1 ? { ...b, status: 'Tutup Sementara' as const } : b));
    const cfg = bookingBotConfig(base)!;
    expect(cfg.branches.map((b) => b.slug)).toEqual(['bogor-bantarjati']);
    expect(cfg.branches[0]).toMatchObject({ name: 'Bogor Bantarjati', whatsapp: '6281100000101', timezone: 'Asia/Jakarta' });
    expect(cfg.branches[0].hours[0]).toEqual({ day: 'Senin', open: '09:00', close: '21:00', closed: false });
    expect(cfg.services.map((s) => [s.name, s.price, s.priceFrom])).toEqual([['Haircut Uji', 100000, false], ['Coloring Uji', 400000, true]]);
    expect(cfg).toMatchObject({ greeting: 'Sapa uji', received: 'Terima uji', retentionDays: 30, siteName: 'Cutless Uji', privacyUrl: 'https://cutlesshairstudio.com/kebijakan-privasi/' });
  });

  it('layanan nonaktif tidak ikut; harga khusus cabang & ketersediaan terbawa; pengumuman Tutup/Jam Khusus aktif saja', () => {
    const base = on();
    base.pricing = [
      { ...base.pricing[0], branchPrices: [{ branchSlug: 'cibubur', price: 120000 }], branchSlugs: ['cibubur'] },
      { ...base.pricing[1], isActive: false },
    ];
    base.announcements = [
      { message: 'Libur', type: 'Tutup', startDate: '2026-12-30', endDate: '2026-12-30', branchSlugs: ['cibubur'], isActive: true },
      { message: 'Info saja', type: 'Info', startDate: '', endDate: '', branchSlugs: [], isActive: true },
      { message: 'Mati', type: 'Tutup', startDate: '', endDate: '', branchSlugs: [], isActive: false },
    ];
    const cfg = bookingBotConfig(base)!;
    expect(cfg.services).toHaveLength(1);
    expect(cfg.services[0]).toMatchObject({ branchSlugs: ['cibubur'], branchPrices: { cibubur: 120000 } });
    expect(cfg.notices).toEqual([{ type: 'Tutup', message: 'Libur', start: '2026-12-30', end: '2026-12-30', branchSlugs: ['cibubur'] }]);
  });
});

describe('skema pengaturan bookingBot', () => {
  const parse = (bookingBot: unknown) => settingsSchema.safeParse({ ...rawFixture.settings, bookingBot });
  it('retensi 1–365 bilangan bulat; teks dibatasi', () => {
    expect(parse({ enabled: true, retensiHari: 1 }).success).toBe(true);
    expect(parse({ retensiHari: 0 }).success).toBe(false);
    expect(parse({ retensiHari: 366 }).success).toBe(false);
    expect(parse({ retensiHari: 1.5 }).success).toBe(false);
    expect(parse({ receivedMessage: 'x'.repeat(501) }).success).toBe(false);
    expect(parse({ greetingMessage: 'x'.repeat(301) }).success).toBe(false);
  });
});

describe('wrangler.jsonc & rahasia', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')) as {
    vars: Record<string, unknown>;
    d1_databases: { binding: string; database_name: string; database_id: string; migrations_dir?: string }[];
    assets: { run_worker_first: string[] };
    env: { staging: { vars: Record<string, unknown>; assets: { run_worker_first: string[] }; d1_databases: { binding: string; database_name: string; database_id: string; migrations_dir?: string }[] } };
  };

  it('/api/wa-bot dan /booking* dijalankan Worker di produksi & staging', () => {
    const covers = (rules: string[], path: string) => rules.some((r) => r === path || (r.endsWith('*') && path.startsWith(r.slice(0, -1))));
    for (const rules of [config.assets.run_worker_first, config.env.staging.assets.run_worker_first]) {
      expect(covers(rules, '/api/wa-bot')).toBe(true);
      expect(covers(rules, '/booking/')).toBe(true);
    }
  });

  it('rahasia WA_* TIDAK ada di vars wrangler.jsonc (hanya lewat wrangler secret); satu-satunya WA_* adalah WA_GRAPH_VERSION; WA_API_BASE hanya uji e2e', () => {
    for (const vars of [config.vars, config.env.staging.vars]) {
      expect(Object.keys(vars).filter((k) => k.startsWith('WA_'))).toEqual(['WA_GRAPH_VERSION']);
      expect(vars.WA_GRAPH_VERSION).toMatch(/^v\d+\.\d+$/);
    }
    const scripts = (JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts;
    expect(Object.entries(scripts).filter(([, cmd]) => cmd.includes('WA_API_BASE')).map(([n]) => n)).toEqual(['e2e:server']);
  });

  it('database D1 bot terpisah: BOOKING_DB cutless-booking (produksi) & cutless-booking-staging, ID asli (bukan placeholder), migrasi di migrations-booking', () => {
    const prod = config.d1_databases.find((d) => d.binding === 'BOOKING_DB');
    const staging = config.env.staging.d1_databases.find((d) => d.binding === 'BOOKING_DB');
    expect(prod).toMatchObject({ database_name: 'cutless-booking', database_id: '19d33487-85a6-4e23-9405-ecb71b7cecf1', migrations_dir: 'migrations-booking' });
    expect(staging).toMatchObject({ database_name: 'cutless-booking-staging', database_id: '7b875b2f-61c0-4e92-b986-cf07f0dee9b5', migrations_dir: 'migrations-booking' });
    // bukan database statistik klik / ulasan
    const all = [...config.d1_databases, ...config.env.staging.d1_databases];
    // tidak ada placeholder tersisa: semua database_id berupa UUID, dan ID bot tidak dipakai database lain
    for (const d of all) expect(d.database_id, `${d.binding} ${d.database_name}`).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(readFileSync('wrangler.jsonc', 'utf8')).not.toContain('ISI-DATABASE-ID');
    expect(all.filter((d) => d.database_id === prod!.database_id).map((d) => d.binding)).toEqual(['BOOKING_DB']);
    expect(all.filter((d) => d.database_id === staging!.database_id).map((d) => d.binding)).toEqual(['BOOKING_DB']);
    expect(readdirSync('migrations-booking')).toEqual(['0001_bot_booking.sql']);
    const sql = readFileSync('migrations-booking/0001_bot_booking.sql', 'utf8');
    expect(sql).toContain('booking_requests');
    // tabel bot tidak ikut di database statistik klik
    for (const f of readdirSync('migrations')) expect(readFileSync(`migrations/${f}`, 'utf8')).not.toMatch(/booking_requests|bot_sessions|bot_messages/);
    // e2e: migrasi lokal BOOKING_DB dijalankan
    expect((JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts['e2e:db']).toContain('migrations apply BOOKING_DB');
  });

  it('.dev.vars.example memuat 4 nama variabel tanpa nilai; berkas rahasia (.dev.vars) di-ignore git', () => {
    const lines = readFileSync('.dev.vars.example', 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
    expect(lines).toEqual(['WA_ACCESS_TOKEN=', 'WA_APP_SECRET=', 'WA_VERIFY_TOKEN=', 'WA_PHONE_NUMBER_ID=']);
    expect(execFileSync('git', ['check-ignore', '.dev.vars']).toString().trim()).toBe('.dev.vars');
  });

  it('kode & dokumen bot tidak memuat nilai rahasia (token Meta berawalan EAA…, atau WA_*= berisi nilai)', () => {
    const walk = (path: string): string[] => (statSync(path).isDirectory() ? readdirSync(path).flatMap((f) => walk(`${path}/${f}`)) : [path]);
    const files = ['worker', 'tests', 'e2e', 'docs', 'src/content', 'migrations-booking', 'wrangler.jsonc', '.dev.vars.example'].flatMap(walk);
    for (const f of files) {
      if (!/\.(ts|tsx|md|json|jsonc|example|sql)$/.test(f)) continue;
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/\bEAA[A-Za-z0-9]{20,}/);
      expect(text, f).not.toMatch(/^\s*(WA_ACCESS_TOKEN|WA_APP_SECRET|WA_VERIFY_TOKEN)[ \t]*=[ \t]*\S+/m);
    }
  });
});
