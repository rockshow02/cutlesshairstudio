/**
 * Versi bahasa Inggris tahap 1 (/en/): pemetaan URL id ↔ en, hreflang timbal-balik, saklar mati (301, tanpa jejak di sitemap
 * & llms.txt), cek siap tayang strict untuk teks Inggris yang kosong, dan keselarasan daftar teks dengan Zod/.pages.yml.
 * Data uji (tests/helpers/contentFixture.ts + teks "EN ..." tulisan di sini), bukan isi CMS maupun terjemahan produksi.
 */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { branchPriceList, homeBody, homeMeta, hreflangLinks, ID_VIEW, llmsTxt, localizeBundle, sitemap, viewFor, waClickAllowlist, withDisabledRedirects } from '../scripts/vite-content-plugin';
import { copyGaps, copyLeaves, localizeCopy } from '../src/i18n/copy';
import { EN_DESCRIPTION_MAX, EN_TITLE_MAX, englishIssues } from '../src/i18n/enCheck';
import { EN_FILES, enGaps, enRows, localizeFile } from '../src/i18n/enContent';
import { alternatePath, englishRedirects, hasEquivalent, homePath, pathLang } from '../src/i18n/lang';
import { COPY_OBJECTS, copyFor } from '../src/i18n/sources';
import { buildTranslationDoc } from '../src/i18n/terjemahanDoc';
import { site as baseSite } from '../src/content/site';
import { buildSite } from '../src/lib/contentTransforms';
import { contentFixture } from './helpers/contentFixture';
import { e2eCopyOverlay, fillEnglishNode } from '../e2e/fixtures/content';

const SITE_URL = 'https://cutlesshairstudio.com';
/** Teks Inggris uji: penanda "EN " + teks Indonesia (bukan terjemahan) */
const OVERLAY = e2eCopyOverlay();

const withEnglish = (on: boolean) => contentFixture({ settings: { ...contentFixture().settings, showEnglish: on } });
/** Bundle dengan semua kolom <nama>En terisi data uji */
function filledBundle(on = true) {
  const b = withEnglish(on);
  const fill = <T,>(file: string, data: T): T => fillEnglishNode(EN_FILES[file].node, data as Record<string, unknown>) as T;
  const fillAll = <T,>(file: string, rows: T[]): T[] => rows.map((r) => fill(file, r));
  return {
    ...b,
    hero: fill('hero.json', b.hero),
    about: fill('about.json', b.about),
    studio: fill('studio.json', b.studio),
    cta: fill('cta.json', b.cta),
    services: fillAll('services.json', b.services),
    pricing: fillAll('pricing.json', b.pricing),
    faq: fill('faq.json', b.faq),
    settings: { ...fill('settings.json', b.settings), showEnglish: on },
  };
}

describe('pemetaan URL id ↔ en', () => {
  it('bahasa dari path: /en dan /en/... = Inggris, selain itu Indonesia (termasuk /enam/)', () => {
    expect(pathLang('/')).toBe('id');
    expect(pathLang('/en')).toBe('en');
    expect(pathLang('/en/')).toBe('en');
    expect(pathLang('/en/index.html')).toBe('en');
    expect(pathLang('/en/cabang/x/')).toBe('en');
    expect(pathLang('/enam/')).toBe('id');
    expect(pathLang('/cabang/cibubur/')).toBe('id');
  });

  it('padanan: hanya beranda ↔ /en/; halaman lain tidak punya padanan dan saklar ke beranda bahasa itu', () => {
    expect(hasEquivalent('/')).toBe(true);
    expect(hasEquivalent('/en/')).toBe(true);
    expect(hasEquivalent('/cabang/')).toBe(false);
    expect(alternatePath('/', 'en')).toBe('/en/');
    expect(alternatePath('/en/', 'id')).toBe('/');
    expect(alternatePath('/cabang/cibubur/', 'en')).toBe('/en/');
    expect(alternatePath('/en/apa-saja/', 'id')).toBe('/');
    expect(homePath('id')).toBe('/');
    expect(homePath('en')).toBe('/en/');
  });

  it('pemetaan timbal-balik: id → en → id kembali ke beranda yang sama', () => {
    expect(alternatePath(alternatePath('/', 'en'), 'id')).toBe('/');
    expect(alternatePath(alternatePath('/en/', 'id'), 'en')).toBe('/en/');
  });
});

