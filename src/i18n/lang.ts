/**
 * Bahasa situs. Indonesia (id) di root tanpa awalan; Inggris (en) di /en/.
 * Tahap 1: hanya beranda yang punya padanan (/ ↔ /en/). Halaman lain tetap Indonesia; saklar bahasa dari halaman itu
 * menuju beranda bahasa tujuan ("bila padanan tidak ada, ke beranda bahasa itu").
 * Tanpa alias `@/` dan tanpa API browser di level modul: dipakai juga oleh plugin Vite & tes (Node).
 */
export type Lang = 'id' | 'en';

export const LANGS: readonly Lang[] = ['id', 'en'];
export const EN_PREFIX = '/en';
export const EN_HOME = '/en/';
/** Nilai atribut hreflang/lang untuk tiap bahasa */
export const LANG_TAG: Record<Lang, string> = { id: 'id', en: 'en' };
/** og:locale */
export const OG_LOCALE: Record<Lang, string> = { id: 'id_ID', en: 'en_US' };

const trimIndex = (pathname: string) => pathname.replace(/\/index\.html$/, '/');

/**
 * Aturan 301 saat versi Inggris mati (_redirects, dipakai plugin build): /en dan /en/* → beranda Indonesia, satu-satunya
 * halaman yang punya padanan di tahap 1. Kosong = versi Inggris aktif.
 */
export const englishRedirects = (visible: boolean): string[] => (visible ? [] : [`${EN_PREFIX}  /  301`, `${EN_PREFIX}/*  /  301`]);

/** Bahasa sebuah path situs (tanpa BASE): /en dan /en/... = Inggris, selain itu Indonesia */
export function pathLang(pathname: string): Lang {
  const p = trimIndex(pathname);
  return p === EN_PREFIX || p.startsWith(`${EN_PREFIX}/`) ? 'en' : 'id';
}

/** Halaman yang punya padanan di bahasa lain (tahap 1: hanya beranda) */
export function hasEquivalent(pathname: string): boolean {
  const p = trimIndex(pathname);
  return p === '/' || p === EN_HOME || p === EN_PREFIX;
}

/** Beranda tiap bahasa */
export const homePath = (lang: Lang): string => (lang === 'en' ? EN_HOME : '/');

/**
 * Tujuan saklar ke bahasa `target`. Tahap 1 hanya beranda yang punya padanan, jadi padanan sebuah halaman = beranda
 * bahasa itu: / → /en/, /en/ → /, /cabang/x/ → /en/ (EN), /en/apa-saja → / (ID). Dipakai bersama `hasEquivalent` bila
 * pemanggil perlu tahu apakah ini padanan sungguhan atau cadangan (beranda).
 */
export const alternatePath = (_pathname: string, target: Lang): string => homePath(target);

/** Bahasa yang sedang dibaca di browser: dari <html lang> (diisi template per bahasa) */
export function currentLang(): Lang {
  const doc = (globalThis as { document?: { documentElement: { lang: string } } }).document;
  return doc?.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'id';
}
