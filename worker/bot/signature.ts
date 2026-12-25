/**
 * Verifikasi tanda tangan webhook Meta: header X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(app secret, body mentah) hex.
 * Perbandingan lewat crypto.subtle.verify (waktu-konstan). Secret kosong, header tanpa/berformat salah → false.
 */
export const SIGNATURE_HEADER = 'X-Hub-Signature-256';

const HEX = /^[0-9a-f]{64}$/i;

export async function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string): Promise<boolean> {
  if (!appSecret || !header?.startsWith('sha256=')) return false;
  const hex = header.slice('sha256='.length);
  if (!HEX.test(hex)) return false;
  const signature = Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(appSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(rawBody));
}

/** Untuk tes & pemanggil uji: tanda tangan yang benar */
export async function signMeta(rawBody: string, appSecret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(appSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)));
  return `sha256=${[...sig].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Perbandingan string waktu-konstan (token verifikasi GET) lewat HMAC dua sisi */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const key = await crypto.subtle.importKey('raw', crypto.getRandomValues(new Uint8Array(32)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const [x, y] = await Promise.all([crypto.subtle.sign('HMAC', key, new TextEncoder().encode(a)), crypto.subtle.sign('HMAC', key, new TextEncoder().encode(b))]);
  const xa = new Uint8Array(x);
  const ya = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < xa.length; i++) diff |= xa[i] ^ ya[i];
  return diff === 0;
}