describe('hreflang & meta halaman Inggris', () => {
  it('versi Inggris aktif: tiga tautan alternate (id, en, x-default) saling menunjuk', () => {
    const links = hreflangLinks(withEnglish(true));
    expect(links).toContain(`<link rel="alternate" hreflang="id" href="${SITE_URL}/" />`);
    expect(links).toContain(`<link rel="alternate" hreflang="en" href="${SITE_URL}/en/" />`);
    expect(links).toContain(`<link rel="alternate" hreflang="x-default" href="${SITE_URL}/" />`);
  });

  it('versi Inggris mati: tidak ada hreflang sama sekali', () => {
    expect(hreflangLinks(withEnglish(false))).toBe('');
  });

  it('meta beranda Inggris dari copyEn (site.seo.*) dengan {brand}/{cities} terisi; Indonesia tidak berubah', () => {
    const b = filledBundle();
    const en = homeMeta(b, 'en', OVERLAY);
    expect(en.title).toBe('EN Cutless Uji | Barbershop in Bogor & Cibubur');
    expect(en.description.startsWith('EN Cutless Uji, hair studio in Bogor & Cibubur')).toBe(true);
    expect(en.title.length).toBeLessThanOrEqual(EN_TITLE_MAX);
    expect(en.description.length).toBeLessThanOrEqual(EN_DESCRIPTION_MAX);
    const id = homeMeta(b, 'id', OVERLAY);
    expect(id.title).toContain('Barbershop & Hair Studio di');
  });
});

describe('lokalisasi data & salinan', () => {
  it('Indonesia: data & salinan apa adanya (objek yang sama)', () => {
    const b = filledBundle();
    expect(localizeFile('hero.json', b.hero, 'id')).toBe(b.hero);
    expect(localizeBundle(b, 'id')).toBe(b);
    expect(copyFor('id', OVERLAY)).toBe(COPY_OBJECTS);
  });

  it('Inggris: teks Inggris yang terisi menggantikan, yang kosong tetap Indonesia; daftar per indeks', () => {
    const hero = { ...withEnglish(true).hero, kickerEn: 'Hello', titleLinesEn: ['Line one', ''], subtitleEn: '   ' };
    const en = localizeFile('hero.json', hero, 'en');
    expect(en.kicker).toBe('Hello');
    expect(en.titleLines).toEqual(['Line one', hero.titleLines[1]]);
    expect(en.subtitle).toBe(hero.subtitle);
    expect(hero.kicker).not.toBe('Hello');
  });

  it('FAQ: jawaban Indonesia kosong = item tetap tersembunyi walau jawaban Inggris terisi', () => {
    const faq = { enabled: true, title: 'FAQ', items: [{ question: 'Q?', answer: '', answerEn: 'Hidden?', isActive: true, order: 1 }] };
    const en = localizeFile('faq.json', faq, 'en') as typeof faq;
    expect(en.items[0].answer).toBe('');
  });

  it('salinan antarmuka: overlay menggantikan, placeholder utuh; kunci tanpa isi tetap Indonesia', () => {
    const base = COPY_OBJECTS.branches;
    const en = localizeCopy('branches', base, { 'branches.labels.book': 'Book this branch', 'branches.labels.today': '  ' }, 'en');
    expect(en.labels.book).toBe('Book this branch');
    expect(en.labels.today).toBe(base.labels.today);
    expect(en.labels.openNow).toBe(base.labels.openNow);
    expect(base.labels.book).not.toBe('Book this branch');
  });

  it('daftar teks antarmuka dihitung dari objek salinan: kunci unik, tanpa merek/URL/penanda', () => {
    const leaves = copyLeaves(COPY_OBJECTS);
    expect(leaves.length).toBeGreaterThan(100);
    expect(new Set(leaves.map(([k]) => k)).size).toBe(leaves.length);
    const keys = leaves.map(([k]) => k);
    expect(keys).not.toContain('site.brandName');
    expect(keys.some((k) => k.startsWith('site.logo.'))).toBe(false);
    expect(keys.some((k) => /\.(href|url|icon)$/.test(k))).toBe(false);
    expect(keys).toContain('site.ui.bookNow');
    expect(keys).toContain('branches.labels.dayNames.1');
  });

  it('buildSite Inggris: fitur english, URL kanonis /en/, og:locale en_US, bahasa en', () => {
    const b = withEnglish(true);
    const copy = copyFor('en', OVERLAY);
    const en = buildSite(b.settings, copy.site, b.branches, { lang: 'en' });
    expect(en.lang).toBe('en');
    expect(en.features.english).toBe(true);
    expect(en.seo.url).toBe(`${SITE_URL}/en/`);
    expect(en.seo.locale).toBe('en_US');
    expect(en.ui.bookNow).toBe('EN Booking Sekarang');
    const id = buildSite(b.settings, baseSite, b.branches);
    expect(id.lang).toBe('id');
    expect(id.seo.url).toBe(`${SITE_URL}/`);
    expect(id.seo.locale).toBe('id_ID');
    expect(buildSite(withEnglish(false).settings, baseSite, b.branches).features.english).toBe(false);
  });

  it('pesan WhatsApp otomatis di /en/ memakai templat Inggris (nomor tetap dari data cabang)', () => {
    const b = withEnglish(true);
    const en = buildSite(b.settings, copyFor('en', OVERLAY).site, b.branches, { lang: 'en' });
    expect(en.whatsapp.templates.service.startsWith('EN Halo {brand}')).toBe(true);
    expect(en.whatsapp.templates.question).toBe('EN Halo {brand}, saya mau tanya-tanya dulu.');
    expect(en.whatsapp.number).toBe(b.settings.mainWhatsappNumber);
  });
});

