/**
 * Halaman /review/ (widget Google Reviews SociableKIT): toggle (default mati), ID widget, cabang sumber, cek peluncuran,
 * sitemap/llms.txt/menu/_redirects, ringkasan statis, kebijakan privasi, dan konfigurasi Pages CMS. Data uji (contentFixture
 * & berkas yang ditulis di sini), bukan isi CMS, dan tanpa jaringan.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { llmsTxt, reviewBody, sitemap, waClickAllowlist, withDisabledRedirects } from '../scripts/vite-content-plugin';
import { privacySections } from '../src/content/privacyPolicy';
import {
  REVIEW_PAGE_PATH,
  REVIEW_WIDGET_HOST,
  REVIEW_WIDGET_ID_PATTERN,
  REVIEW_WIDGET_SCRIPT_SRC,
  reviewBranchName,
  reviewCopy,
  reviewPageRedirects,
  reviewPageVisible,
  reviewWidgetActive,
  reviewWidgetIdOf,
} from '../src/content/reviewPage';
import { crossCheck, settingsSchema } from '../src/content/schema';
import { site as baseSite } from '../src/content/site';
import { buildSite } from '../src/lib/contentTransforms';
import type { CmsField } from './helpers/pagesCms';
import { contentFixture, rawFixture } from './helpers/contentFixture';

const SITE_URL = 'https://cutlesshairstudio.com';
const NOW = Date.parse('2026-11-06T10:00:00+07:00');
const GOOGLE = 'https://www.google.com/maps/place/uji';
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const bundleWith = (over: Record<string, unknown>) => {
  const base = contentFixture();
  return contentFixture({ settings: { ...base.settings, stats: { ...base.settings.stats, reviewsUrl: GOOGLE }, ...over } });
};
const parseSettings = (over: Record<string, unknown>) => settingsSchema.safeParse({ ...rawFixture.settings, ...over });

describe('kode embed pemilik (sumber format & domain skrip)', () => {
  it('alamat skrip & kelas wadah persis seperti kode embed asli', () => {
    // <div class="sk-ww-google-reviews" data-embed-id="25733790"></div><script src="https://widgets.sociablekit.com/google-reviews/widget.js" defer></script>
    expect(REVIEW_WIDGET_SCRIPT_SRC).toBe('https://widgets.sociablekit.com/google-reviews/widget.js');
    expect(new URL(REVIEW_WIDGET_SCRIPT_SRC).host).toBe(REVIEW_WIDGET_HOST);
  });

  it('ID widget asli dari kode embed lolos format', () => {
    expect(REVIEW_WIDGET_ID_PATTERN.test('25733790')).toBe(true);
  });
});

describe('toggle showReviewPage (default mati)', () => {
  it('default false bila kunci tidak ada; ID & cabang kosong', () => {
    const parsed = settingsSchema.parse(rawFixture.settings);
    expect(parsed.showReviewPage).toBe(false);
    expect(reviewPageVisible(parsed)).toBe(false);
    expect(reviewWidgetActive(parsed)).toBe(false);
  });

  it('mati: tidak ada di sitemap, llms.txt, daftar halaman klik WA, menu; /review & /review/* 301 ke beranda', () => {
    const bundle = bundleWith({ showReviewPage: false, reviewWidgetId: '25733790' });
    expect(sitemap(bundle)).not.toContain('/review');
    expect(llmsTxt(bundle, [], [], [], NOW)).not.toContain('/review');
    expect(waClickAllowlist(bundle).pages.some((p) => p.startsWith('/review'))).toBe(false);
    const settings = settingsSchema.parse({ ...rawFixture.settings, showReviewPage: false });
    expect(buildSite(settings, baseSite, []).nav.some((n) => n.href?.startsWith('/review'))).toBe(false);
    expect(buildSite(settings, baseSite, []).features.reviewPage).toBe(false);
    const out = withDisabledRedirects('/booking  /  301\n', bundle);
    for (const rule of reviewPageRedirects(false)) expect(out).toContain(rule);
    expect(out).toContain('/review    /   301');
    expect(withDisabledRedirects(out, bundle)).toBe(out);
  });

  it('aktif: sitemap, llms.txt, daftar klik WA, menu HP & footer (bukan navbar desktop); tanpa aturan 301', () => {
    const bundle = bundleWith({ showReviewPage: true, reviewWidgetId: '25733790', reviewWidgetBranch: 'cibubur' });
    expect(sitemap(bundle)).toContain(`<loc>${SITE_URL}${REVIEW_PAGE_PATH}</loc>`);
    expect(llmsTxt(bundle, [], [], [], NOW)).toContain(`- [Ulasan Google Cutless Uji Cibubur](${SITE_URL}/review/)`);
    expect(waClickAllowlist(bundle).pages).toContain('/review/');
    const settings = settingsSchema.parse({ ...rawFixture.settings, showReviewPage: true });
    expect(buildSite(settings, baseSite, []).nav).toContainEqual({ label: 'Ulasan', href: '/review/', desktop: false });
    expect(withDisabledRedirects('', bundle)).not.toContain('/review');
  });
});

describe('ID widget (hanya angka; domain skrip tidak bisa diisi lewat CMS)', () => {
  it.each(['25733790', '12345', '123456789012'])('"%s" lolos', (id) => {
    expect(parseSettings({ reviewWidgetId: id }).success).toBe(true);
    expect(reviewWidgetIdOf({ reviewWidgetId: id })).toBe(id);
  });

  it('kosong / tidak ada / spasi saja lolos dan dianggap tanpa widget', () => {
    for (const v of ['', undefined, null]) expect(parseSettings({ reviewWidgetId: v }).success).toBe(true);
    expect(reviewWidgetIdOf({ reviewWidgetId: '   ' })).toBe('');
  });

  it.each(['abc', '1234', '1234567890123', '2573 3790', '25733790"><script>', 'https://evil.example/x.js', '//evil.example', '25733790.js', '-25733790', '1e9999'])('"%s" ditolak dengan pesan Indonesia', (id) => {
    const r = parseSettings({ reviewWidgetId: id });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toMatch(/ID widget hanya berisi angka/);
    expect(reviewWidgetIdOf({ reviewWidgetId: id })).toBe('');
  });

  it('tidak ada field alamat/domain skrip: nilai tambahan dibuang skema', () => {
    const parsed = settingsSchema.parse({ ...rawFixture.settings, reviewWidgetId: '25733790', reviewWidgetScript: 'https://evil.example/x.js', reviewWidgetHost: 'evil.example' });
    expect(JSON.stringify(parsed)).not.toContain('evil.example');
    const fields = ((parse(read('.pages.yml')) as { content: { path: string; fields: CmsField[] }[] }).content.find((c) => c.path === 'src/content/settings.json')!).fields.map((f) => f.name);
    expect(fields.filter((n) => /script|host|domain|url/i.test(n) && n.startsWith('review'))).toEqual([]);
  });
});

describe('cabang sumber & cek peluncuran', () => {
  it('cabang valid dipetakan ke nama; kosong/tidak dikenal → tidak menyebut cabang', () => {
    const branches = contentFixture().branches;
    expect(reviewBranchName({ reviewWidgetBranch: 'cibubur' }, branches)).toBe('Cibubur');
    expect(reviewBranchName({ reviewWidgetBranch: '' }, branches)).toBeUndefined();
    expect(reviewBranchName({}, branches)).toBeUndefined();
    expect(reviewBranchName({ reviewWidgetBranch: 'tidak-ada' }, branches)).toBeUndefined();
  });

  it('crossCheck: slug cabang tidak dikenal = galat berpesan Indonesia', () => {
    const { errors } = crossCheck(bundleWith({ reviewWidgetBranch: 'tidak-ada' }));
    expect(errors.some((e) => e.file === 'settings.json' && /cabang "tidak-ada" tidak ada di branches\.json/.test(e.message))).toBe(true);
    expect(crossCheck(bundleWith({ reviewWidgetBranch: 'cibubur' })).errors).toEqual([]);
  });

  it('launch: toggle aktif + ID kosong = masalah; toggle aktif + ID = bersih; toggle mati + ID kosong = bersih', () => {
    const msg = (b: ReturnType<typeof bundleWith>) => crossCheck(b).launch.filter((l) => l.where === 'Tampilkan halaman Review');
    expect(msg(bundleWith({ showReviewPage: true, reviewWidgetId: '' }))).toHaveLength(1);
    expect(msg(bundleWith({ showReviewPage: true, reviewWidgetId: '' }))[0].message).toMatch(/ID widget SociableKIT kosong/);
    expect(msg(bundleWith({ showReviewPage: true, reviewWidgetId: '25733790' }))).toEqual([]);
    expect(msg(bundleWith({ showReviewPage: false, reviewWidgetId: '' }))).toEqual([]);
  });
});

describe('ringkasan statis /review/', () => {
  const full = bundleWith({ showReviewPage: true, reviewWidgetId: '25733790', reviewWidgetBranch: 'cibubur' });
  const count = (html: string, tag: string) => (html.match(new RegExp(`<${tag}[\\s>]`, 'g')) ?? []).length;

  it('satu <main>, satu <h1> yang menyebut cabang, pengantar, cakupan satu cabang, tautan Google, <noscript>', () => {
    const html = reviewBody(full);
    expect(count(html, 'main')).toBe(1);
    expect(count(html, 'h1')).toBe(1);
    expect(html).toContain('<h1>Ulasan Google Cutless Uji Cibubur</h1>');
    expect(html).toContain('hanya dari cabang Cibubur, bukan dari seluruh cabang');
    expect(html).toContain(`<a href="${GOOGLE}" target="_blank" rel="noopener noreferrer">Lihat semua ulasan di Google</a>`);
    expect(html).toMatch(/<noscript>.*<a href="https:\/\/www\.google\.com\/maps\/place\/uji"/);
  });

  it('tanpa skrip, tanpa wadah/ID/domain widget di HTML statis (widget hanya disisipkan browser)', () => {
    const html = reviewBody(full);
    expect(html).not.toMatch(/<script|sociablekit\.com|sk-ww|data-embed-id|25733790/i);
  });

  it('tanpa klaim jumlah atau rating', () => {
    const html = reviewBody(bundleWith({ ...full.settings, stats: { ...full.settings.stats, rating: 4.9, showRating: true, reviewCount: 300, showReviewCount: true } }));
    expect(html).not.toMatch(/\d+\s*ulasan|4[.,]9|bintang|rating/i);
  });

  it('cabang kosong → tidak menyebut cabang; link Google kosong → tautan hilang (juga di noscript)', () => {
    const html = reviewBody(bundleWith({ showReviewPage: true, reviewWidgetId: '25733790', stats: { ...contentFixture().settings.stats, reviewsUrl: '' } }));
    expect(html).toContain('<h1>Ulasan Google Cutless Uji</h1>');
    expect(html).not.toContain('Cibubur');
    expect(html).not.toContain('<a ');
  });

  it('ID kosong → hanya tautan Google, tanpa <noscript> widget', () => {
    const html = reviewBody(bundleWith({ showReviewPage: true, reviewWidgetId: '' }));
    expect(html).toContain('Lihat semua ulasan di Google');
    expect(html).not.toContain('<noscript>');
  });

  it('teks tidak lolos HTML mentah dari CMS (di-escape)', () => {
    const html = reviewBody(bundleWith({ showReviewPage: true, siteName: 'Uji <b>&</b>' }));
    expect(html).not.toContain('<b>');
    expect(html).toContain('Uji &lt;b&gt;&amp;&lt;/b&gt;');
  });

  it('meta description ≤ 160 karakter, dengan dan tanpa cabang (nama usaha terpanjang)', () => {
    const brand = 'N'.repeat(80);
    expect(reviewCopy.metaDescription(brand, 'C'.repeat(60)).length).toBeLessThanOrEqual(160);
    expect(reviewCopy.metaDescription(brand).length).toBeLessThanOrEqual(160);
    expect(reviewCopy.metaDescription('Cutless Hair Studio', 'Cibubur')).not.toContain('…');
  });

  it('template HTML: tanpa skrip pihak ketiga & tanpa preload/prefetch/dns-prefetch ke domain widget', () => {
    const t = read('review/index.html');
    expect(t).not.toMatch(/sociablekit\.com/i);
    expect(t).not.toMatch(/rel="(?:preconnect|dns-prefetch|prefetch)"/);
    expect(t.match(/<script/g)).toHaveLength(1);
    expect(t).toContain('src="/src/review.tsx"');
    // Tidak ada template lain yang menyebut domain widget (hanya dimuat di halaman ini)
    for (const f of ['index.html', 'cabang/index.html', 'kabar/index.html', 'produk/index.html', 'kebijakan-privasi/index.html']) expect(read(f), f).not.toMatch(/sociablekit\.com/i);
  });
});

describe('kebijakan privasi: butir widget SociableKIT hanya saat halaman Review aktif dengan widget', () => {
  const facts = { brand: 'Studio Uji', branches: ['Cibubur'], whatsapp: '0813-2220-932', email: '' };
  const text = (f: object) => privacySections({ ...facts, ...f }).flatMap((s) => [...s.paragraphs, ...(s.items ?? [])]).join('\n');

  it('aktif: menyebut /review/, SociableKIT, layanan pihak ketiga, & data teknis', () => {
    const t = text({ reviewWidget: true });
    expect(t).toMatch(/\/review\/ memuat widget ulasan Google dari SociableKIT, layanan pihak ketiga/);
    expect(t).toContain('data teknis kunjungan Anda dapat diterima SociableKIT');
  });

  it('mati/tidak ada: tidak menyebut SociableKIT', () => {
    expect(text({ reviewWidget: false })).not.toMatch(/SociableKIT/i);
    expect(text({})).not.toMatch(/SociableKIT/i);
  });
});

describe('Pages CMS (.pages.yml) selaras dengan skema', () => {
  const settings = ((parse(read('.pages.yml')) as { content: { path: string; fields: CmsField[] }[] }).content.find((c) => c.path === 'src/content/settings.json')!).fields;
  const field = (n: string) => settings.find((f) => f.name === n) as (CmsField & { pattern?: { regex: string }; options?: { values?: { name: string }[] } }) | undefined;

  it('showReviewPage boolean default mati; ID widget string berpola angka; cabang select dengan pilihan sinkron', () => {
    expect(field('showReviewPage')).toMatchObject({ type: 'boolean', default: false });
    expect(field('reviewWidgetId')).toMatchObject({ type: 'string' });
    const re = new RegExp(field('reviewWidgetId')!.pattern!.regex);
    for (const ok of ['', '25733790']) expect(re.test(ok), ok).toBe(true);
    for (const bad of ['abc', '1234', 'https://evil.example', '25733790x']) expect(re.test(bad), bad).toBe(false);
    expect(field('reviewWidgetBranch')).toMatchObject({ type: 'select' });
    expect(field('reviewWidgetBranch')!.options!.values!.map((v) => v.name)).toEqual(JSON.parse(read('src/content/branches.json')).sort((a: { order?: number }, b: { order?: number }) => (a.order ?? 0) - (b.order ?? 0)).map((b: { slug: string }) => b.slug));
  });
});
