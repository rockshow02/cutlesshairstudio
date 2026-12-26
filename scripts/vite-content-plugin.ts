/**
 * Plugin Vite untuk konten Pages CMS:
 * 1. Validasi src/content/*.json (skema Zod + relasi cabang + kesiapan launch) saat build.
 *    Konten tidak valid → build GAGAL. Konten belum siap tayang → GAGAL bila CONTENT_CHECK=strict
 *    (default produksi, .env.production), hanya peringatan + badge bila warn (development/staging).
 *    Di dev server, konten tidak valid (mis. dari Pages CMS) tampil sebagai overlay error di browser.
 * 2. Memastikan setiap gambar yang dirujuk konten benar-benar ada di public/.
 * 3. Modul virtual `virtual:image-meta`: ukuran asli tiap gambar di public/uploads.
 * 4. Head HTML dari settings.json → siteUrl adalah SATU-SATUNYA sumber domain
 *    (canonical, og:url, og:image, twitter:image, sitemap.xml, robots.txt).
 *    VITE_SITE_URL (.env.development/.env.staging) menggantinya per environment.
 * 6. Environment selain produksi: noindex (meta, robots.txt Disallow, header X-Robots-Tag), judul berawalan
 *    [DEV]/[STAGING], modul `virtual:content-status` untuk badge. Web Analytics hanya di produksi.
 * 5. Prerender /cabang/<slug>/index.html per cabang (title/meta unik + JSON-LD HairSalon + ringkasan statis).
 * 7. Tips & Trik (scripts/tips.ts): validasi src/content/tips/*.md, modul `virtual:tips`, prerender /tips/,
 *    /tips/halaman/<n>/, /tips/kategori/<slug>/(halaman/<n>/) & /tips/<slug>/ (atau 301 ke beranda bila
 *    dimatikan), entri sitemap & llms.txt.
 * 7b. dist/booking-bot.json (hanya bila Bot booking WhatsApp aktif): data untuk worker/bot/.
 * 8. dist/klik-wa.json: cabang, kapster, & halaman yang boleh dicatat hitungan klik WhatsApp (worker/waClicks.ts).
 *    dist/ulasan-config.json: mode, nama cabang, & template balasan ulasan Google (worker/ulasan/).
 * 9. Halaman Layanan (scripts/layanan.ts): validasi src/content/layanan/*.md, modul `virtual:layanan`, prerender
 *    /layanan/ & /layanan/<slug>/ (atau 301 ke beranda bila dimatikan), entri sitemap & llms.txt. Bagian baru halaman
 *    cabang (deskripsi, area, patokan, fasilitas, FAQ) & JSON-LD HairSalon tambahan selalu ikut (kosong = tidak tampil).
 * 10. Kabar, Promo & Acara (scripts/kabar.ts): validasi src/content/kabar/*.md, modul `virtual:kabar`, prerender /kabar/
 *    & /kabar/<slug>/ (atau 301 ke beranda bila dimatikan), entri sitemap & llms.txt, kotak "Promo & acara" di ringkasan
 *    statis halaman cabang dan banner di ringkasan statis beranda (keduanya + saringan pra-paint inline). Status
 *    (aktif/berakhir) dihitung dari satu `now` per build.
 * 11. Halaman Review (/review/, src/content/reviewPage.ts): ringkasan statis dari Pengaturan Situs, entri sitemap & llms.txt
 *    hanya saat aktif; mati → folder dihapus & 301 ke beranda. Skrip widget SociableKIT TIDAK pernah ada di HTML build.
 */
import { cp, readdir, readFile, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';
import { CONTENT_FILES, crossCheck, SHOE_CARE_MENU_FILE_MAX_BYTES, type BranchEntry, type ContentBundle, type ContentIssue, type HeroEntry } from '../src/content/schema';
import { srcSetOf, type ImageMeta } from '../src/lib/responsiveImage';
import { applyE2EFixtures } from '../e2e/fixtures/content';
import { activeCategoryNames, branchDescription, homeDescription } from '../src/content/serviceSeo';
import { SHOE_CARE_PATH, shoeCareDescription, shoeCareImage, shoeCareRedirects, shoeCareTitle, shoeCareVisible } from '../src/content/shoeCareSeo';
import { itemsAt, priceAt, priceRangeAt, samePricesEverywhere } from '../src/content/branchPricing';
import { PRODUCTS_PATH, productsRedirects, productsVisible } from '../src/content/productsSeo';
import { activeFaqItems, faqPageJsonLd } from '../src/content/faqSeo';
import { activeVideoItems } from '../src/content/instagram';
import { postalAddressParts } from '../src/content/postalAddress';
import { videosCopy } from '../src/content/videos';
import { PRICE_CATEGORIES } from '../src/content/priceCategories';
import { pricingCopy } from '../src/content/pricing';
import { formatPhoneDisplay, formatThousandsK, formatTime } from '../src/lib/format';
import { branchesCopy } from '../src/content/branches';
import { shoeCareCopy } from '../src/content/shoeCare';
import { PRIVACY_EFFECTIVE, PRIVACY_LABEL, PRIVACY_PATH, privacyDescription, privacySections, privacyTitle } from '../src/content/privacyPolicy';
import { barberKey, WA_CLICK_ALLOWLIST_PATH, type WaClickAllowlist } from '../src/content/waClicks';
import { REVIEW_CONFIG_PATH, type ReviewConfig } from '../src/content/reviewReplies';
import { BOT_CONFIG_PATH, DEFAULT_RETENTION_DAYS, type BotConfig } from '../src/content/bookingBot';
import { TIPS_PATH, parseTipsPath, tipsPageCount, tipsPagePath, tipsRedirects, tipsVisible, type TipSummary, type TipsRoute } from '../src/content/tipsSeo';
import { processTips, readTipFiles, summaryOf, tipBody, tipCategoriesOf, tipDataTag, tipHead, tipsIndexBody, tipsIndexHead, tipsLlmsLines, tipsSitemapEntries, type TipsResult } from './tips';
import { SERVICES_PATH, parseServicesPath, servicePagesRedirects, servicePagesVisible, sortFacilities, type ServicePageSummary, type ServicesRoute } from '../src/content/servicePages';
import {
  branchDetailsBody,
  branchFaqJsonLd,
  branchJsonLdExtra,
  processServicePages,
  readServicePageFiles,
  serviceSummaryOf,
  servicePageBody,
  servicePageDataTag,
  servicePageHead,
  servicesIndexBody,
  servicesIndexHead,
  servicesLlmsLines,
  servicesSitemapEntries,
  type ServicePagesResult,
} from './layanan';
import { KABAR_PATH, PROMO_PANEL_MAX, bannerItem, branchBoxItems, kabarBannerVisible, kabarPromoPanelVisible, kabarRedirects, kabarVisible, parseKabarPath, promoPanelItems, type KabarRoute, type KabarSummary } from '../src/content/kabarSeo';
import { kabarCopy } from '../src/content/kabarCopy';
import { REVIEW_PAGE_PATH, reviewBranchName, reviewCopy, reviewPageRedirects, reviewPageVisible, reviewWidgetActive, reviewWidgetIdOf } from '../src/content/reviewPage';
import { site } from '../src/content/site';
import copyEnJson from '../src/content/copyEn.json';
import { COPY_OBJECTS, copyFor } from '../src/i18n/sources';
import { englishIssues } from '../src/i18n/enCheck';
import { localizeFile } from '../src/i18n/enContent';
import { EN_HOME, englishRedirects, type Lang } from '../src/i18n/lang';
import { bootOverlayEnabled, withBootOverlay } from './bootOverlay';
import { branchBoxBody, kabarBannerBody, kabarBody, kabarDataTag, kabarHead, kabarIndexBody, kabarIndexHead, kabarLlmsLines, kabarPrepaintTag, kabarSitemapEntries, kabarSummaryOf, processKabar, promoPanelBody, readKabarFiles, type KabarResult } from './kabar';

const VIRTUAL_ID = 'virtual:image-meta';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const STATUS_ID = 'virtual:content-status';
const RESOLVED_STATUS_ID = `\0${STATUS_ID}`;
const IMAGE_KEYS = new Set(['photo', 'image', 'logo', 'heroLogo', 'mobileImage', 'src']);
const OG_IMAGE = '/images/og/og-cutless.jpg';
const BRANCH_ROUTE = /^\/cabang\/([a-z0-9-]+)\/?(?:index\.html)?(?:[?#].*)?$/;
const TIPS_VIRTUAL_ID = 'virtual:tips';
const RESOLVED_TIPS_ID = `\0${TIPS_VIRTUAL_ID}`;
const SERVICES_VIRTUAL_ID = 'virtual:layanan';
const RESOLVED_SERVICES_ID = `\0${SERVICES_VIRTUAL_ID}`;
const KABAR_VIRTUAL_ID = 'virtual:kabar';
const RESOLVED_KABAR_ID = `\0${KABAR_VIRTUAL_ID}`;
/** Build E2E: file uji (mis. PDF daftar menu) yang hanya disalin ke dist/ build E2E, tidak pernah ke public/ */
const FIXTURE_PUBLIC = path.join('e2e', 'fixtures', 'public');

/* ---------- Validasi ---------- */

/** Gambar /uploads/... ada di public/ (+ e2e/fixtures/public di build E2E), atau versi .webp-nya */
function imageExists(root: string, url: string, fixtures: boolean): boolean {
  const dirs = [path.join(root, 'public'), ...(fixtures ? [path.join(root, FIXTURE_PUBLIC)] : [])];
  const webp = url.replace(/\.(jpe?g|png|gif|tiff?|avif)$/i, '.webp');
  return dirs.some((d) => existsSync(path.join(d, url)) || existsSync(path.join(d, webp)));
}

function collectImages(value: unknown, at: string, out: { path: string; at: string }[]) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => {
      const entry = v as Record<string, unknown> | null;
      const label = entry?.name ?? entry?.title ?? entry?.altText;
      collectImages(v, `${at}: entri #${i + 1}${label ? ` ("${String(label).slice(0, 40)}")` : ''}`, out);
    });
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (IMAGE_KEYS.has(k) && typeof v === 'string' && v) out.push({ path: v, at: `${at} → ${k}` });
      else collectImages(v, `${at} → ${k}`, out);
    }
  }
}

function formatIssues(file: string, data: unknown, error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const [first, ...rest] = issue.path;
    let where: string;
    if (typeof first === 'number' && Array.isArray(data)) {
      const entry = data[first] as Record<string, unknown> | undefined;
      const label = entry?.name ?? entry?.title ?? entry?.message ?? entry?.author ?? entry?.altText ?? entry?.slug;
      where = `entri #${first + 1}${label ? ` ("${String(label).slice(0, 40)}")` : ''}`;
      if (rest.length) where += ` → ${rest.join('.')}`;
    } else {
      where = issue.path.join('.') || '(isi file)';
    }
    return `  • ${file}: ${where}: ${issue.message}`;
  });
}

const formatCross = (issues: ContentIssue[]) => issues.map((i) => `  • ${i.file}: ${i.where}: ${i.message}`);

interface LoadResult {
  /** Masalah skema, gambar, dan relasi → selalu error */
  errors: string[];
  /** Konten belum siap tayang → error saat build (kecuali CONTENT_CHECK=warn) */
  launch: string[];
  bundle?: ContentBundle;
}

/**
 * `fixtures`: build E2E (mode e2e, E2E_FIXTURES=1 di .env.e2e) memakai data uji tetap dari e2e/fixtures/content.ts
 * agar tes tidak bergantung pada isi CMS (mis. status cabang).
 */