describe('ringkasan statis /en/', () => {
  it('beranda Inggris memuat teks Inggris (judul, harga, FAQ, lokasi, hari)', () => {
    const b = localizeBundle(filledBundle(), 'en');
    const html = homeBody(b, [], Date.now(), viewFor('en', OVERLAY));
    expect(html).toContain('<p>EN Hair studio · Bogor &amp; Cibubur</p>');
    expect(html).toContain('<h1>EN Cut Less.<br />EN Style More.</h1>');
    expect(html).toContain(`<h2>${OVERLAY['pricing.heading.title'].replace(/&/g, '&amp;')}</h2>`);
    expect(html).toContain(`<caption>${OVERLAY['branches.labels.hoursCaption']}</caption>`);
    expect(html).toContain(`<th>${OVERLAY['branches.labels.dayNames.1']}</th>`);
    expect(html).toContain('<small>EN Start from</small>');
  });

  it('beranda Indonesia: keluaran sama persis dengan sebelum ada versi Inggris (tanpa lang="id", tanpa EN)', () => {
    const b = contentFixture();
    const html = homeBody(b, [], Date.now());
    expect(html).toBe(homeBody(b, [], Date.now(), ID_VIEW));
    expect(html).not.toContain('lang="id"');
    expect(html).not.toContain('EN ');
  });

  it('daftar harga Inggris memakai label Inggris dan tidak mengubah daftar Indonesia', () => {
    const b = contentFixture();
    const cibubur = b.branches.find((x) => x.slug === 'cibubur')!;
    expect(branchPriceList(cibubur, b)).toContain('Harga cabang Cibubur');
    expect(branchPriceList(cibubur, b, undefined, viewFor('en', OVERLAY))).toContain('EN Harga cabang Cibubur');
  });
});

describe('saklar mati (default) vs aktif', () => {
  it('mati: /en/ tidak ada di sitemap, llms.txt, & daftar halaman klik WA; aturan 301 /en dan /en/* ke beranda', () => {
    const b = withEnglish(false);
    expect(sitemap(b)).not.toContain('/en/');
    expect(llmsTxt(b)).not.toContain('/en/');
    expect(waClickAllowlist(b).pages).not.toContain('/en/');
    expect(englishRedirects(false)).toEqual(['/en  /  301', '/en/*  /  301']);
    const out = withDisabledRedirects('/booking  /  301\n', b);
    expect(out).toContain('/en  /  301');
    expect(out).toContain('/en/*  /  301');
    // idempoten: dijalankan lagi tidak menggandakan aturan
    expect(withDisabledRedirects(out, b)).toBe(out);
  });

  it('aktif: /en/ ada di sitemap, llms.txt, & halaman klik WA; tanpa aturan 301', () => {
    const b = withEnglish(true);
    expect(sitemap(b)).toContain(`<loc>${SITE_URL}/en/</loc>`);
    expect(llmsTxt(b)).toContain(`${SITE_URL}/en/`);
    expect(waClickAllowlist(b).pages).toContain('/en/');
    expect(englishRedirects(true)).toEqual([]);
    expect(withDisabledRedirects('/booking  /  301\n', b)).not.toContain('/en');
  });

  it('aturan yang sudah ada dengan awalan mirip "/en" (mis. /enam) tidak membatalkan 301 /en', () => {
    const out = withDisabledRedirects('/enam  /  301\n', withEnglish(false));
    expect(out).toContain('/en/*  /  301');
  });
});

