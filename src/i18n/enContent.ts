/**
 * Padanan Inggris untuk konten Pages CMS: kolom saudara "<nama>En" di file yang sama (mis. hero.json → kickerEn).
 * Kolom Inggris opsional dan dibiarkan kosong sampai teks disetujui pemilik & klien; tidak pernah diisi otomatis.
 * Satu daftar ini dipakai: tampilan Inggris (localizeData), cek siap tayang strict (enGaps), daftar terjemahan
 * (docs/terjemahan-en.md), dan tes keselarasan dengan Zod & .pages.yml.
 * Tanpa alias `@/` dan tanpa API browser: dipakai juga oleh plugin Vite & tes.
 */
import type { Lang } from './lang';

export interface EnText {
  /** Nama kolom Indonesia */
  id: string;
  /** Nama kolom Inggris (saudara di objek yang sama) */
  en: string;
  /** Batas karakter (sama dengan kolom Indonesia) */
  max: number;
  /** Daftar teks (array string) */
  list?: boolean;
}
export interface EnNode {
  texts?: EnText[];
  /** Daftar objek dengan teks Inggris di tiap itemnya */
  items?: { key: string; node: EnNode; label: string }[];
  /** Item dilewati bila nonaktif (isActive false) */
  activeKey?: string;
}
export interface EnFile {
  /** "array" = berkas berisi daftar item */
  root: 'object' | 'array';
  label: string;
  node: EnNode;
}

const text = (id: string, max: number, list = false): EnText => ({ id, en: `${id}En`, max, ...(list ? { list: true } : {}) });

export const EN_FILES: Record<string, EnFile> = {
  'hero.json': {
    root: 'object',
    label: 'Hero',
    node: {
      texts: [text('kicker', 80), text('titleLines', 40, true), text('subtitle', 240), text('primaryCtaLabel', 30), text('secondaryCtaLabel', 30), text('imageAlt', 150), text('marquee', 40, true)],
    },
  },
  'about.json': {
    root: 'object',
    label: 'Tentang Kami',
    node: {
      texts: [text('kicker', 40), text('title', 80), text('paragraphs', 600, true), text('caption', 80)],
      items: [
        { key: 'values', label: 'poin keunggulan', node: { texts: [text('title', 40), text('description', 120)] } },
        { key: 'images', label: 'foto slideshow', node: { texts: [text('alt', 150)] } },
      ],
    },
  },
  'studio.json': { root: 'object', label: 'Kartu Studio', node: { texts: [text('imageAlt', 150), text('taglines', 60, true)] } },
  'cta.json': {
    root: 'object',
    label: 'CTA Penutup',
    node: { texts: [text('kicker', 60), text('title', 60), text('description', 240), text('ctaLabel', 40), text('imageAlt', 150)] },
  },
  'services.json': { root: 'array', label: 'Kartu Layanan', node: { texts: [text('name', 40), text('description', 160)], activeKey: 'isActive' } },
  'pricing.json': { root: 'array', label: 'Daftar Harga', node: { texts: [text('name', 80), text('description', 300)], activeKey: 'isActive' } },
  'faq.json': {
    root: 'object',
    label: 'FAQ',
    node: {
      texts: [text('kicker', 40), text('title', 80)],
      items: [{ key: 'items', label: 'pertanyaan', node: { texts: [text('question', 120), text('answer', 500)], activeKey: 'isActive' } }],
    },
  },
  'settings.json': { root: 'object', label: 'Pengaturan Situs', node: { texts: [text('footerTagline', 160), text('defaultWaMessage', 500)] } },
};

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Satu baris daftar terjemahan: lokasi, teks Indonesia, teks Inggris yang sudah terisi (bisa kosong) */
export interface EnRow {
  file: string;
  /** Lokasi mudah dibaca, mis. "hero.json · titleLines[2]" */
  where: string;
  field: string;
  id: string;
  en: string;
  max: number;
}

/** Terapkan Inggris pada satu objek: teks Inggris yang terisi menggantikan Indonesia (daftar: per indeks) */
function localizeNode(node: EnNode, value: Rec): Rec {
  const out: Rec = { ...value };
  for (const t of node.texts ?? []) {
    const en = value[t.en];
    if (t.list) {
      const ids = Array.isArray(value[t.id]) ? (value[t.id] as unknown[]) : undefined;
      if (ids) out[t.id] = ids.map((v, i) => str(Array.isArray(en) ? en[i] : '') || v);
    } else if (str(en) && str(value[t.id])) out[t.id] = str(en);
  }
  for (const it of node.items ?? []) {
    const list = value[it.key];
    if (Array.isArray(list)) out[it.key] = list.map((row) => (isRec(row) ? localizeNode(it.node, row) : row));
  }
  return out;
}

/** Salinan data konten di bahasa `lang`. Indonesia = data apa adanya (tanpa perubahan apa pun) */
export function localizeFile<T>(file: string, data: T, lang: Lang): T {
  const spec = EN_FILES[file];
  if (lang === 'id' || !spec) return data;
  if (spec.root === 'array') return (Array.isArray(data) ? data.map((row) => (isRec(row) ? localizeNode(spec.node, row) : row)) : data) as T;
  return (isRec(data) ? localizeNode(spec.node, data) : data) as T;
}

/** Semua teks yang perlu versi Inggris di satu objek (hanya yang teks Indonesianya terisi dan itemnya aktif) */
function collectNode(file: string, node: EnNode, value: Rec, where: string, rows: EnRow[]) {
  if (node.activeKey && value[node.activeKey] === false) return;
  for (const t of node.texts ?? []) {
    const idValue = value[t.id];
    const enValue = value[t.en];
    if (t.list) {
      if (!Array.isArray(idValue)) continue;
      idValue.forEach((v, i) => {
        if (str(v)) rows.push({ file, where: `${where}${t.id}[${i + 1}]`, field: t.en, id: str(v), en: str(Array.isArray(enValue) ? enValue[i] : ''), max: t.max });
      });
    } else if (str(idValue)) {
      rows.push({ file, where: `${where}${t.id}`, field: t.en, id: str(idValue), en: str(enValue), max: t.max });
    }
  }
  for (const it of node.items ?? []) {
    const list = value[it.key];
    if (Array.isArray(list)) list.forEach((row, i) => isRec(row) && collectNode(file, it.node, row, `${where}${it.key}[${i + 1}].`, rows));
  }
}

/** Daftar teks Indonesia → padanan Inggris dari satu file konten (urut seperti isi file) */
export function enRows(file: string, data: unknown): EnRow[] {
  const spec = EN_FILES[file];
  const rows: EnRow[] = [];
  if (!spec) return rows;
  if (spec.root === 'array') {
    if (Array.isArray(data)) data.forEach((row, i) => isRec(row) && collectNode(file, spec.node, row, `#${i + 1} ${str(row.name) ? `(${str(row.name)}) ` : ''}`, rows));
  } else if (isRec(data)) collectNode(file, spec.node, data, '', rows);
  return rows;
}

/** Teks yang Inggrisnya masih kosong; item FAQ hanya dihitung bila FAQ aktif */
export function enGaps(file: string, data: unknown): EnRow[] {
  if (file === 'faq.json' && isRec(data) && data.enabled !== true) return [];
  return enRows(file, data).filter((r) => !r.en);
}