export async function loadContent(root: string, { fixtures = false, variant }: { fixtures?: boolean; variant?: string } = {}): Promise<LoadResult> {
  const contentDir = path.join(root, 'src', 'content');
  const publicDir = path.join(root, 'public');
  const errors: string[] = [];
  const parsed: Record<string, unknown> = {};

  for (const [file, schema] of Object.entries(CONTENT_FILES)) {
    let data: unknown;
    try {
      data = JSON.parse(await readFile(path.join(contentDir, file), 'utf8'));
      if (fixtures) data = applyE2EFixtures(file, data, variant);
    } catch (error) {
      errors.push(`  • ${file}: file tidak bisa dibaca sebagai JSON (${(error as Error).message})`);
      continue;
    }
    const result = (schema as z.ZodType).safeParse(data);
    if (result.success) parsed[file.replace('.json', '')] = result.data;
    else errors.push(...formatIssues(file, data, result.error));

    const images: { path: string; at: string }[] = [];
    collectImages(data, file, images);
    // Build E2E: file uji di e2e/fixtures/public juga dihitung (disalin ke dist/ saat build E2E saja)
    const dirs = [publicDir, ...(fixtures ? [path.join(root, FIXTURE_PUBLIC)] : [])];
    for (const img of images) {
      const webp = img.path.replace(/\.(jpe?g|png|gif|tiff?|avif)$/i, '.webp');
      const found = dirs.some((dir) => existsSync(path.join(dir, img.path)) || existsSync(path.join(dir, webp)));
      if (img.path.startsWith('/') && !found) errors.push(`  • ${img.at}: gambar tidak ditemukan di public${img.path}`);
    }
  }

  // Video preloader (opsional): harus ada & ringan agar tidak menunda halaman
  const video = (parsed.settings as { preloaderVideo?: string | null } | undefined)?.preloaderVideo;
  if (video) {
    const file = path.join(publicDir, video);
    if (!existsSync(file)) errors.push(`  • settings.json: preloaderVideo: file tidak ditemukan di public${video}`);
    else if ((await stat(file)).size > 500 * 1024) {
      errors.push(`  • settings.json: preloaderVideo: ${video} lebih dari 500 KB, kompres dulu (mis. 720p, tanpa suara, ±1,5 detik)`);
    }
  }

  // PDF daftar menu Partner Cuci Sepatu: harus ada & ringan (Pages CMS tidak bisa membatasi ukuran upload)
  const menuFile = (parsed.shoeCare as { menuFile?: string | null } | undefined)?.menuFile;
  if (menuFile) {
    const file = [publicDir, ...(fixtures ? [path.join(root, FIXTURE_PUBLIC)] : [])].map((dir) => path.join(dir, menuFile)).find((f) => existsSync(f));
    if (!file) errors.push(`  • shoeCare.json: menuFile: file tidak ditemukan di public${menuFile}`);
    else if ((await stat(file)).size > SHOE_CARE_MENU_FILE_MAX_BYTES) {
      errors.push(`  • shoeCare.json: menuFile: ${menuFile} lebih dari 3 MB, kompres PDF dulu (mis. ekspor ulang dengan gambar beresolusi lebih rendah) lalu upload ulang`);
    }
  }

  // Artikel Tips & Trik (src/content/tips/*.md): frontmatter, slug unik, gambar, penulis & layanan (Draf juga)
  const complete = Object.keys(parsed).length === Object.keys(CONTENT_FILES).length;
  const tipFiles = await readTipFiles(root, fixtures);
  errors.push(...processTips(tipFiles, { exists: (url) => imageExists(root, url, fixtures), bundle: complete ? (parsed as unknown as ContentBundle) : undefined }).errors);
  // Halaman Layanan (src/content/layanan/*.md): frontmatter, slug unik, foto, item Daftar Harga & Kartu Layanan (Draf juga)
  const serviceFiles = await readServicePageFiles(root, fixtures);
  errors.push(...processServicePages(serviceFiles, { exists: (url) => imageExists(root, url, fixtures), bundle: complete ? (parsed as unknown as ContentBundle) : undefined }).errors);
  // Kabar, Promo & Acara (src/content/kabar/*.md): frontmatter, kolom wajib per jenis, slug unik, gambar, cabang (Draf juga)
  const kabarFiles = await readKabarFiles(root, fixtures);
  errors.push(...processKabar(kabarFiles, { exists: (url) => imageExists(root, url, fixtures), bundle: complete ? (parsed as unknown as ContentBundle) : undefined }).errors);

  if (!complete) return { errors, launch: [] };
  const bundle = parsed as unknown as ContentBundle;
  const cross = crossCheck(bundle);
  // Versi Inggris (src/i18n): salah ketik di copyEn.json = error; teks Inggris wajib kosong saat showEnglish aktif = launch
  let overlay = JSON.parse(await readFile(path.join(contentDir, 'copyEn.json'), 'utf8')) as Record<string, string>;
  if (fixtures) overlay = applyE2EFixtures('copyEn.json', overlay, variant) as Record<string, string>;
  activeOverlay = overlay;
  const en = englishIssues(bundle as unknown as Record<string, unknown>, overlay, COPY_OBJECTS, bundle.settings.showEnglish, (t) => enFill(t, bundle));
  return { errors: [...errors, ...formatCross(cross.errors), ...formatCross(en.errors)], launch: [...formatCross(cross.launch), ...formatCross(en.launch)], bundle };
}

/* ---------- Ukuran gambar ---------- */

/** Ukuran gambar di public/uploads (Pages CMS) dan public/images (aset bawaan, mis. foto hero awal) */
/**
 * Ukuran intrinsik SVG: atribut width/height (angka/px) pada <svg>, atau dari viewBox (rasio dijaga bila hanya satu
 * atribut diisi). undefined = tidak bisa ditentukan (mis. width="100%" tanpa viewBox).
 */
export function svgSize(svg: string): { width: number; height: number } | undefined {
  const tag = svg.match(/<svg\b[^>]*>/i)?.[0];
  if (!tag) return undefined;
  const attr = (name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)["']`, 'i'))?.[1];
  const num = (v?: string) => (v && /^\s*[\d.]+\s*(px)?\s*$/i.test(v) ? parseFloat(v) : undefined);
  let width = num(attr('width'));
  let height = num(attr('height'));
  const box = attr('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (box?.length === 4 && box[2] > 0 && box[3] > 0) {
    if (!width && !height) [width, height] = [box[2], box[3]];
    else if (width && !height) height = (width * box[3]) / box[2];
    else if (height && !width) width = (height * box[2]) / box[3];
  }
  return width && height ? { width: Math.round(width), height: Math.round(height) } : undefined;
}

async function readImageMeta(root: string, fixtures = false): Promise<ImageMeta> {
  const meta: Record<string, { width: number; height: number }> = {};
  const walk = async (dir: string, base = path.join(root, 'public')): Promise<void> => {
    if (!existsSync(dir)) return;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, base);
      else if (/\.(webp|jpe?g|png|gif|avif|svg)$/i.test(entry.name)) {
        try {
          const m = /\.svg$/i.test(entry.name) ? svgSize(await readFile(full, 'utf8')) : await sharp(await readFile(full)).metadata();
          if (m?.width && m?.height) {
            const url = '/' + path.relative(base, full).split(path.sep).join('/');
            meta[url] = { width: m.width, height: m.height };
          }
        } catch {
          /* file bukan gambar valid: dilaporkan oleh validasi bila dirujuk */
        }
      }
    }
  };
  await walk(path.join(root, 'public', 'uploads'));
  await walk(path.join(root, 'public', 'images'));
  // Build E2E: ukuran file uji (URL sama seperti di public/, karena disalin ke akar dist/)
  if (fixtures) await walk(path.join(root, FIXTURE_PUBLIC, 'uploads'), path.join(root, FIXTURE_PUBLIC));
  return meta;
}

/* ---------- SEO: head, JSON-LD, sitemap ---------- */

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const joinCities = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} & ${items[items.length - 1]}`);
const DAY_EN: Record<string, string> = {
  Senin: 'Monday', Selasa: 'Tuesday', Rabu: 'Wednesday', Kamis: 'Thursday', Jumat: 'Friday', Sabtu: 'Saturday', Minggu: 'Sunday',
};
const isWa = (n: string) => /^62\d{8,13}$/.test(n);
/** Potong di batas kata (meta description ≤ 160 karakter) */
const clip = (text: string, max = 160) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30)).replace(/[\s,.;:]+$/, '')}…`;
};
const imageUrl = (siteUrl: string, src: string) => `${siteUrl}${src.replace(/\.(jpe?g|png|gif|tiff?|avif)$/i, '.webp')}`;

/** Isi {brand} & {cities} pada template meta bahasa Inggris (copyEn.json → site.seo.*) */
export function enFill(template: string, bundle: ContentBundle): string {
  return template.replaceAll('{brand}', bundle.settings.siteName).replaceAll('{cities}', citiesOf(bundle));
}

/** Data konten halaman utama di bahasa `lang` (Indonesia = bundle apa adanya). Teks Inggris yang kosong tetap Indonesia. */
export function localizeBundle(bundle: ContentBundle, lang: Lang): ContentBundle {
  if (lang === 'id') return bundle;
  const L = <T,>(file: string, data: T) => localizeFile(file, data, lang);
  return {
    ...bundle,
    hero: L('hero.json', bundle.hero),
    about: L('about.json', bundle.about),
    studio: L('studio.json', bundle.studio),
    cta: L('cta.json', bundle.cta),
    services: L('services.json', bundle.services),
    pricing: L('pricing.json', bundle.pricing),
    faq: L('faq.json', bundle.faq),
    settings: { ...L('settings.json', bundle.settings), defaultWaMessage: bundle.settings.defaultWaMessageEn?.trim() || undefined },
  };
}

/** Salinan antarmuka yang dipakai ringkasan statis beranda (Indonesia = salinan bawaan situs) */
export interface HomeView {
  lang: Lang;
  pricing: typeof pricingCopy;
  branches: typeof branchesCopy;
}
export const ID_VIEW: HomeView = { lang: 'id', pricing: pricingCopy, branches: branchesCopy };
/** Padanan Inggris teks antarmuka yang sedang dipakai (src/content/copyEn.json; build E2E: data uji). Diisi ulang tiap loadContent */
let activeOverlay: Record<string, string> = copyEnJson as Record<string, string>;

export function viewFor(lang: Lang, overlay: Record<string, string> = activeOverlay): HomeView {
  if (lang === 'id') return ID_VIEW;
  const copy = copyFor(lang, overlay);
  return { lang, pricing: copy.pricing, branches: copy.branches };
}
/** Bagian yang tetap Indonesia di /en/ ditandai lang="id" (HTML statis sama dengan yang terlihat) */
const idPart = (html: string, view: HomeView) => (view.lang === 'en' && html ? `<div lang="id">${html}</div>` : html);

function citiesOf(bundle: ContentBundle): string {
  const operating = bundle.branches.filter((b) => b.status !== 'Segera Dibuka');
  return joinCities([...new Set((operating.length ? operating : bundle.branches).map((b) => b.city))]);
}

