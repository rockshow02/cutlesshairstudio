import { WA_LIMITS, clip } from '../../src/content/bookingBot';
import type { Env } from '../env';
import type { Out } from './flow';

/**
 * Pengirim pesan WhatsApp Cloud API (POST /{phone-number-id}/messages). Token & ID nomor hanya dari env Worker.
 * `fetcher` bisa diganti di tes (tanpa memanggil Meta); WA_API_BASE hanya untuk Worker uji e2e (--var), tidak ada di wrangler.jsonc.
 */
export const DEFAULT_API_BASE = 'https://graph.facebook.com';
/** Dipakai bila WA_GRAPH_VERSION kosong (wrangler.jsonc vars selalu mengisinya) */
export const DEFAULT_GRAPH_VERSION = 'v26.0';

export function payload(to: string, out: Out): Record<string, unknown> {
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
  if (out.type === 'text') return { ...base, type: 'text', text: { preview_url: false, body: clip(out.body, WA_LIMITS.text) } };
  if (out.type === 'buttons') {
    return {
      ...base,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: clip(out.body, WA_LIMITS.body) },
        action: { buttons: out.buttons.slice(0, WA_LIMITS.maxButtons).map((b) => ({ type: 'reply', reply: { id: b.id, title: clip(b.title, WA_LIMITS.buttonTitle) } })) },
      },
    };
  }
  return {
    ...base,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: clip(out.body, WA_LIMITS.body) },
      action: { button: clip(out.button, WA_LIMITS.listButton), sections: [{ title: 'Pilihan', rows: out.rows.slice(0, WA_LIMITS.maxRows).map((r) => ({ id: r.id, title: clip(r.title, WA_LIMITS.rowTitle), ...(r.description ? { description: clip(r.description, WA_LIMITS.rowDescription) } : {}) })) }] },
    },
  };
}

export interface SendOptions {
  fetcher?: (url: string, init: RequestInit) => Promise<Response>;
}

/** true = Meta menerima. Isi balasan Meta & nomor tidak dicatat ke log. */
export async function sendOut(env: Env, to: string, out: Out, options: SendOptions = {}): Promise<boolean> {
  if (!env.WA_ACCESS_TOKEN || !env.WA_PHONE_NUMBER_ID) return false;
  const fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  try {
    const res = await fetcher(`${env.WA_API_BASE || DEFAULT_API_BASE}/${env.WA_GRAPH_VERSION || DEFAULT_GRAPH_VERSION}/${env.WA_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.WA_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload(to, out)),
    });
    if (!res.ok) console.error('bot: kirim ditolak Meta, status', res.status);
    return res.ok;
  } catch {
    console.error('bot: kirim gagal (jaringan)');
    return false;
  }
}

export async function sendAll(env: Env, to: string, outs: Out[], options: SendOptions = {}): Promise<boolean> {
  let ok = true;
  for (const out of outs) ok = (await sendOut(env, to, out, options)) && ok;
  return ok;
}
