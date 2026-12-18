/**
 * Isi docs/terjemahan-en.md: daftar semua teks Indonesia yang perlu padanan Inggris di tahap 1, dihitung dari kode
 * (objek salinan antarmuka + kolom "<nama>En" di data konten), bukan ditulis manual. Dibuat ulang dengan
 * `npm run terjemahan-en`. Kolom Inggris sengaja kosong: teks ditulis dan disetujui pemilik bersama klien.
 * Relatif-impor saja: dipakai skrip, plugin, dan tes.
 */
import { copyLeaves, type CopyOverlay, type CopySources } from './copy';
import { EN_FILES, enRows, type EnRow } from './enContent';
import { EN_DESCRIPTION_MAX, EN_TITLE_MAX } from './enCheck';

const SOURCE_LABEL: Record<string, string> = {
  site: 'Menu, tombol & label umum, footer, SEO (src/content/site.ts)',
  hero: 'Hero: teks bawaan (hero.ts)',
  about: 'Tentang Kami: label statistik (about.ts)',
  services: 'Layanan: judul bagian & tautan (services.ts)',
  pricing: 'Daftar Harga: judul, kategori, label (pricing.ts)',
  branches: 'Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts)',
  cta: 'CTA Penutup: teks bawaan (cta.ts)',
  showcase: 'Kartu Studio: teks bawaan (showcase.ts)',
};

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
const sourceOf = (key: string) => key.split('.')[0];

/** Batas karakter teks antarmuka: hanya meta SEO yang punya batas teknis; selainnya tidak ada */
const copyLimit = (key: string): string => (key === 'site.seo.title' ? `${EN_TITLE_MAX} (setelah {brand} & {cities} terisi)` : key === 'site.seo.description' ? `${EN_DESCRIPTION_MAX} (setelah {brand} & {cities} terisi)` : '–');

export interface TranslationDoc {
  markdown: string;
  /** Jumlah teks antarmuka (copyEn.json) */
  copyCount: number;
  /** Jumlah teks konten CMS per berkas, dan totalnya */
  contentCounts: Record<string, number>;
  contentCount: number;
  total: number;
}

export function buildTranslationDoc(sources: Partial<CopySources>, content: Record<string, unknown>, overlay: CopyOverlay = {}): TranslationDoc {
  const leaves = copyLeaves(sources);
  const rowsByFile = Object.keys(EN_FILES).map((file) => ({ file, rows: enRows(file, content[file.replace('.json', '')]) }));
  const contentCounts = Object.fromEntries(rowsByFile.map(({ file, rows }) => [file, rows.length]));
  const contentCount = rowsByFile.reduce((n, r) => n + r.rows.length, 0);
  const out: string[] = [];
  out.push('# Daftar terjemahan Inggris (tahap 1)', '');
  out.push(
    '> Dibuat otomatis dari kode dengan `npm run terjemahan-en`; jangan diedit manual. Kolom **Inggris** sengaja kosong: teks ditulis dan disetujui pemilik bersama klien, tidak dibuat otomatis.',
    '',
    `**Total ${leaves.length + contentCount} teks**: ${leaves.length} teks antarmuka (diisi di \`src/content/copyEn.json\`) + ${contentCount} teks konten (diisi di Pages CMS, kolom bertanda **[EN]**).`,
    '',
    'Tahap 1 hanya beranda (`/` ↔ `/en/`). Tetap Indonesia: Kabar/Promo, Tips & Trik, Galeri, Testimoni, Produk, Video, Cuci Sepatu, Barber, pengumuman, halaman cabang & layanan, Kebijakan Privasi (lihat panduan admin).',
    '',
  );
  out.push('## A. Teks antarmuka (`src/content/copyEn.json`)', '');
  out.push(
    'Berkas `copyEn.json` berisi pasangan `"<kunci>": "<teks Inggris>"` (JSON). Salin kunci dari kolom pertama. Placeholder seperti `{branch}` atau `{count}` harus persis sama dengan teks Indonesia. Kunci yang salah ketik membuat build gagal.',
    '',
    '| Kunci | Lokasi | Indonesia | Inggris | Batas karakter |',
    '|---|---|---|---|---|',
  );
  for (const [key, id] of leaves) out.push(`| \`${key}\` | ${cell(SOURCE_LABEL[sourceOf(key)] ?? sourceOf(key))} | ${cell(id)} | ${cell(overlay[key] ?? '')} |  ${copyLimit(key)} |`);
  out.push('');
  out.push('## B. Teks konten (Pages CMS, kolom [EN])', '');
  out.push('Isi lewat Pages CMS pada kolom bertanda **[EN]** di sebelah kolom Indonesianya. Hanya item aktif yang dihitung. Daftar (judul per baris, teks berjalan, paragraf) diisi satu isian per baris dengan urutan yang sama.', '');
  for (const { file, rows } of rowsByFile) {
    out.push(`### ${EN_FILES[file].label} (\`${file}\`): ${rows.length} teks`, '');
    if (!rows.length) {
      out.push('_Belum ada teks Indonesia yang perlu diterjemahkan._', '');
      continue;
    }
    out.push('| Lokasi | Indonesia | Inggris | Batas karakter |', '|---|---|---|---|');
    for (const r of rows as EnRow[]) out.push(`| ${cell(r.where)} (kolom \`${r.field}\`) | ${cell(r.id)} | ${cell(r.en)} | ${r.max} |`);
    out.push('');
  }
  return { markdown: `${out.join('\n').trimEnd()}\n`, copyCount: leaves.length, contentCounts, contentCount, total: leaves.length + contentCount };
}
