/**
 * Cek kesiapan versi Inggris. Pola sama seperti "Tampilkan testimoni" dengan data kosong: saklar showEnglish aktif tetapi
 * teks wajib versi Inggris masih kosong = masalah "siap tayang" (build produksi strict GAGAL, staging hanya memberi peringatan).
 * Salah ketik di copyEn.json (kunci tanpa padanan, placeholder tidak sama) selalu error, berapa pun statusnya saklar.
 * Relatif-impor saja: dipakai plugin Vite, skrip check:content, dan tes.
 */
import { copyGaps, copyOrphans, copyLeaves, type CopyOverlay, type CopySources } from './copy';
import { EN_FILES, enGaps } from './enContent';

export interface EnIssue {
  file: string;
  where: string;
  message: string;
}

/** Batas panjang meta halaman Inggris (pencarian Google memotong lebih dari ini) */
export const EN_TITLE_MAX = 70;
export const EN_DESCRIPTION_MAX = 160;

const placeholders = (text: string) => [...text.matchAll(/\{[^}]*\}/g)].map((m) => m[0]).sort().join(',');
const sample = (items: string[], n = 4) => `${items.slice(0, n).join('; ')}${items.length > n ? `; … (+${items.length - n})` : ''}`;

/** Isi berkas konten kunci "hero" → "hero.json" dst. */
const FILE_KEYS = Object.keys(EN_FILES).map((f) => f.replace('.json', ''));

export function englishIssues(
  content: Record<string, unknown>,
  overlay: CopyOverlay,
  sources: Partial<CopySources>,
  showEnglish: boolean,
  fill: (template: string) => string = (t) => t,
): { errors: EnIssue[]; launch: EnIssue[] } {
  const errors: EnIssue[] = [];
  const launch: EnIssue[] = [];

  // Kunci overlay tanpa padanan & placeholder yang tidak sama dengan teks Indonesianya
  for (const key of copyOrphans(sources, overlay)) errors.push({ file: 'copyEn.json', where: key, message: 'kunci tidak dikenal (salah ketik, atau teks Indonesianya sudah dihapus); lihat docs/terjemahan-en.md' });
  const idText = new Map(copyLeaves(sources));
  for (const [key, en] of Object.entries(overlay)) {
    const id = idText.get(key);
    if (id !== undefined && en.trim() && placeholders(id) !== placeholders(en)) {
      errors.push({ file: 'copyEn.json', where: key, message: `placeholder harus sama dengan teks Indonesia (${placeholders(id) || 'tanpa placeholder'}), bukan (${placeholders(en) || 'tanpa placeholder'})` });
    }
  }

  // Meta halaman Inggris: title ≤ 70, description ≤ 160 (setelah {brand}/{cities} terisi)
  for (const [key, max] of [['site.seo.title', EN_TITLE_MAX], ['site.seo.description', EN_DESCRIPTION_MAX]] as const) {
    const en = overlay[key]?.trim();
    if (en && fill(en).length > max) errors.push({ file: 'copyEn.json', where: key, message: `${fill(en).length} karakter, maksimal ${max} (setelah {brand} dan {cities} terisi)` });
  }

  if (!showEnglish) return { errors, launch };

  for (const key of FILE_KEYS) {
    const file = `${key}.json`;
    const gaps = enGaps(file, content[key]);
    if (gaps.length) launch.push({ file, where: 'versi Inggris (Tampilkan versi bahasa Inggris aktif)', message: `${gaps.length} teks belum ada versi Inggris: ${sample(gaps.map((g) => `${g.where} (${g.field})`))}` });
  }
  const copy = copyGaps(sources, overlay);
  if (copy.length) launch.push({ file: 'copyEn.json', where: 'teks antarmuka (Tampilkan versi bahasa Inggris aktif)', message: `${copy.length} teks belum diterjemahkan: ${sample(copy.map(([p]) => p))}; daftar lengkap di docs/terjemahan-en.md` });
  return { errors, launch };
}