describe('cek siap tayang strict untuk teks Inggris', () => {
  const content = (b: ReturnType<typeof withEnglish>) => b as unknown as Record<string, unknown>;
  const fill = (t: string) => t.replace('{brand}', 'Cutless Uji').replace('{cities}', 'Bogor & Cibubur');

  it('saklar mati: kolom Inggris kosong tidak jadi masalah', () => {
    const r = englishIssues(content(withEnglish(false)), {}, COPY_OBJECTS, false, fill);
    expect(r.launch).toEqual([]);
    expect(r.errors).toEqual([]);
  });

  it('saklar aktif + kolom Inggris & teks antarmuka kosong: masalah launch per berkas (build produksi strict gagal)', () => {
    const r = englishIssues(content(withEnglish(true)), {}, COPY_OBJECTS, true, fill);
    const files = r.launch.map((i) => i.file);
    expect(files).toEqual(expect.arrayContaining(['hero.json', 'about.json', 'cta.json', 'pricing.json', 'copyEn.json']));
    expect(r.launch.find((i) => i.file === 'hero.json')!.message).toMatch(/^\d+ teks belum ada versi Inggris/);
    expect(r.launch.find((i) => i.file === 'copyEn.json')!.message).toContain('docs/terjemahan-en.md');
  });

  it('saklar aktif + semua terisi: tidak ada masalah', () => {
    const r = englishIssues(content(filledBundle()), OVERLAY, COPY_OBJECTS, true, fill);
    expect(r).toEqual({ errors: [], launch: [] });
  });

  it('satu teks Inggris dikosongkan = satu masalah yang menyebut lokasinya; item nonaktif & FAQ mati diabaikan', () => {
    const b = filledBundle();
    const hero = { ...b.hero, titleLinesEn: [b.hero.titleLinesEn![0], ''] };
    const gaps = enGaps('hero.json', hero);
    expect(gaps.map((g) => g.where)).toEqual(['titleLines[2]']);
    const off = { ...b.pricing[0], isActive: false, nameEn: '' };
    expect(enGaps('pricing.json', [off])).toEqual([]);
    expect(enGaps('faq.json', { enabled: false, title: 'FAQ', items: [] })).toEqual([]);
  });

  it('salah ketik di copyEn.json selalu error (juga saat saklar mati): kunci tak dikenal & placeholder berbeda', () => {
    const r = englishIssues(content(withEnglish(false)), { 'branches.labels.bok': 'x', 'branches.labels.yourBranch': 'Your branch' }, COPY_OBJECTS, false, fill);
    expect(r.errors.map((e) => e.where).sort()).toEqual(['branches.labels.bok', 'branches.labels.yourBranch']);
    expect(r.errors.find((e) => e.where === 'branches.labels.yourBranch')!.message).toContain('{branch}');
  });

  it('meta SEO Inggris melebihi batas (title 70, description 160) = error', () => {
    const r = englishIssues(content(withEnglish(false)), { 'site.seo.title': `{brand} {cities} ${'x'.repeat(60)}`, 'site.seo.description': `{brand} {cities} ${'y'.repeat(150)}` }, COPY_OBJECTS, false, fill);
    expect(r.errors.map((e) => e.where)).toEqual(['site.seo.title', 'site.seo.description']);
  });

  it('copyGaps menghitung kunci kosong dan mengabaikan yang terisi', () => {
    const all = copyLeaves(COPY_OBJECTS).length;
    expect(copyGaps(COPY_OBJECTS, {})).toHaveLength(all);
    expect(copyGaps(COPY_OBJECTS, OVERLAY)).toHaveLength(0);
  });
});