/** `services`: halaman layanan terbit yang tampil (url item di hasOfferCatalog) */
export function branchJsonLd(b: BranchEntry, bundle: ContentBundle, services: ServicePageSummary[] = []) {
  const { siteUrl, siteName } = bundle.settings;
  const url = `${siteUrl}/cabang/${b.slug}/`;
  const hours = b.openingHours.filter((h) => !h.isClosed && h.openTime && h.closeTime);
  return {
    '@context': 'https://schema.org',
    '@type': 'HairSalon',
    '@id': `${url}#salon`,
    name: `${siteName} ${b.name}`,
    url,
    image: b.photo ? imageUrl(siteUrl, b.photo) : `${siteUrl}${OG_IMAGE}`,
    ...(isWa(b.whatsappNumber) ? { telephone: `+${b.whatsappNumber}` } : {}),
    // Jalan/kelurahan/kecamatan, kota, provinsi, kode pos terpisah (streetAddress tidak mengulang kota/provinsi/kode pos)
    address: { '@type': 'PostalAddress', ...postalAddressParts(b), addressCountry: 'ID' },
    ...(b.latitude !== null && b.longitude !== null && b.latitude !== undefined && b.longitude !== undefined
      ? { geo: { '@type': 'GeoCoordinates', latitude: b.latitude, longitude: b.longitude } }
      : {}),
    ...(b.status === 'Aktif' && hours.length
      ? {
          openingHoursSpecification: hours.map((h) => ({
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: DAY_EN[h.day],
            opens: h.openTime,
            closes: h.closeTime,
          })),
        }
      : {}),
    ...(b.googleMapsUrl ? { hasMap: b.googleMapsUrl } : {}),
    ...(branchSameAs(b, bundle).length ? { sameAs: branchSameAs(b, bundle) } : {}),
    ...(branchPriceRange(b, bundle) ? { priceRange: branchPriceRange(b, bundle) } : {}),
    // Deskripsi, area, fasilitas, pembayaran, katalog layanan (scripts/layanan.ts)
    ...branchJsonLdExtra(b, bundle, services),
    parentOrganization: { '@type': 'Organization', '@id': `${siteUrl}/#organization`, name: siteName, url: `${siteUrl}/` },
  };
}

/** sameAs HairSalon cabang: akun sosial (Pengaturan Situs) + link Google Maps cabang */
const branchSameAs = (b: Pick<BranchEntry, 'googleMapsUrl'>, bundle: Pick<ContentBundle, 'settings'>) =>
  [bundle.settings.instagramUrl, bundle.settings.tiktokUrl, b.googleMapsUrl].filter((u): u is string => Boolean(u));

const rupiah = (n: number) => `Rp${new Intl.NumberFormat('id-ID').format(n)}`;

/** JSON-LD priceRange dari harga cabang itu (harga per cabang menimpa harga utama), mis. "Rp60.000 - Rp450.000" */
export function branchPriceRange(b: Pick<BranchEntry, 'slug'>, bundle: Pick<ContentBundle, 'pricing'>): string | undefined {
  const range = priceRangeAt(bundle.pricing, b.slug);
  if (!range) return undefined;
  return range.min === range.max ? rupiah(range.min) : `${rupiah(range.min)} - ${rupiah(range.max)}`;
}

/**
 * Daftar harga statis, sama dengan baris Daftar Harga yang terlihat: nama, label, keterangan, "Start from", dan harga
 * format "K" sebagai teks terpisah. `label` = catatan di atas daftar (mis. "Harga cabang Cibubur").
 */
export function branchPriceList(b: Pick<BranchEntry, 'slug' | 'name'>, bundle: Pick<ContentBundle, 'pricing'>, label?: string, view: HomeView = ID_VIEW): string {
  const heading = label ?? view.branches.labels.priceFor.replace('{branch}', b.name);
  const items = itemsAt(bundle.pricing, b.slug).sort((x, y) => (x.order ?? 0) - (y.order ?? 0));
  const groups = PRICE_CATEGORIES.filter((c) => c !== 'Paket')
    .map((c) => ({ name: view.pricing.categoryLabels[c], items: items.filter((i) => i.category === c) }))
    .filter((g) => g.items.length > 0);
  if (!groups.length) return '';
  const row = (i: (typeof items)[number]) =>
    `<li><span>${esc(i.name)}</span>${i.badge ? ` <span>${esc(i.badge)}</span>` : ''}${i.description ? ` <small>${esc(i.description)}</small>` : ''} ${i.priceFrom ? `<small>${esc(view.pricing.priceFromLabel)}</small> ` : ''}<span>${formatThousandsK(priceAt(i, b.slug))}</span></li>`;
  return `<p>${esc(heading)}</p>${groups.map((g) => `<h3>${esc(g.name)}</h3><ul>${g.items.map(row).join('')}</ul>`).join('')}`;
}

/** Logo organisasi untuk Google (persegi 512 px, terbaca di latar putih; scripts/make-favicons.mjs) */
export const ORG_LOGO = '/icon-512.png';

/** JSON-LD Organization (beranda): logo absolut, kontak, & akun sosial; dirujuk HairSalon cabang lewat @id */
export function organizationJsonLd(settings: Pick<ContentBundle['settings'], 'siteUrl' | 'siteName' | 'email' | 'instagramUrl' | 'tiktokUrl' | 'mainWhatsappNumber'>) {
  const { siteUrl, siteName } = settings;
  const sameAs = [settings.instagramUrl, settings.tiktokUrl].filter((u): u is string => Boolean(u));
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: siteName,
    url: `${siteUrl}/`,
    logo: { '@type': 'ImageObject', url: `${siteUrl}${ORG_LOGO}`, width: 512, height: 512 },
    image: `${siteUrl}${ORG_LOGO}`,
    ...(settings.email ? { email: settings.email } : {}),
    ...(isWa(settings.mainWhatsappNumber)
      ? { contactPoint: { '@type': 'ContactPoint', telephone: `+${settings.mainWhatsappNumber}`, contactType: 'customer service', availableLanguage: 'id' } }
      : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

const jsonLdTag = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

/** Halaman /cuci-sepatu/ aktif & partnernya di cabang ini → nama partner (untuk meta & ringkasan halaman cabang) */
export function shoeCareAt(b: BranchEntry, bundle: ContentBundle): string | null {
  const p = bundle.shoeCare;
  return shoeCareVisible(p, bundle.branches) && p.branchSlug === b.slug ? p.name : null;
}

/** Head & ringkasan statis /cuci-sepatu/ (diganti React saat dimuat). Halaman mati → isi netral (dialihkan 301). */
function shoeCareFill(html: string, bundle: ContentBundle): string {
  const p = bundle.shoeCare;
  const { siteUrl, siteName } = bundle.settings;
  const branch = bundle.branches.find((b) => b.slug === p.branchSlug);
  const visible = shoeCareVisible(p, bundle.branches) && branch;
  const title = visible ? shoeCareTitle(p, branch.name) : `Cuci Sepatu | ${siteName}`;
  const description = visible ? shoeCareDescription(p, branch.name) : `Layanan cuci sepatu partner ${siteName}.`;
  const image = visible ? imageUrl(siteUrl, shoeCareImage(p, bundle.cta.image || '/images/cta/studio.jpg')) : `${siteUrl}${OG_IMAGE}`;
  const services = visible ? p.services.filter((s) => s.isActive !== false) : [];
  const body = visible
    ? [
        // Hanya teks yang tampil di halaman (hero & layanan); lihat aturan ringkasan statis di atas branchBody
        '<div class="prerender">',
        p.heroKicker?.trim() ? `<p>${esc(p.heroKicker.trim())}</p>` : '',
        `<h1>${esc(p.name)}</h1>`,
        p.tagline ? `<p>${esc(p.tagline)}</p>` : '',
        p.description ? `<p>${esc(p.description)}</p>` : '',
        `<p>${esc(shoeCareCopy.availableAt)} ${esc(branch.name)}</p>`,
        `<h2>${esc(shoeCareCopy.servicesTitle)}</h2><ul>${services.map((s) => `<li><h3>${esc(s.name)}</h3>${s.description ? `<p>${esc(s.description)}</p>` : ''}</li>`).join('')}</ul>`,
        '</div>',
      ].join('')
    : '';
  // JSON-LD Service: layanan partner di cabang (lokasi = HairSalon cabang, sama dengan @id di halaman cabang)
  const jsonLd = visible
    ? jsonLdTag({
        '@context': 'https://schema.org',
        '@type': 'Service',
        '@id': `${siteUrl}${SHOE_CARE_PATH}#service`,
        name: title,
        serviceType: 'Cuci sepatu',
        url: `${siteUrl}${SHOE_CARE_PATH}`,
        image,
        description,
        provider: { '@type': 'LocalBusiness', name: p.name },
        areaServed: { '@type': 'City', name: branch.city },
        availableChannel: { '@type': 'ServiceChannel', serviceLocation: { '@id': `${siteUrl}/cabang/${branch.slug}/#salon` } },
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: `Layanan ${p.name}`,
          itemListElement: services.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, ...(s.description ? { description: s.description } : {}) } })),
        },
      })
    : '';
  return html
    .replace('<!--cutless:shoe-jsonld-->', jsonLd)
    .replaceAll('%SHOE_TITLE%', esc(title))
    .replaceAll('%SHOE_DESCRIPTION%', esc(description))
    .replaceAll('%SHOE_IMAGE%', image)
    .replace('<!--cutless:shoe-body-->', body);
}

/** Head & isi statis /kebijakan-privasi/ (diganti React saat dimuat; teks sama dengan PrivacyPage) */
function privacyFill(html: string, bundle: ContentBundle): string {
  const { siteName, email, mainWhatsappNumber } = bundle.settings;
  const sections = privacySections({
    brand: siteName,
    branches: bundle.branches.filter((b) => b.status !== 'Segera Dibuka').map((b) => b.name),
    whatsapp: formatPhoneDisplay(mainWhatsappNumber),
    email: email ?? '',
    reviewWidget: reviewWidgetActive(bundle.settings),
  });
  const body = [
    '<div class="prerender">',
    `<h1>${esc(PRIVACY_LABEL)}</h1>`,
    `<p>Berlaku sejak ${esc(PRIVACY_EFFECTIVE.label)}</p>`,
    ...sections.map(
      (s) =>
        `<h2>${esc(s.heading)}</h2>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}${s.items ? `<ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}`,
    ),
    '</div>',
  ].join('');
  return html
    .replaceAll('%PRIVACY_TITLE%', esc(privacyTitle(siteName)))
    .replaceAll('%PRIVACY_DESCRIPTION%', esc(privacyDescription(siteName)))
    .replace('<!--cutless:privacy-body-->', body);
}

/**
 * Isi statis /review/ (diganti React saat dimuat; teks sama dengan ReviewPage). Tanpa skrip pihak ketiga & tanpa data
 * widget: hanya judul, pengantar, cabang sumber (bila diisi), tautan Google (bila diisi), dan <noscript> bila ada widget.
 */
export function reviewBody(bundle: ContentBundle): string {
  const { siteName, stats } = bundle.settings;
  const branch = reviewBranchName(bundle.settings, bundle.branches);
  const url = stats.reviewsUrl ? esc(stats.reviewsUrl) : '';
  const link = url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(reviewCopy.linkLabel)}</a>` : '';
  return [
    '<main id="main" class="prerender">',
    `<h1>${esc(reviewCopy.title(siteName, branch))}</h1>`,
    `<p>${esc(reviewCopy.intro(siteName, branch))}</p>`,
    branch ? `<p>${esc(reviewCopy.scope(branch))}</p>` : '',
    link ? `<p>${link}</p>` : '',
    reviewWidgetIdOf(bundle.settings) ? `<noscript><p>${esc(reviewCopy.noscript)}</p>${link ? `<p>${link}</p>` : ''}</noscript>` : '',
    '</main>',
  ].join('');
}

/** Head & isi statis /review/ */
function reviewFill(html: string, bundle: ContentBundle): string {
  const { siteName } = bundle.settings;
  const branch = reviewBranchName(bundle.settings, bundle.branches);
  return html
    .replaceAll('%REVIEW_TITLE%', esc(reviewCopy.metaTitle(siteName, branch)))
    .replaceAll('%REVIEW_DESCRIPTION%', esc(reviewCopy.metaDescription(siteName, branch)))
    .replace('<!--cutless:review-body-->', reviewBody(bundle));
}

function branchHead(b: BranchEntry, bundle: ContentBundle, services: ServicePageSummary[] = []): string {
  const { siteUrl, siteName } = bundle.settings;
  const url = `${siteUrl}/cabang/${b.slug}/`;
  const title = `${siteName} ${b.name} | Barbershop di ${b.city}`;
  const description = clip(
    b.status === 'Segera Dibuka'
      ? `${siteName} segera hadir di ${b.city}. Cabang baru dengan hairstylist yang sama on point-nya.`
      : branchDescription(siteName, b.name, activeCategoryNames(itemsAt(bundle.pricing, b.slug)), Boolean(shoeCareAt(b, bundle)))
  );
  const image = b.photo ? imageUrl(siteUrl, b.photo) : `${siteUrl}${OG_IMAGE}`;
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    jsonLdTag(branchJsonLd(b, bundle, services)),
    branchFaqJsonLd(b, siteUrl) ? jsonLdTag(branchFaqJsonLd(b, siteUrl)) : '',
  ]
    .filter(Boolean)
    .join('\n    ');
}

