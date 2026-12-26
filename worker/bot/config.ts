import { BOT_CONFIG_PATH, type BotConfig } from '../../src/content/bookingBot';
import type { Env } from '../env';

const TTL_MS = 5 * 60_000;
let cached: { at: number; value: BotConfig | null } | undefined;

/**
 * dist/booking-bot.json lewat binding ASSETS (disimpan 5 menit per isolate). null = bot mati (toggle bookingBot.enabled
 * mati → build tidak membuat berkas ini) atau berkas tidak terbaca.
 */
export async function loadBotConfig(env: Env, now = Date.now()): Promise<BotConfig | null> {
  if (cached && now - cached.at < TTL_MS) return cached.value;
  let value: BotConfig | null = null;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(BOT_CONFIG_PATH, 'https://assets.invalid')));
    if (res.ok && (res.headers.get('Content-Type') ?? '').includes('json')) value = (await res.json()) as BotConfig;
  } catch {
    value = null;
  }
  cached = { at: now, value };
  return value;
}

/** Untuk tes: kosongkan cache */
export const resetBotConfigCache = () => {
  cached = undefined;
};
