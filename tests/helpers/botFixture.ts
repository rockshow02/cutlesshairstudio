import type { BotConfig, BotHour } from '../../src/content/bookingBot';
import { DAY_NAMES } from '../../src/content/bookingBot';
import type { Env } from '../../worker/env';

/** Data uji bot booking (BUKAN isi CMS: konten asli bisa berubah kapan saja). Semua nama & harga di sini fiktif. */
const week = (open: string, close: string, overrides: Record<string, Partial<BotHour>> = {}): BotHour[] =>
  DAY_NAMES.map((day) => ({ day, open, close, closed: false, ...overrides[day] }));

export const service = (i: number, category: string) => ({ name: `Layanan Uji ${i}`, category, price: 50_000 + i * 1_000, priceFrom: i % 4 === 0, branchSlugs: [] as string[], branchPrices: {} as Record<string, number> });

export const FIXTURE: BotConfig = {
  siteName: 'Studio Uji',
  privacyUrl: 'https://situs-uji.example/kebijakan-privasi/',
  greeting: 'Halo dari Studio Uji!',
  received: 'Catatan uji: toleransi 10 menit.',
  confirmed: 'Sampai ketemu.',
  rejected: 'Mohon maaf.',
  retentionDays: 90,
  branches: [
    {
      slug: 'cabang-a',
      name: 'Cabang Uji A',
      address: 'Jl. Uji A No. 1',
      mapsUrl: 'https://maps.example/a',
      whatsapp: '628111000001',
      timezone: 'Asia/Jakarta',
      hours: week('09:00', '21:00', { Minggu: { closed: true } }),
    },
    {
      slug: 'cabang-b',
      name: 'Cabang Uji B',
      address: 'Jl. Uji B No. 2',
      mapsUrl: '',
      whatsapp: '628111000002',
      timezone: 'Asia/Makassar',
      hours: week('10:00', '20:00', { Sabtu: { open: '10:00', close: '16:00' } }),
    },
  ],
  services: [
    ...[1, 2, 3, 4, 5].map((i) => service(i, 'Potong')),
    ...[6, 7, 8, 9].map((i) => service(i, 'Perawatan')),
    ...[10, 11, 12].map((i) => service(i, 'Warna')),
  ],
  barbers: [
    { name: 'Kapster Satu', branchSlug: 'cabang-a' },
    { name: 'Kapster Dua', branchSlug: 'cabang-a' },
    { name: 'Kapster Tiga', branchSlug: 'cabang-b' },
  ],
  notices: [
    { type: 'Tutup', message: 'Tutup uji', start: '2026-12-30', end: '2026-12-30', branchSlugs: ['cabang-b'] },
    { type: 'Jam Khusus', message: 'Jam khusus uji: tutup lebih awal', start: '2026-12-31', end: '2026-12-31', branchSlugs: ['cabang-a'] },
  ],
};

/** Senin 28 Des 2026, 10.00 WIB */
export const NOW = Date.UTC(2026, 11, 28, 3, 0, 0);

export const clone = <T>(v: T): T => structuredClone(v);

/** Env uji: ASSETS menyajikan booking-bot.json bila `config` diberikan, selain itu 404 (toggle mati) */
export function testEnv(config: BotConfig | null, extra: Partial<Env> = {}): Env {
  return {
    ASSETS: {
      fetch: async (req: Request) =>
        new URL(req.url).pathname === '/booking-bot.json' && config
          ? new Response(JSON.stringify(config), { headers: { 'Content-Type': 'application/json' } })
          : new Response('<html>aset</html>', { status: config ? 404 : 301, headers: { Location: '/' } }),
    },
    ...extra,
  };
}