/*
 * Ringkasan statis di dalam #root: HTML awal yang terlihat sampai React merender halaman yang sama lalu menggantinya.
 * ATURAN: hanya teks yang juga tampil di halaman hasil React, dengan sumber & format yang sama (teks UI dari
 * src/content/*.ts, format dari src/lib/format.ts). Tidak boleh ada teks khusus mesin pencari/AI (berisiko dianggap
 * cloaking); e2e/static-content.spec.ts memastikan setiap potongan teks statis ada di halaman yang dirender.
 */

/** "09.00 – 21.00" atau "Tutup", sama dengan tabel jam buka */
const timeRange = (h: BranchEntry['openingHours'][number], view: HomeView = ID_VIEW) =>
  h.isClosed || !h.openTime || !h.closeTime ? view.branches.labels.closed : `${formatTime(h.openTime)} – ${formatTime(h.closeTime)}`;

const DAY_NUMBER: Record<string, number> = { Minggu: 0, Senin: 1, Selasa: 2, Rabu: 3, Kamis: 4, Jumat: 5, Sabtu: 6 };

/** Kartu cabang di section Lokasi: nama, alamat, nomor WhatsApp (cabang yang bisa booking), tabel jam operasional */
function locationCard(b: BranchEntry, heading: 'h2' | 'h3' | null, view: HomeView = ID_VIEW): string {
  const phone = b.status === 'Aktif' && isWa(b.whatsappNumber) ? formatPhoneDisplay(b.whatsappNumber) : '';
  return [
    heading ? `<${heading}>${esc(b.name)}</${heading}>` : '',
    `<p>${esc(b.address ?? `${b.city}, ${b.province}`)}</p>`,
    phone ? `<p><a href="https://wa.me/${b.whatsappNumber}">${phone}</a></p>` : '',
    b.openingHours.length
      ? `<table><caption>${esc(view.branches.labels.hoursCaption)}</caption><tbody>${b.openingHours.map((h) => `<tr><th>${esc(view.branches.labels.dayNames[DAY_NUMBER[h.day] ?? 0] ?? h.day)}</th><td>${esc(timeRange(h, view))}</td></tr>`).join('')}</tbody></table>`
      : '',
  ].join('');
}

/** Teaser Cuci Sepatu (beranda & halaman cabang partner), sama dengan ShoeCareTeaser */
function shoeTeaser(bundle: ContentBundle): string {
  const p = bundle.shoeCare;
  if (!shoeCareVisible(p, bundle.branches) || p.showTeaser === false) return '';
  return [
    `<p>${esc(shoeCareCopy.ribbon)}</p>`,
    `<p>${esc(p.heroKicker ?? shoeCareCopy.kicker)}</p>`,
    `<h2><a href="${SHOE_CARE_PATH}">${esc(p.name)}</a></h2>`,
    p.tagline ? `<p>${esc(p.tagline)}</p>` : '',
  ].join('');
}

const sortedBranches = (bundle: Pick<ContentBundle, 'branches'>) => [...bundle.branches].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/**
 * `kabar`: ringkasan Kabar terbit yang di-build (kosong bila Tampilkan Kabar mati), `now`: waktu build. Kotak
 * "Promo & acara" (promo/acara aktif untuk cabang ini atau semua cabang) tepat setelah kepala cabang (nama, alamat,
 * WhatsApp, jam), sebelum detail cabang; posisi kotak di halaman React sama (sesudah BranchHero).
 */
export function branchBody(b: BranchEntry, bundle: ContentBundle, services: ServicePageSummary[] = [], kabar: KabarSummary[] = [], now = Date.now()): string {
  return [
    '<div class="prerender">',
    `<p><a href="/cabang/">${esc(branchesCopy.labels.allBranches)}</a></p>`,
    `<p>${esc(b.city)}</p>`,
    `<h1>${esc(bundle.settings.siteName)} ${esc(b.name)}</h1>`,
    locationCard(b, null),
    branchBoxBody(branchBoxItems(kabar, b.slug, now), now),
    // Jam buka ringkas, deskripsi, area, patokan, fasilitas, layanan, FAQ cabang (kosong = tidak tampil)
    branchDetailsBody(b, services, bundle),
    branchPriceList(b, bundle),
    shoeCareAt(b, bundle) ? shoeTeaser(bundle) : '',
    '</div>',
  ].join('');
}

/* ---------- GEO: konten statis beranda & /cabang/, FAQ, llms.txt (semua dari src/content/) ---------- */

/** "Setiap hari 09.00–21.00" bila semua hari sama, selain itu per hari; "" bila belum ada jam buka (untuk /llms.txt) */
export function hoursSummary(b: Pick<BranchEntry, 'openingHours'>): string {
  const fmt = (t: string) => t.replace(':', '.');
  const rows = b.openingHours.map((h) => ({ day: h.day, text: h.isClosed || !h.openTime || !h.closeTime ? 'Tutup' : `${fmt(h.openTime)}–${fmt(h.closeTime)}` }));
  if (!rows.length) return '';
  if (rows.length === 7 && rows.every((r) => r.text === rows[0].text && r.text !== 'Tutup')) return `Setiap hari ${rows[0].text}`;
  return rows.map((r) => `${r.day} ${r.text}`).join(', ');
}

/** Harga "mulai" per kategori Daftar Harga (item aktif yang tersedia di cabang Aktif), format "K" (untuk /llms.txt) */
export function startingPricesText(bundle: Pick<ContentBundle, 'pricing' | 'branches'>): { category: string; from: string }[] {
  const active = bundle.branches.filter((b) => b.status === 'Aktif').map((b) => b.slug);
  return PRICE_CATEGORIES.filter((c) => c !== 'Paket')
    .map((c) => {
      const prices = active.flatMap((slug) => itemsAt(bundle.pricing, slug).filter((i) => i.category === c).map((i) => priceAt(i, slug)));
      return prices.length ? { category: pricingCopy.categoryLabels[c], from: formatThousandsK(Math.min(...prices)) } : null;
    })
    .filter((x): x is { category: string; from: string } => Boolean(x));
}

const shownBranches = (bundle: Pick<ContentBundle, 'branches'>) => bundle.branches.filter((b) => b.status !== 'Tutup Sementara');

/**
 * Ringkasan statis beranda: hero, Daftar Harga (cabang Aktif pertama, seperti tampilan awal), teaser Cuci Sepatu, Video
 * (judul & keterangan, hanya bila bagian Video tampil), FAQ,
 * Lokasi (tab cabang + kartu cabang pertama yang tampil awal), dan footer (tagline, cabang, kontak).
 * Banner Kabar (Tampilkan Kabar + Tampilkan banner, item aktif pertama pada `now`) tepat sesudah hero, dengan saringan
 * pra-paint; `kabar` kosong / toggle mati → tanpa markup banner sama sekali.
 */
export function homeBody(bundle: ContentBundle, kabar: KabarSummary[] = [], now = Date.now(), view: HomeView = ID_VIEW): string {
  const { settings, hero } = bundle;
  const cities = citiesOf(bundle);
  const branches = sortedBranches(bundle);
  const active = branches.filter((b) => b.status === 'Aktif');
  const uniform = samePricesEverywhere(bundle.pricing, active.map((b) => b.slug));
  const faq = activeFaqItems(bundle.faq);
  const videos = activeVideoItems(bundle.videos);
  const phone = isWa(settings.mainWhatsappNumber) ? formatPhoneDisplay(settings.mainWhatsappNumber) : '';
  const fill = (t: string) => t.replaceAll('{cities}', cities);
  return [
    '<div class="prerender">',
    hero.kicker ? `<p>${esc(fill(hero.kicker))}</p>` : '',
    `<h1>${hero.titleLines.map(esc).join('<br />')}</h1>`,
    hero.subtitle ? `<p>${esc(hero.subtitle)}</p>` : '',
    // Panel promo (tepat di bawah Hero): maks. PROMO_PANEL_MAX (5) promo berlangsung = slide carousel (tampilan tanpa cabang pilihan), disaring per cabang oleh skrip pra-paint & React
    idPart(kabarPromoPanelVisible(settings) ? promoPanelBody(promoPanelItems(kabar, undefined, now).slice(0, PROMO_PANEL_MAX), now) : '', view),
    idPart(kabarBannerVisible(settings) ? kabarBannerBody(bannerItem(kabar, now), now) : '', view),
    active[0] ? `<h2>${esc(view.pricing.heading.title)}</h2>${branchPriceList(active[0], bundle, uniform ? view.branches.labels.priceAllBranches : undefined, view)}` : '',
    idPart(shoeTeaser(bundle), view),
    idPart(
      videos.length
        ? `<p>${esc(bundle.videos.kicker?.trim() || videosCopy.defaultKicker)}</p><h2>${esc(bundle.videos.title)}</h2><ul>${videos.map((v) => `<li>${v.caption ? `<p>${esc(v.caption)}</p>` : ''}<a href="${esc(v.url)}">${esc(videosCopy.watchOnInstagram)}</a></li>`).join('')}</ul>`
        : '',
      view,
    ),
    faq.length ? `<h2>${esc(bundle.faq.title)}</h2><dl>${faq.map((q) => `<dt>${esc(q.question)}</dt><dd>${esc(q.answer)}</dd>`).join('')}</dl>` : '',
    branches[0]
      ? `<h2>${esc(view.branches.heading.title)}</h2><ul>${branches.map((b) => `<li><a href="/cabang/${b.slug}/"${view.lang === 'en' ? ' hreflang="id"' : ''}>${esc(b.name)}</a></li>`).join('')}</ul>${locationCard(branches[0], 'h3', view)}`
      : '',
    settings.footerTagline ? `<p>${esc(fill(settings.footerTagline))}</p>` : '',
    phone ? `<p><a href="https://wa.me/${settings.mainWhatsappNumber}">${phone}</a></p>` : '',
    settings.email ? `<p><a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a></p>` : '',
    '</div>',
  ].join('');
}

/** Ringkasan statis /cabang/: judul halaman & kartu cabang (kota, nama, alamat), sama dengan daftar cabang */
export function cabangIndexBody(bundle: ContentBundle): string {
  const h = branchesCopy.indexHeading;
  return [
    '<div class="prerender">',
    `<p>${esc(h.kicker)}</p>`,
    `<h1>${esc(h.title)}</h1>`,
    h.intro ? `<p>${esc(h.intro)}</p>` : '',
    '<ul>',
    ...sortedBranches(bundle).map(
      (b) => `<li><p>${esc(`${b.city}, ${b.province}`)}</p><h2><a href="/cabang/${b.slug}/">${esc(b.name)}</a></h2>${b.address ? `<p>${esc(b.address)}</p>` : ''}</li>`,
    ),
    '</ul>',
    '</div>',
  ].join('');
}

