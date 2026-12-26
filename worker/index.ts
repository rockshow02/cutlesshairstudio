/**
 * Worker situs: file statis dari dist/ (SPA + aset + _headers + _redirects + robots/sitemap), kecuali:
 *   POST /api/klik-wa  hitungan klik tombol WhatsApp → D1 (waClicks.ts)
 *   /statistik/        statistik klik, hanya lewat Cloudflare Access (stats.ts, access.ts)
 *   /ulasan/           antrean balasan ulasan Google, hanya lewat Cloudflare Access (ulasan/page.ts)
 *   POST /api/wa-bot  webhook bot booking WhatsApp (bot/webhook.ts); GET = verifikasi Meta. Toggle mati = 200 tanpa efek
 *   /booking/          permintaan booking dari bot, hanya lewat Cloudflare Access (bot/page.ts); toggle mati = diteruskan ke aset (301 ke beranda)
 *   scheduled          Cron Trigger tiap jam: sinkron ulasan Google (ulasan/sync.ts) + hapus data bot lewat retensi
 * Hanya rute di assets.run_worker_first (wrangler.jsonc) yang sampai ke sini; rute yang tidak dikenal → dist/404.html.
 */
import { BOT_CONFIG_PATH, BOT_ENDPOINT } from '../src/content/bookingBot';
import { REVIEW_CONFIG_PATH } from '../src/content/reviewReplies';
import { WA_CLICK_ENDPOINT } from '../src/content/waClicks';
import { loadBotConfig } from './bot/config';
import { purgeExpired } from './bot/db';
import { handleBooking } from './bot/page';
import { handleBot } from './bot/webhook';
import type { Env } from './env';
import { handleStats } from './stats';
import { loadReviewConfig } from './ulasan/config';
import { createGbpClient } from './ulasan/gbp';
import { handleReviews } from './ulasan/page';
import { runReviewSync } from './ulasan/sync';
import { handleWaClick } from './waClicks';

/** Cron per jam. Tanpa klien (secret OAuth belum diisi) atau tanpa konfigurasi build = tidak berbuat apa-apa. */
export async function runScheduled(env: Env, now = Date.now()): Promise<void> {
  // Retensi data pribadi bot booking (hanya bila bot aktif)
  try {
    const bot = env.BOOKING_DB ? await loadBotConfig(env, now) : null;
    if (bot && env.BOOKING_DB) await purgeExpired(env.BOOKING_DB, bot.retentionDays, now);
  } catch {
    console.error('bot: penghapusan retensi gagal');
  }
  const client = createGbpClient(env, now);
  const config = await loadReviewConfig(env, now);
  if (!client || !config) return;
  try {
    await runReviewSync(env, { client, config, now });
  } catch (error) {
    console.error('ulasan: sinkron gagal', error instanceof Error ? error.message : 'galat');
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
    const { pathname } = new URL(request.url);
    // Konfigurasi bot hanya dibaca Worker sendiri (lewat env.ASSETS), tidak disajikan ke publik
    if (pathname === BOT_CONFIG_PATH) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    if (pathname === BOT_ENDPOINT) return handleBot(request, env, ctx);
    // Hanya halaman admin bot; rute lama (mis. /booking/saya) tetap diteruskan ke aset → public/_redirects (301 ke beranda)
    if (pathname === '/booking' || pathname === '/booking/' || pathname === '/booking/aksi') {
      // Bot mati (tidak ada dist/booking-bot.json): lewat ke aset → public/_redirects mengalihkan 301 ke beranda
      return (await loadBotConfig(env)) ? handleBooking(request, env) : env.ASSETS.fetch(request);
    }
    if (pathname === WA_CLICK_ENDPOINT) return handleWaClick(request, env);
    if (pathname === '/statistik' || pathname.startsWith('/statistik/')) return handleStats(request, env);
    // Konfigurasi balasan ulasan hanya dibaca Worker sendiri (lewat env.ASSETS), tidak disajikan ke publik
    if (pathname === REVIEW_CONFIG_PATH) return Promise.resolve(new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } }));
    if (pathname === '/ulasan' || pathname.startsWith('/ulasan/')) return handleReviews(request, env);
    return env.ASSETS.fetch(request);
  },
  scheduled(_controller: unknown, env: Env): Promise<void> {
    return runScheduled(env);
  },
};