describe('daftar teks Inggris selaras dengan Pages CMS & Zod', () => {
  type Field = { name: string; type: string; required?: boolean; list?: unknown; fields?: Field[]; options?: { maxlength?: number } };
  const config = parse(readFileSync('.pages.yml', 'utf8')) as { content: { path: string; fields: Field[] }[] };

  it('setiap kolom <nama>En punya field CMS opsional dengan maxlength sama, di item/objek yang sama dengan kolom Indonesianya', () => {
    const problems: string[] = [];
    const check = (file: string, fields: Field[], node: (typeof EN_FILES)[string]['node'], at: string) => {
      for (const t of node.texts ?? []) {
        const id = fields.find((f) => f.name === t.id);
        const en = fields.find((f) => f.name === t.en);
        if (!id) problems.push(`${at}.${t.id}: kolom Indonesia tidak ada`);
        if (!en) {
          problems.push(`${at}.${t.en}: kolom Inggris tidak ada di .pages.yml`);
          continue;
        }
        if (en.required) problems.push(`${at}.${t.en}: harus opsional`);
        if (en.options?.maxlength !== t.max) problems.push(`${at}.${t.en}: maxlength ${en.options?.maxlength} ≠ ${t.max}`);
        if (Boolean(en.list) !== Boolean(t.list)) problems.push(`${at}.${t.en}: list tidak sama`);
        if (id && en.type !== id.type) problems.push(`${at}.${t.en}: jenis ${en.type} ≠ ${id.type}`);
      }
      for (const it of node.items ?? []) {
        const parent = fields.find((f) => f.name === it.key);
        if (!parent?.fields) problems.push(`${at}.${it.key}: daftar objek tidak ada`);
        else check(file, parent.fields, it.node, `${at}.${it.key}`);
      }
    };
    for (const [file, spec] of Object.entries(EN_FILES)) {
      const entry = config.content.find((c) => c.path === `src/content/${file}`);
      if (!entry) problems.push(`${file}: tidak ada di .pages.yml`);
      else check(file, entry.fields, spec.node, file);
    }
    expect(problems).toEqual([]);
  });

  it('showEnglish ada di Pengaturan Situs, boolean, bawaan mati', () => {
    const settings = config.content.find((c) => c.path === 'src/content/settings.json')!;
    const field = settings.fields.find((f) => f.name === 'showEnglish') as Field & { default?: unknown };
    expect(field).toMatchObject({ type: 'boolean', default: false });
  });

  it('copyEn.json di repo hanya berisi kunci yang dikenal (teks Inggris produksi ditulis pemilik, bukan agen)', () => {
    const overlay = JSON.parse(readFileSync('src/content/copyEn.json', 'utf8')) as Record<string, string>;
    expect(Object.keys(overlay).filter((k) => !copyLeaves(COPY_OBJECTS).some(([p]) => p === k))).toEqual([]);
  });
});

describe('docs/terjemahan-en.md dihitung dari kode', () => {
  it('jumlah = teks antarmuka + teks konten; tiap berkas konten dihitung; kolom Inggris kosong', () => {
    const b = withEnglish(true);
    const content = Object.fromEntries(Object.keys(EN_FILES).map((f) => [f.replace('.json', ''), (b as unknown as Record<string, unknown>)[f.replace('.json', '')]]));
    const doc = buildTranslationDoc(COPY_OBJECTS, content, {});
    expect(doc.copyCount).toBe(copyLeaves(COPY_OBJECTS).length);
    const rows = Object.keys(EN_FILES).reduce((n, f) => n + enRows(f, content[f.replace('.json', '')]).length, 0);
    expect(doc.contentCount).toBe(rows);
    expect(doc.total).toBe(doc.copyCount + doc.contentCount);
    expect(doc.markdown).toContain(`**Total ${doc.total} teks**`);
    expect(doc.markdown).toContain('| `site.ui.bookNow` |');
    expect(doc.markdown).toMatch(/\| Booking Sekarang \| {2}\|/);
  });
});

describe('Worker & aset statis menyajikan /en/', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { assets: { run_worker_first: string[]; html_handling: string; not_found_handling: string } };

  it('/en/ langsung dari aset statis (tidak melewati Worker), trailing slash → dist/en/index.html', () => {
    const patterns = config.assets.run_worker_first;
    expect(patterns.some((p) => '/en/'.startsWith(p.replace(/\*$/, '')) || '/en'.startsWith(p.replace(/\*$/, '')))).toBe(false);
    expect(config.assets.html_handling).toBe('auto-trailing-slash');
  });

  it('public/_redirects bawaan tidak punya aturan /en (aturan 301 ditambahkan build hanya saat mati)', () => {
    expect(readFileSync('public/_redirects', 'utf8')).not.toMatch(/^\/en\b/m);
  });

  it('template en/index.html: lang en, canonical & og per bahasa', () => {
    const html = readFileSync('en/index.html', 'utf8');
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('%HOME_TITLE%');
    expect(html).toContain('rel="canonical" href="%HOME_URL%"');
    expect(html).toContain('<!--cutless:hreflang-->');
    expect(html).toContain('property="og:locale" content="en_US"');
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>');
  });
});