/**
 * /llms.txt (format llmstxt.org): ringkasan bisnis untuk asisten AI, dibangkitkan dari konten saat build. Manfaatnya
 * belum terbukti (belum dipakai resmi oleh mesin pencari), tetapi tanpa biaya.
 * `kabar`: ringkasan Kabar terbit (diabaikan bila Tampilkan Kabar mati), `now`: waktu build (promo/acara aktif).
 */
export function llmsTxt(bundle: ContentBundle, tips: TipSummary[] = [], services: ServicePageSummary[] = [], kabar: KabarSummary[] = [], now = Date.now()): string {
  const { siteName, siteUrl } = bundle.settings;
  const lines: string[] = [];
  const shoe = shoeCareVisible(bundle.shoeCare, bundle.branches) ? bundle.branches.find((b) => b.slug === bundle.shoeCare.branchSlug) : undefined;
  lines.push(`# ${siteName}`, '', `> ${homeDescription(siteName, citiesOf(bundle), activeCategoryNames(bundle.pricing))}`, '');
  lines.push(`Situs resmi: ${siteUrl}/`, '', '## Cabang', '');
  for (const b of shownBranches(bundle)) {
    lines.push(`### ${siteName} ${b.name}${b.status !== 'Aktif' ? ` (${b.status})` : ''}`, '');
    lines.push(`- Alamat: ${b.address ?? `${b.city}, ${b.province}`}`);
    if (b.serviceAreas?.length) lines.push(`- Area sekitar: ${b.serviceAreas.join(', ')}`);
    if (sortFacilities(b.facilities).length) lines.push(`- Fasilitas & pembayaran: ${sortFacilities(b.facilities).join(', ')}`);
    if (b.status === 'Aktif' && hoursSummary(b)) lines.push(`- Jam buka: ${hoursSummary(b)}`);
    if (b.status === 'Aktif' && isWa(b.whatsappNumber)) lines.push(`- WhatsApp: +${b.whatsappNumber} (https://wa.me/${b.whatsappNumber})`);
    if (b.googleMapsUrl) lines.push(`- Google Maps: ${b.googleMapsUrl}`);
    lines.push(`- Halaman cabang & daftar harga: ${siteUrl}/cabang/${b.slug}/`, '');
  }
  const prices = startingPricesText(bundle);
  if (prices.length) {
    lines.push('## Layanan & harga mulai', '');
    for (const p of prices) lines.push(`- ${p.category}: mulai ${p.from}`);
    lines.push('- Booking lewat WhatsApp cabang (tombol Booking di website).', '');
  }
  lines.push('## Halaman penting', '', `- [Beranda](${siteUrl}/)`, ...(bundle.settings.showEnglish ? [`- [Home (English)](${siteUrl}${EN_HOME})`] : []), `- [Semua cabang](${siteUrl}/cabang/)`);
  for (const b of shownBranches(bundle)) lines.push(`- [${siteName} ${b.name}](${siteUrl}/cabang/${b.slug}/)`);
  if (shoe) lines.push(`- [Cuci sepatu ${bundle.shoeCare.name} di Cutless ${shoe.name}](${siteUrl}${SHOE_CARE_PATH})`);
  if (productsVisible(bundle.settings)) lines.push(`- [Produk](${siteUrl}${PRODUCTS_PATH})`);
  if (reviewPageVisible(bundle.settings)) lines.push(`- [${reviewCopy.title(siteName, reviewBranchName(bundle.settings, bundle.branches))}](${siteUrl}${REVIEW_PAGE_PATH})`);
  const shownServices = servicePagesVisible(bundle.settings) ? services : [];
  if (shownServices.length) lines.push(`- [Semua layanan](${siteUrl}${SERVICES_PATH})`);
  const shownTips = tipsVisible(bundle.settings) ? tips : [];
  if (shownTips.length) lines.push(`- [Tips & Trik](${siteUrl}${TIPS_PATH})`);
  // /kabar/ tetap halaman 200 walau koleksi kosong (pesan kosong), jadi link selalu ada saat aktif
  const showKabar = kabarVisible(bundle.settings);
  if (showKabar) lines.push(`- [${kabarCopy.heading.title}](${siteUrl}${KABAR_PATH})`);
  lines.push('');
  lines.push(...servicesLlmsLines(shownServices, bundle));
  lines.push(...tipsLlmsLines(shownTips, siteUrl));
  if (showKabar) lines.push(...kabarLlmsLines(kabar, siteUrl, now));
  const faq = activeFaqItems(bundle.faq);
  if (faq.length) {
    lines.push('## FAQ', '');
    for (const q of faq) lines.push(`### ${q.question}`, '', q.answer, '');
  }
  const contact = [
    isWa(bundle.settings.mainWhatsappNumber) ? `- WhatsApp: +${bundle.settings.mainWhatsappNumber}` : '',
    bundle.settings.email ? `- Email: ${bundle.settings.email}` : '',
    bundle.settings.instagramUrl ? `- Instagram: ${bundle.settings.instagramUrl}` : '',
    bundle.settings.tiktokUrl ? `- TikTok: ${bundle.settings.tiktokUrl}` : '',
  ].filter(Boolean);
  if (contact.length) lines.push('## Kontak', '', ...contact, '');
  return `${lines.join('\n').trimEnd()}\n`;
}

/** File asli (jpg/png) yang sudah dikonversi ke .webp → pakai .webp */
const resolveImage = (src: string, meta: ImageMeta) => {
  const webp = src.replace(/\.(jpe?g|png|gif|tiff?|avif)$/i, '.webp');
  return meta[src] ? src : meta[webp] ? webp : src;
};

/** Preload foto hero (LCP) sesuai hero.json: versi HP < 768 px, versi desktop + srcset ≥ 768 px */
function heroPreload(hero: HeroEntry, meta: ImageMeta): string {
  const desktop = resolveImage(hero.image, meta);
  const srcset = srcSetOf(desktop, meta);
  const set = srcset ? ` imagesrcset="${esc(srcset)}" imagesizes="100vw"` : '';
  if (!hero.mobileImage) return `<link rel="preload" as="image" href="${esc(desktop)}"${set} />`;
  return [
    `<link rel="preload" as="image" href="${esc(resolveImage(hero.mobileImage, meta))}" media="(max-width: 767px)" />`,
    `<link rel="preload" as="image" href="${esc(desktop)}"${set} media="(min-width: 768px)" />`,
  ].join('\n    ');
}

/** Meta beranda tiap bahasa: Indonesia dari kategori Daftar Harga aktif; Inggris dari copyEn.json (site.seo.*) */
export function homeMeta(bundle: ContentBundle, lang: Lang, overlay: Record<string, string> = activeOverlay): { title: string; description: string } {
  const { siteName } = bundle.settings;
  if (lang === 'en') {
    return {
      title: enFill(overlay['site.seo.title']?.trim() || site.seo.title, bundle),
      description: enFill(overlay['site.seo.description']?.trim() || site.seo.description, bundle),
    };
  }
  return { title: `${siteName} | Barbershop & Hair Studio di ${citiesOf(bundle)}`, description: homeDescription(siteName, citiesOf(bundle), activeCategoryNames(bundle.pricing)) };
}

/** <link rel="alternate" hreflang> timbal-balik beranda id ↔ en (+ x-default = Indonesia); kosong bila versi Inggris mati */
export function hreflangLinks(bundle: Pick<ContentBundle, 'settings'>): string {
  if (!bundle.settings.showEnglish) return '';
  const { siteUrl } = bundle.settings;
  return [
    `<link rel="alternate" hreflang="id" href="${siteUrl}/" />`,
    `<link rel="alternate" hreflang="en" href="${siteUrl}${EN_HOME}" />`,
    `<link rel="alternate" hreflang="x-default" href="${siteUrl}/" />`,
  ].join('\n    ');
}

/** JSON-LD WebPage dengan inLanguage yang benar; hanya saat versi Inggris aktif (mati = tidak ada jejak) */
function webPageJsonLd(bundle: ContentBundle, lang: Lang, meta: { title: string; description: string }): string {
  if (!bundle.settings.showEnglish) return '';
  const { siteUrl, siteName } = bundle.settings;
  const url = `${siteUrl}${lang === 'en' ? EN_HOME : '/'}`;
  return jsonLdTag({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: meta.title,
    description: meta.description,
    inLanguage: lang,
    isPartOf: { '@type': 'WebSite', url: `${siteUrl}/`, name: siteName },
  });
}

function fillHtml(html: string, bundle: ContentBundle | undefined, meta: ImageMeta = {}, services: ServicePageSummary[] = [], kabar: KabarSummary[] = [], now = Date.now()): string {
  if (!bundle) return html;
  const { siteUrl, siteName } = bundle.settings;
  // Template per bahasa: en/index.html memakai <html lang="en">; semua template lain Indonesia
  const lang: Lang = /<html[^>]*\slang="en"/.test(html) ? 'en' : 'id';
  const content = localizeBundle(bundle, lang);
  const homeUrl = `${siteUrl}${lang === 'en' ? EN_HOME : '/'}`;
  const home = homeMeta(bundle, lang);
  const allBranches = jsonLdTag(bundle.branches.map((b) => branchJsonLd(b, bundle, services)));
  const faqLd = faqPageJsonLd(content.faq, homeUrl, bundle.settings.showEnglish ? lang : undefined);
  const out = html
    .replaceAll('%SITE_URL%', siteUrl)
    .replaceAll('%HOME_URL%', homeUrl)
    .replaceAll('%BRAND%', esc(siteName))
    .replaceAll('%CITIES%', esc(citiesOf(bundle)))
    .replaceAll('%HOME_TITLE%', esc(home.title))
    // Meta beranda dari kategori Daftar Harga yang punya item aktif, maks. 160 karakter
    .replaceAll('%HOME_DESCRIPTION%', esc(home.description))
    .replaceAll('%OG_IMAGE%', `${siteUrl}${OG_IMAGE}`)
    .replace('<!--cutless:hreflang-->', hreflangLinks(bundle))
    .replace('<!--cutless:webpage-jsonld-->', webPageJsonLd(bundle, lang, home))
    .replace('<!--cutless:jsonld-->', allBranches)
    .replace('<!--cutless:org-jsonld-->', jsonLdTag(organizationJsonLd(bundle.settings)))
    .replace('<!--cutless:faq-jsonld-->', faqLd ? jsonLdTag(faqLd) : '')
    .replace('<!--cutless:home-body-->', homeBody(content, kabar, now, viewFor(lang)))
    // Saringan pra-paint kotak cabang & banner: di <head> sebelum stylesheet (lihat kabarPrepaintScript)
    .replace('<!--cutless:kabar-prepaint-->', kabarVisible(bundle.settings) ? kabarPrepaintTag() : '')
    .replace('<!--cutless:hero-preload-->', heroPreload(bundle.hero, meta));
  // Halaman /cuci-sepatu/: title, meta, Open Graph & ringkasan dari Partner Cuci Sepatu
  if (out.includes('%PRIVACY_TITLE%')) return privacyFill(out, bundle);
  if (out.includes('%REVIEW_TITLE%')) return reviewFill(out, bundle);
  return out.includes('%SHOE_TITLE%') ? shoeCareFill(out, bundle) : out;
}

const HEAD_REGION = /<!--cutless:head-start-->[\s\S]*?<!--cutless:head-end-->/;

