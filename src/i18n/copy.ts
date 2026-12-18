/**
 * Teks antarmuka (bukan konten CMS): objek salinan di src/content/*.ts. Padanan Inggris disimpan datar di
 * src/content/copyEn.json: kunci = "<sumber>.<jalur>" (mis. "branches.labels.book"), nilai kosong = belum diterjemahkan.
 * Daftar kunci yang perlu diisi selalu dihitung dari objek salinan itu sendiri (copyRows), bukan ditulis manual.
 * Tanpa alias `@/` dan tanpa API browser: dipakai juga oleh plugin Vite & tes.
 */
import type { Lang } from './lang';

/** Sumber salinan yang dialihbahasakan di tahap 1 (nama sumber → objek salinannya diberikan pemanggil) */
export const COPY_SOURCE_NAMES = ['site', 'hero', 'about', 'services', 'pricing', 'branches', 'cta', 'showcase'] as const;
export type CopySourceName = (typeof COPY_SOURCE_NAMES)[number];
export type CopySources = Record<CopySourceName, unknown>;
export type CopyOverlay = Record<string, string>;

/**
 * Jalur yang tidak diterjemahkan karena bukan teks bahasa (nama merek, URL, penanda, kunci internal).
 * "*" = satu segmen apa pun. Kecocokan memakai awalan jalur.
 */
const EXEMPT: RegExp[] = [
  /^site\.brandName$/,
  /^site\.logo\./,
  /^site\.footer\.credit\./,
  /^site\.priceRange$/,
  /^site\.seo\.(url|ogImage|locale)$/,
  /^site\.whatsapp\.(number|displayNumber)$/,
  /^site\.(email|siteUrl)$/,
  /^site\.nav\.\d+\.(sectionId|href|desktop)$/,
  /\.(icon|image|src|href|url)$/,
];

const isText = (path: string, value: string) => !EXEMPT.some((r) => r.test(path)) && /\p{L}{3,}/u.test(value.replace(/\{[^}]*\}/g, ''));

type Rec = Record<string, unknown>;

/** Semua string penyusun yang perlu diterjemahkan: [jalur, teks Indonesia], urut seperti isi objek */
export function copyLeaves(sources: Partial<CopySources>): [string, string][] {
  const out: [string, string][] = [];
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      if (isText(path, value)) out.push([path, value]);
    } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}.${i}`));
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value as Rec)) walk(v, `${path}.${k}`);
  };
  for (const name of COPY_SOURCE_NAMES) if (name in sources) walk(sources[name], name);
  return out;
}

/** Salinan objek dengan teks Inggris dari `overlay` (kunci "<sumber>.<jalur>") di bahasa `lang`. Indonesia = tanpa perubahan */
export function localizeCopy<T>(source: CopySourceName, value: T, overlay: CopyOverlay, lang: Lang): T {
  if (lang === 'id') return value;
  const walk = (v: unknown, path: string): unknown => {
    if (typeof v === 'string') {
      const en = overlay[path]?.trim();
      return en && isText(path, v) ? en : v;
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}.${i}`));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Rec).map(([k, x]) => [k, walk(x, `${path}.${k}`)]));
    return v;
  };
  return walk(value, source) as T;
}

/** Kunci overlay yang belum terisi */
export function copyGaps(sources: Partial<CopySources>, overlay: CopyOverlay): [string, string][] {
  return copyLeaves(sources).filter(([path]) => !overlay[path]?.trim());
}

/** Kunci overlay yang tidak lagi punya padanan Indonesia (salah ketik / teks sudah dihapus) */
export function copyOrphans(sources: Partial<CopySources>, overlay: CopyOverlay): string[] {
  const known = new Set(copyLeaves(sources).map(([p]) => p));
  return Object.keys(overlay).filter((k) => !known.has(k));
}