/** Semua halaman yang dibangun & diindeks (sitemap.xml, daftar halaman klik-wa.json) */
function sitePages(bundle: ContentBundle, tips: TipSummary[], services: ServicePageSummary[] = [], kabar: KabarSummary[] = []): (string | { path: string; lastmod?: string })[] {
  return [
    '/',
    // Versi Inggris beranda: hanya saat Tampilkan versi bahasa Inggris aktif (mati = 301 ke beranda, tidak ada di sitemap)
    ...(bundle.settings.showEnglish ? [EN_HOME] : []),
    '/cabang/',
    PRIVACY_PATH,
    ...bundle.branches.map((b) => `/cabang/${b.slug}/`),
    ...(productsVisible(bundle.settings) ? [PRODUCTS_PATH] : []),
    // Halaman Review hanya saat aktif (mati → 301 ke beranda); isi widget tidak ikut (dimuat browser dari SociableKIT)
    ...(reviewPageVisible(bundle.settings) ? [REVIEW_PAGE_PATH] : []),
    // Halaman Cuci Sepatu hanya saat aktif (mati → 301 ke beranda)
    ...(shoeCareVisible(bundle.shoeCare, bundle.branches) ? [SHOE_CARE_PATH] : []),
    // Tips & Trik hanya saat aktif & ada artikel terbit; lastmod artikel = tanggal diperbarui/terbit
    ...(tipsVisible(bundle.settings) && tips.length ? tipsSitemapEntries(tips) : []),
    // Halaman layanan hanya saat aktif & ada halaman terbit; lastmod = Tanggal diperbarui (kosong = hari build)
    ...(servicePagesVisible(bundle.settings) ? servicesSitemapEntries(services) : []),
    // Kabar hanya saat aktif: /kabar/ (juga saat kosong) & setiap item terbit, termasuk yang sudah berakhir
    ...(kabarVisible(bundle.settings) ? kabarSitemapEntries(kabar) : []),
  ];
}

export function sitemap(bundle: ContentBundle, tips: TipSummary[] = [], services: ServicePageSummary[] = [], kabar: KabarSummary[] = []): string {
  const { siteUrl } = bundle.settings;
  const today = new Date().toISOString().slice(0, 10);
  const body = sitePages(bundle, tips, services, kabar)
    .map((u) => (typeof u === 'string' ? { path: u, lastmod: today } : u))
    .map((u) => `  <url><loc>${siteUrl}${u.path}</loc><lastmod>${u.lastmod ?? today}</lastmod></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/**
 * dist/klik-wa.json: nilai yang boleh disimpan hitungan klik WhatsApp (Worker /api/klik-wa menolak cabang/kapster lain;
 * halaman lain dicatat "lainnya"). Isinya hanya data yang memang tampil di situs (slug & nama cabang/kapster, path halaman).
 */
export function waClickAllowlist(bundle: ContentBundle, tips: TipSummary[] = [], services: ServicePageSummary[] = [], kabar: KabarSummary[] = []): WaClickAllowlist {
  return {
    branches: Object.fromEntries(bundle.branches.map((b) => [b.slug, b.name])),
    barbers: Object.fromEntries(bundle.barbers.map((b) => [barberKey(b.name), b.name]).filter(([key]) => key)),
    pages: [...new Set(sitePages(bundle, tips, services, kabar).map((u) => (typeof u === 'string' ? u : u.path)))],
  };
}

/** Halaman bertoggle di CMS: `rules` = aturan 301 saat mati (kosong = halaman aktif), `dir` = folder di dist/ */
function toggledPages(bundle: ContentBundle): { dir: string; rules: string[]; note: string }[] {
  return [
    { dir: 'cuci-sepatu', rules: shoeCareRedirects(shoeCareVisible(bundle.shoeCare, bundle.branches)), note: 'Halaman Cuci Sepatu mati (Pages CMS → Partner Cuci Sepatu → Tampilkan halaman)' },
    { dir: 'produk', rules: productsRedirects(productsVisible(bundle.settings)), note: 'Halaman Produk mati (Pages CMS → Pengaturan Situs → Tampilkan Produk)' },
    { dir: 'tips', rules: tipsRedirects(tipsVisible(bundle.settings)), note: 'Halaman Tips & Trik mati (Pages CMS → Pengaturan Situs → Tampilkan Tips & Trik)' },
    { dir: 'layanan', rules: servicePagesRedirects(servicePagesVisible(bundle.settings)), note: 'Halaman layanan mati (Pages CMS → Pengaturan Situs → Tampilkan halaman layanan)' },
    { dir: 'review', rules: reviewPageRedirects(reviewPageVisible(bundle.settings)), note: 'Halaman Review mati (Pages CMS → Pengaturan Situs → Tampilkan halaman Review)' },
    { dir: 'kabar', rules: kabarRedirects(kabarVisible(bundle.settings)), note: 'Halaman Kabar mati (Pages CMS → Pengaturan Situs → Tampilkan Kabar)' },
    { dir: 'en', rules: englishRedirects(Boolean(bundle.settings.showEnglish)), note: 'Versi bahasa Inggris mati (Pages CMS → Pengaturan Situs → Tampilkan versi bahasa Inggris)' },
  ];
}

/** Isi dist/_redirects: aturan 301 halaman yang dimatikan ditambahkan setelah isi `current` (idempoten) */
export function withDisabledRedirects(current: string, bundle: ContentBundle): string {
  let out = current;
  for (const p of toggledPages(bundle)) {
    if (p.rules.length && !out.includes(p.rules[0])) out = `${out.trimEnd()}\n# ${p.note}\n${p.rules.join('\n')}\n`;
  }
  return out;
}

/**
 * dist/ulasan-config.json: mode balasan ulasan, nama cabang, dan template untuk Worker (worker/ulasan/). Mengubah mode
 * atau template di Pages CMS berlaku setelah build berikutnya.
 */
export function reviewConfig(bundle: ContentBundle): ReviewConfig {
  return { mode: bundle.settings.reviewReplyMode, branches: Object.fromEntries(bundle.branches.map((b) => [b.slug, b.name])), reply: bundle.reviewReplies };
}

/**
 * dist/booking-bot.json: data situs untuk bot booking WhatsApp (cabang Aktif, layanan & harga, kapster, jam buka, pengumuman
 * Tutup/Jam Khusus, teks CMS). null = toggle Bot booking WhatsApp mati: berkas TIDAK dibuat, Worker menganggap bot mati.
 */
export function bookingBotConfig(bundle: ContentBundle): BotConfig | null {
  const bot = bundle.settings.bookingBot;
  if (!bot.enabled) return null;
  const byOrder = <T extends { order?: number | null }>(a: T, b: T) => (a.order ?? 0) - (b.order ?? 0);
  const branches = bundle.branches.filter((b) => b.status === 'Aktif').sort(byOrder);
  const rank = (category: string) => PRICE_CATEGORIES.indexOf(category as (typeof PRICE_CATEGORIES)[number]);
  return {
    siteName: bundle.settings.siteName,
    privacyUrl: `${bundle.settings.siteUrl}${PRIVACY_PATH}`,
    greeting: bundle.settings.bookingBot.greetingMessage ?? '',
    received: bot.receivedMessage ?? '',
    confirmed: bot.confirmedMessage ?? '',
    rejected: bot.rejectedMessage ?? '',
    retentionDays: bot.retensiHari || DEFAULT_RETENTION_DAYS,
    branches: branches.map((b) => ({
      slug: b.slug,
      name: b.name,
      address: b.address ?? '',
      mapsUrl: b.googleMapsUrl ?? '',
      whatsapp: b.whatsappNumber,
      timezone: b.timezone,
      hours: b.openingHours.map((h) => ({ day: h.day, open: h.openTime ?? '', close: h.closeTime ?? '', closed: Boolean(h.isClosed) })),
    })),
    services: bundle.pricing
      .filter((p) => p.isActive !== false)
      .sort((a, b) => rank(a.category) - rank(b.category) || byOrder(a, b))
      .map((p) => ({
        name: p.name,
        category: p.category,
        price: p.price,
        priceFrom: Boolean(p.priceFrom),
        branchSlugs: p.branchSlugs ?? [],
        branchPrices: Object.fromEntries((p.branchPrices ?? []).map((x) => [x.branchSlug, x.price])),
      })),
    barbers: bundle.barbers
      .filter((b) => b.isActive !== false)
      .sort(byOrder)
      .map((b) => ({ name: b.name, branchSlug: b.branchSlug })),
    notices: bundle.announcements
      .filter((a) => a.isActive !== false && (a.type === 'Tutup' || a.type === 'Jam Khusus'))
      .map((a) => ({ type: a.type as 'Tutup' | 'Jam Khusus', message: a.message, start: a.startDate || null, end: a.endDate || null, branchSlugs: a.branchSlugs ?? [] })),
  };
}

export const robots = (bundle: ContentBundle, indexable: boolean) =>
  indexable
    ? `User-agent: *\nAllow: /\n\nSitemap: ${bundle.settings.siteUrl}/sitemap.xml\n`
    : '# Bukan produksi: jangan diindeks\nUser-agent: *\nDisallow: /\n';

/* ---------- Environment ---------- */

export type AppEnv = 'development' | 'staging' | 'production';
const ENV_TAG: Record<AppEnv, string> = { development: '[DEV] ', staging: '[STAGING] ', production: '' };

/** Token Cloudflare Web Analytics: 32 karakter heksadesimal (nilai lain diabaikan agar tidak menyisipkan HTML sembarang) */
export const ANALYTICS_TOKEN = /^[0-9a-f]{32}$/i;

/**
 * Token yang dipakai build: hanya build produksi (bukan dev server, staging, atau E2E) dengan token valid.
 * Selain itu '' = beacon tidak dipasang.
 */
export function analyticsTokenFor(env: AppEnv, isBuild: boolean, token: string | undefined): string {
  const t = (token ?? '').trim();
  return env === 'production' && isBuild && ANALYTICS_TOKEN.test(t) ? t : '';
}

export const ANALYTICS_BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';

/**
 * Beacon Cloudflare Web Analytics (snippet manual: <script defer src=beacon.min.js data-cf-beacon>, tanpa cookie) sebelum
 * </body>. Tag itu baru ditambahkan setelah event `load`: diukur di HP (360 px, 4G lambat), `defer` biasa berebut
 * bandwidth dengan gambar hero & menunda LCP ±100 ms; setelah `load` LCP sama dengan tanpa beacon. Beacon tetap
 * melaporkan kunjungan, LCP, & CLS (data performa browser tersimpan sejak awal). Tidak mengubah tata letak. Idempoten.
 */
export function withAnalytics(html: string, token: string): string {
  if (!ANALYTICS_TOKEN.test(token) || html.includes('cloudflareinsights')) return html;
  const config = JSON.stringify(JSON.stringify({ token }));
  const beacon = `<script>addEventListener('load',function(){var s=document.createElement('script');s.defer=true;s.src='${ANALYTICS_BEACON_SRC}';s.setAttribute('data-cf-beacon',${config});document.body.appendChild(s)})</script>`;
  return html.replace('</body>', `    ${beacon}\n  </body>`);
}

/** Penanda environment di HTML (idempoten: aman dipanggil dua kali pada halaman yang sama) */
export function applyEnv(html: string, env: AppEnv, analyticsToken: string): string {
  if (env === 'production') return withAnalytics(html, analyticsToken);
  let out = html;
  if (!out.includes('name="robots"')) out = out.replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n    <meta name="robots" content="noindex, nofollow" />');
  if (!out.includes(`<title>${ENV_TAG[env]}`)) out = out.replace('<title>', `<title>${ENV_TAG[env]}`);
  return out;
}

const NOINDEX_HEADERS = '\n# Bukan produksi (ditambahkan saat build): jangan diindeks mesin pencari\n/*\n  X-Robots-Tag: noindex, nofollow\n';

/* ---------- Plugin ---------- */

const header = (title: string, n: number) => `\n✗ ${title} (${n} masalah). Perbaiki lewat Pages CMS atau file di src/content/:\n`;

export function contentPlugin(): Plugin {
  let root = process.cwd();
  let outDir = 'dist';
  let isBuild = false;
  let bundle: ContentBundle | undefined;
  let appEnv: AppEnv = 'production';
  let siteUrlOverride = '';
  let analyticsToken = '';
  let lenient = false;
  /** Build E2E: data uji tetap (e2e/fixtures/content.ts) untuk validasi, prerender, DAN bundle browser */
  let fixtures = false;
  /** Varian data uji (E2E_VARIANT, mis. "uniform" = Daftar Harga sama di semua cabang) */
  let variant: string | undefined;
  /** Masalah "siap tayang" terakhir (untuk badge DEV/STAGING) */
  let launchIssues: string[] = [];
  /** Pesan konten tidak valid terakhir di dev server (dikirim ulang ke browser yang baru terhubung) */
  let devError: string | null = null;
  /** Ukuran gambar (untuk preload hero), dibaca ulang tiap konten/gambar berubah */
  let imageMeta: ImageMeta = {};
  /** Artikel Tips & Trik (Terbit) terakhir yang lolos validasi */
  let tips: TipsResult = { errors: [], published: [], drafts: 0 };
  /** Artikel yang di-build: kosong bila Tampilkan Tips & Trik mati */
  const shownTips = () => (bundle && tipsVisible(bundle.settings) ? tips.published : []);
  /** Halaman Layanan (Terbit) terakhir yang lolos validasi */
  let services: ServicePagesResult = { errors: [], published: [], drafts: 0 };
  /** Halaman layanan yang di-build: kosong bila Tampilkan halaman layanan mati */
  const shownServices = () => (bundle && servicePagesVisible(bundle.settings) ? services.published : []);
  const serviceList = () => shownServices().map(serviceSummaryOf);
  /** Kabar, Promo & Acara (Terbit) terakhir yang lolos validasi */
  let kabar: KabarResult = { errors: [], published: [], drafts: 0 };
  /** Item yang di-build: kosong bila Tampilkan Kabar mati */
  const shownKabar = () => (bundle && kabarVisible(bundle.settings) ? kabar.published : []);
  const kabarList = () => shownKabar().map(kabarSummaryOf);
  /** Waktu build: diambil SEKALI per build (buildStart) untuk semua status aktif/berakhir; dev server memakai jam saat itu */
  let buildNow = Date.now();
  const now = () => (isBuild ? buildNow : Date.now());

  const refresh = async () => {
    const result = await loadContent(root, { fixtures, variant });
    imageMeta = await readImageMeta(root, fixtures);
    if (result.bundle && siteUrlOverride) {
      result.bundle = { ...result.bundle, settings: { ...result.bundle.settings, siteUrl: siteUrlOverride } };
    }
    bundle = result.bundle ?? bundle;
    launchIssues = result.bundle ? result.launch : launchIssues;
    // Tips & Trik dirender ulang dengan ukuran gambar (srcset, width/height); masalahnya sudah dilaporkan loadContent
    const next = processTips(await readTipFiles(root, fixtures), { exists: (url) => imageExists(root, url, fixtures), meta: imageMeta, bundle: result.bundle });
    if (!next.errors.length) tips = next;
    const nextServices = processServicePages(await readServicePageFiles(root, fixtures), { exists: (url) => imageExists(root, url, fixtures), meta: imageMeta, bundle: result.bundle });
    if (!nextServices.errors.length) services = nextServices;
    const nextKabar = processKabar(await readKabarFiles(root, fixtures), { exists: (url) => imageExists(root, url, fixtures), meta: imageMeta, bundle: result.bundle });
    if (!nextKabar.errors.length) kabar = nextKabar;
    return result;
  };

  const sendOverlay = (server: ViteDevServer) => {
    if (devError) server.ws.send({ type: 'error', err: { message: devError, stack: '', plugin: 'cutless-content' } });
  };

  const revalidate = async (server: ViteDevServer) => {
    const before = launchIssues.join('\n');
    const { errors, launch } = await refresh();
    devError = errors.length ? header('Konten tidak valid', errors.length) + errors.join('\n') : null;
    if (devError) server.config.logger.warn(devError);
    if (launch.length) server.config.logger.warn(header('Konten belum siap tayang', launch.length) + launch.join('\n'));
    if (devError) return sendOverlay(server);
    if (launchIssues.join('\n') !== before) {
      const mod = server.moduleGraph.getModuleById(RESOLVED_STATUS_ID);
      if (mod) server.moduleGraph.invalidateModule(mod);
      server.ws.send({ type: 'full-reload' });
    }
  };

  /** Halaman Tips dari template: daftar (semua/kategori, halaman ke-n) atau artikel; undefined = tidak ada */
  const tipsPage = (html: string, route: TipsRoute): string | undefined => {
    if (!bundle) return undefined;
    const list = shownTips().map(summaryOf);
    const site = bundle.settings;
    if (route.kind === 'article') {
      const t = shownTips().find((a) => a.slug === route.slug);
      if (!t) return undefined;
      const barber = bundle.barbers.find((b) => b.name === t.author);
      return html
        .replace(HEAD_REGION, tipHead(t, site, imageMeta, barber))
        .replace('<!--cutless:body-->', tipBody(t, list, barber))
        .replace('<!--cutless:tip-data-->', tipDataTag(t));
    }
    const { page, category } = route;
    const count = category ? list.filter((t) => t.category === category).length : list.length;
    // Kategori tanpa artikel terbit tidak punya halaman
    if ((category && !count) || page > tipsPageCount(count)) return undefined;
    return html
      .replace(HEAD_REGION, tipsIndexHead(list, site, page, `${site.siteUrl}${OG_IMAGE}`, category))
      .replace('<!--cutless:body-->', tipsIndexBody(list, page, category))
      .replace('<!--cutless:tip-data-->', '');
  };

  /** Halaman layanan dari template: daftar /layanan/ atau /layanan/<slug>/; undefined = tidak ada */
  const servicesPage = (html: string, route: ServicesRoute): string | undefined => {
    if (!bundle) return undefined;
    const list = serviceList();
    if (route.kind === 'index') {
      if (!list.length) return undefined;
      return html
        .replace(HEAD_REGION, servicesIndexHead(list, bundle))
        .replace('<!--cutless:body-->', servicesIndexBody(list, bundle))
        .replace('<!--cutless:service-data-->', '');
    }
    const p = shownServices().find((x) => x.slug === route.slug);
    if (!p) return undefined;
    return html
      .replace(HEAD_REGION, servicePageHead(p, bundle))
      .replace('<!--cutless:body-->', servicePageBody(p, list, bundle))
      .replace('<!--cutless:service-data-->', servicePageDataTag(p));
  };

  /** Halaman Kabar dari template: daftar /kabar/ (juga saat kosong) atau /kabar/<slug>/; undefined = tidak ada */
  const kabarPage = (html: string, route: KabarRoute): string | undefined => {
    if (!bundle) return undefined;
    const site = bundle.settings;
    if (route.kind === 'index') {
      const list = kabarList();
      return html
        .replace(HEAD_REGION, kabarIndexHead(list, site, `${site.siteUrl}${OG_IMAGE}`))
        .replace('<!--cutless:body-->', kabarIndexBody(list, now()))
        .replace('<!--cutless:kabar-data-->', '');
    }
    const a = shownKabar().find((x) => x.slug === route.slug);
    if (!a) return undefined;
    return html
      .replace(HEAD_REGION, kabarHead(a, site, bundle.branches, imageMeta))
      .replace('<!--cutless:body-->', kabarBody(a, bundle.branches, now()))
      .replace('<!--cutless:kabar-data-->', kabarDataTag(a));
  };

  /** Tulis dist/<dir>/index.html hasil prerender (undefined = halaman tidak ada, dilewati) */
  const writePage = async (dir: string, page: string | undefined) => {
    if (!page) return;
    await mkdir(path.join(outDir, dir), { recursive: true });
    await writeFile(path.join(outDir, dir, 'index.html'), applyEnv(page, appEnv, analyticsToken));
  };

  /** dist/layanan/index.html (template) → /layanan/<slug>/, lalu /layanan/ */
  const prerenderServices = async () => {
    const template = path.join(outDir, 'layanan', 'index.html');
    if (!bundle || !servicePagesVisible(bundle.settings) || !existsSync(template)) return;
    const html = await readFile(template, 'utf8');
    for (const p of shownServices()) await writePage(path.join('layanan', p.slug), servicesPage(html, { kind: 'page', slug: p.slug }));
    await writePage('layanan', servicesPage(html, { kind: 'index' }));
    console.log(`✓ Halaman layanan: ${shownServices().length} halaman diprerender (${services.drafts} draf tidak di-build)`);
  };

  /** dist/tips/index.html (template) → /tips/, /tips/halaman/<n>/, /tips/<slug>/ */
  const prerenderTips = async () => {
    const template = path.join(outDir, 'tips', 'index.html');
    if (!bundle || !tipsVisible(bundle.settings) || !existsSync(template)) return;
    const html = await readFile(template, 'utf8');
    const list = shownTips().map(summaryOf);
    const dirOf = (p: string) => p.split('/').filter(Boolean).join(path.sep);
    // Daftar semua & per kategori (hanya kategori yang punya artikel terbit), lalu artikel; /tips/ terakhir (template)
    const lists = [undefined, ...tipCategoriesOf(list)].flatMap((category) => {
      const count = category ? list.filter((t) => t.category === category).length : list.length;
      return Array.from({ length: tipsPageCount(count) }, (_, i) => ({ category, page: i + 1 }));
    });
    for (const r of lists.filter((x) => x.category || x.page > 1)) await writePage(dirOf(tipsPagePath(r.page, r.category)), tipsPage(html, { kind: 'index', ...r }));
    for (const t of shownTips()) await writePage(path.join('tips', t.slug), tipsPage(html, { kind: 'article', slug: t.slug }));
    await writePage('tips', tipsPage(html, { kind: 'index', page: 1 }));
    console.log(`✓ Tips & Trik: ${shownTips().length} artikel, ${tipCategoriesOf(list).length} kategori diprerender (${tips.drafts} draf tidak di-build)`);
  };

  /** dist/kabar/index.html (template) → /kabar/<slug>/, lalu /kabar/ (tanpa paginasi) */
  const prerenderKabar = async () => {
    const template = path.join(outDir, 'kabar', 'index.html');
    if (!bundle || !kabarVisible(bundle.settings) || !existsSync(template)) return;
    const html = await readFile(template, 'utf8');
    for (const a of shownKabar()) await writePage(path.join('kabar', a.slug), kabarPage(html, { kind: 'item', slug: a.slug }));
    await writePage('kabar', kabarPage(html, { kind: 'index' }));
    console.log(`✓ Kabar, Promo & Acara: ${shownKabar().length} item diprerender (${kabar.drafts} draf tidak di-build)`);
  };

  return {
    name: 'cutless-content',
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
      isBuild = config.command === 'build';
      // .env.<mode> (+ variabel proses, yang selalu menang): VITE_APP_ENV, VITE_SITE_URL, CONTENT_CHECK, ...
      const env = loadEnv(config.mode, config.envDir || config.root, '');
      appEnv = (['development', 'staging', 'production'] as const).find((e) => e === env.VITE_APP_ENV)
        ?? (config.mode === 'production' ? 'production' : 'development');
      siteUrlOverride = (env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '');
      analyticsToken = analyticsTokenFor(appEnv, isBuild, env.VITE_CF_ANALYTICS_TOKEN);
      if (isBuild && appEnv === 'production' && (env.VITE_CF_ANALYTICS_TOKEN ?? '').trim() && !analyticsToken) {
        console.warn('• VITE_CF_ANALYTICS_TOKEN bukan token Web Analytics (32 karakter heksadesimal): beacon tidak dipasang');
      }
      // Build produksi SELALU ketat: konten belum siap tayang → build gagal → Workers Builds tidak menjalankan deploy,
      // versi yang tayang tetap versi sebelumnya. CONTENT_CHECK=warn (mis. terpasang di Cloudflare) diabaikan.
      if (isBuild && appEnv === 'production' && env.CONTENT_CHECK === 'warn') {
        console.warn('• CONTENT_CHECK=warn diabaikan: build produksi selalu memakai cek siap tayang strict');
      }
      lenient = !(isBuild && appEnv === 'production') && (env.CONTENT_CHECK || (appEnv === 'production' ? 'strict' : 'warn')) === 'warn';
      fixtures = env.E2E_FIXTURES === '1';
      variant = env.E2E_VARIANT || undefined;
      if (fixtures && appEnv === 'production') throw new Error('E2E_FIXTURES tidak boleh dipakai untuk build produksi');
      if (isBuild) console.log(`• Environment: ${appEnv} · siteUrl: ${siteUrlOverride || '(Pengaturan Situs)'} · cek siap tayang: ${lenient ? 'warn' : 'strict'}${fixtures ? ' · DATA UJI E2E' : ''}`);
    },

    async buildStart() {
      buildNow = Date.now();
      const { errors, launch } = await refresh();
      if (errors.length) {
        const message = header('Konten tidak valid', errors.length) + errors.join('\n');
        if (isBuild) this.error(message);
        devError = message;
        this.warn(message);
      }
      if (launch.length) {
        const message =
          header('Konten belum siap tayang', launch.length) +
          launch.join('\n') +
          (lenient ? `\n  (CONTENT_CHECK=warn [${appEnv}]: hanya peringatan. Produksi memakai strict: build akan gagal)` : '');
        if (isBuild && !lenient) this.error(message);
        else this.warn(message);
      }
    },

    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
      if (id === STATUS_ID) return RESOLVED_STATUS_ID;
      if (id === TIPS_VIRTUAL_ID) return RESOLVED_TIPS_ID;
      if (id === SERVICES_VIRTUAL_ID) return RESOLVED_SERVICES_ID;
      if (id === KABAR_VIRTUAL_ID) return RESOLVED_KABAR_ID;
      return null;
    },
    async load(id) {
      // Build E2E: import src/content/<file>.json di kode browser juga memakai data uji
      if (fixtures) {
        const file = path.relative(path.join(root, 'src', 'content'), id.split('?')[0]);
        if (file.endsWith('.json') && !file.includes(path.sep) && !file.startsWith('..')) {
          const data = JSON.parse(await readFile(id.split('?')[0], 'utf8'));
          return JSON.stringify(applyE2EFixtures(file, data, variant));
        }
      }
      if (id === RESOLVED_STATUS_ID) {
        return `export default ${JSON.stringify({ issues: appEnv === 'production' ? [] : launchIssues })};`;
      }
      // Ringkasan artikel terbit (tanpa isi): /tips/, Tips Terbaru di beranda, artikel terkait
      if (id === RESOLVED_TIPS_ID) return `export default ${JSON.stringify(shownTips().map(summaryOf))};`;
      // Ringkasan halaman layanan terbit (tanpa isi): /layanan/, link "Selengkapnya", layanan di halaman cabang
      if (id === RESOLVED_SERVICES_ID) return `export default ${JSON.stringify(serviceList())};`;
      // Ringkasan Kabar terbit (tanpa isi), termasuk yang sudah berakhir: browser menyaring dengan jam pengunjung
      if (id === RESOLVED_KABAR_ID) return `export default ${JSON.stringify(kabarList())};`;
      if (id !== RESOLVED_ID) return null;
      return `export default ${JSON.stringify(await readImageMeta(root, fixtures))};`;
    },

    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        let out = fillHtml(html, bundle, imageMeta, serviceList(), kabarList(), now());
        // Dev server: /cabang/<slug>/ memakai head cabang tersebut
        const slug = ctx.originalUrl?.match(BRANCH_ROUTE)?.[1];
        const branch = slug && bundle?.branches.find((b) => b.slug === slug);
        if (branch && bundle) {
          out = out.replace(HEAD_REGION, branchHead(branch, bundle, serviceList())).replace('<!--cutless:body-->', branchBody(branch, bundle, serviceList(), kabarList(), now()));
        }
        // Dev server: /layanan/... memakai head & ringkasan halaman itu (build: closeBundle)
        const servicesRoute = !isBuild && out.includes('<!--cutless:service-data-->') ? parseServicesPath(ctx.originalUrl?.split(/[?#]/)[0] ?? '') : undefined;
        if (servicesRoute && bundle) out = servicesPage(out, servicesRoute) ?? out;
        // Dev server: /tips/... memakai head & ringkasan halaman itu (build: closeBundle)
        const tipsRoute = !isBuild && out.includes('<!--cutless:tip-data-->') ? parseTipsPath(ctx.originalUrl?.split(/[?#]/)[0] ?? '') : undefined;
        if (tipsRoute && bundle) out = tipsPage(out, tipsRoute) ?? out;
        // Dev server: /kabar/... memakai head & ringkasan halaman itu (build: closeBundle)
        const kabarRoute = !isBuild && out.includes('<!--cutless:kabar-data-->') ? parseKabarPath(ctx.originalUrl?.split(/[?#]/)[0] ?? '') : undefined;
        if (kabarRoute && bundle) out = kabarPage(out, kabarRoute) ?? out;
        // Overlay statis penutup ringkasan prerender (hanya bila Tampilkan animasi pembuka aktif); semua halaman prerender berasal dari template ini
        return withBootOverlay(applyEnv(out, appEnv, analyticsToken), { enabled: !!bundle && bootOverlayEnabled(bundle.settings), mark: site.logo.mark });
      },
    },

    generateBundle() {
      if (!bundle) return;
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(bundle, shownTips(), serviceList(), kabarList()) });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots(bundle, appEnv === 'production') });
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt(bundle, shownTips(), serviceList(), kabarList(), now()) });
      this.emitFile({ type: 'asset', fileName: WA_CLICK_ALLOWLIST_PATH.slice(1), source: JSON.stringify(waClickAllowlist(bundle, shownTips(), serviceList(), kabarList())) });
      this.emitFile({ type: 'asset', fileName: REVIEW_CONFIG_PATH.slice(1), source: JSON.stringify(reviewConfig(bundle)) });
      // Bot booking: hanya bila toggle aktif; tanpa berkas ini webhook & /booking/ dianggap mati
      const botConfig = bookingBotConfig(bundle);
      if (botConfig) this.emitFile({ type: 'asset', fileName: BOT_CONFIG_PATH.slice(1), source: JSON.stringify(botConfig) });
    },

    /** Prerender halaman per cabang dari dist/cabang/index.html */
    async closeBundle() {
      if (!isBuild || !bundle) return;
      if (fixtures && existsSync(path.join(root, FIXTURE_PUBLIC))) await cp(path.join(root, FIXTURE_PUBLIC), outDir, { recursive: true });
      // Staging: header X-Robots-Tag dari Worker (static assets membaca dist/_headers)
      const headersFile = path.join(outDir, '_headers');
      if (appEnv !== 'production' && existsSync(headersFile)) {
        const current = await readFile(headersFile, 'utf8');
        if (!current.includes('X-Robots-Tag')) await writeFile(headersFile, current.trimEnd() + '\n' + NOINDEX_HEADERS);
      }
      // Halaman yang dimatikan di CMS: HTML-nya dihapus dari dist/ & URL-nya dialihkan 301 ke beranda
      for (const p of toggledPages(bundle)) if (p.rules.length) await rm(path.join(outDir, p.dir), { recursive: true, force: true });
      const redirectsFile = path.join(outDir, '_redirects');
      const current = existsSync(redirectsFile) ? await readFile(redirectsFile, 'utf8') : '';
      const redirects = withDisabledRedirects(current, bundle);
      if (redirects !== current) await writeFile(redirectsFile, redirects);
      await prerenderTips();
      await prerenderServices();
      await prerenderKabar();
      // dist/404.html disalin apa adanya dari public/: beacon Web Analytics ditambahkan di sini (hanya produksi)
      const notFound = path.join(outDir, '404.html');
      if (analyticsToken && existsSync(notFound)) await writeFile(notFound, withAnalytics(await readFile(notFound, 'utf8'), analyticsToken));
      if (analyticsToken) console.log('✓ Cloudflare Web Analytics dipasang (halaman prerender & 404)');
      const template = path.join(outDir, 'cabang', 'index.html');
      if (!existsSync(template)) return;
      const html = await readFile(template, 'utf8');
      for (const branch of bundle.branches) {
        const dir = path.join(outDir, 'cabang', branch.slug);
        await mkdir(dir, { recursive: true });
        const page = applyEnv(
          html.replace(HEAD_REGION, branchHead(branch, bundle, serviceList())).replace('<!--cutless:body-->', branchBody(branch, bundle, serviceList(), kabarList(), now())),
          appEnv,
          analyticsToken,
        );
        await writeFile(path.join(dir, 'index.html'), page);
      }
      // /cabang/ (daftar cabang) sendiri: ringkasan statis (template dipakai halaman cabang di atas)
      await writeFile(template, applyEnv(html.replace('<!--cutless:body-->', cabangIndexBody(bundle)), appEnv, analyticsToken));
      console.log(`✓ ${bundle.branches.length} halaman cabang diprerender`);
    },

    configureServer(server) {
      const contentDir = path.join(root, 'src', 'content');
      const uploadsDir = path.join(root, 'public', 'uploads');
      // /cabang/<slug>/ → template cabang (dev server; di produksi file statis hasil prerender)
      server.middlewares.use((req, _res, next) => {
        if (req.url && BRANCH_ROUTE.test(req.url)) req.url = '/cabang/index.html';
        else if (req.url && parseTipsPath(req.url.split(/[?#]/)[0]) && !req.url.startsWith('/tips/index.html')) req.url = '/tips/index.html';
        else if (req.url && parseServicesPath(req.url.split(/[?#]/)[0]) && !req.url.startsWith('/layanan/index.html')) req.url = '/layanan/index.html';
        else if (req.url && parseKabarPath(req.url.split(/[?#]/)[0]) && !req.url.startsWith('/kabar/index.html')) req.url = '/kabar/index.html';
        next();
      });
      server.watcher.add(uploadsDir);
      // Browser yang baru dibuka/di-refresh tetap melihat overlay bila konten masih tidak valid
      server.ws.on('connection', () => sendOverlay(server));
      server.watcher.on('all', (_event, file) => {
        if (file.startsWith(uploadsDir)) {
          void refresh();
          const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
          if (mod) server.moduleGraph.invalidateModule(mod);
          server.ws.send({ type: 'full-reload' });
        }
        if (file.startsWith(contentDir) && (file.endsWith('.json') || file.endsWith('.md'))) {
          void revalidate(server);
          const mods = [RESOLVED_TIPS_ID, RESOLVED_SERVICES_ID, RESOLVED_KABAR_ID].map((id) => server.moduleGraph.getModuleById(id)).filter((m) => m !== undefined);
          if (mods.length && file.endsWith('.md')) {
            for (const mod of mods) server.moduleGraph.invalidateModule(mod);
            server.ws.send({ type: 'full-reload' });
          }
        }
      });
    },
  };
}
