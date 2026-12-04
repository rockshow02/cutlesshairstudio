import { expect, type Page } from '@playwright/test';
import { E2E_BRANCHES, E2E_KABAR } from './fixtures/content';
import { clsOf, parseWa, test } from './helpers';
import { requiredEventProps } from '../tests/helpers/eventJsonLd';

/**
 * Kabar, Promo & Acara mengikuti Tampilkan Kabar & Tampilkan banner saat build (item uji e2e/fixtures/content.ts →
 * E2E_KABAR, tanggal tetap: 2020 = berakhir, 2099 = aktif/akan datang):
 * - build bawaan (Worker, :8787): mati → /kabar* 301 ke beranda, tidak di menu/sitemap/llms.txt, tanpa kotak & banner;
 * - varian uniform (:8788): aktif → daftar tiga grup, detail per jenis, tombol WhatsApp, kotak di halaman cabang, banner.
 * Kedaluwarsa di browser diuji dengan jam browser 1 Januari 2100 (semua item 2099 sudah berakhir) walau HTML statis
 * hasil build masih memuatnya. Dijalankan di HP 360 px & desktop.
 */
test.skip(!!process.env.E2E_BASE_URL, 'butuh build E2E (data uji)');

const UNIFORM_URL = 'http://localhost:8788';
const K = E2E_KABAR;
type Item = (typeof K)[keyof typeof K];
const detail = (k: Item) => `/kabar/${k.slug}/`;
const PUBLISHED = Object.values(K).filter((k) => k !== K.draf);
/** Semua item 2099 sudah berakhir; build (dan HTML statis) dibuat dengan jam sekarang */
const AFTER_ALL = new Date('2100-01-01T00:00:00+07:00');

const ACTIVE = [K.acaraCabang, K.acaraTempatLain, K.promoLima, K.promoCibubur2, K.promoSemua, K.promoDua, K.promoAkanDatang, K.promoCibubur];
const NEWS = [K.kabarGambar, K.kabar];
const ENDED = [K.acaraLewat, K.promoLewat];
const GROUPS = { active: 'Sedang berlangsung & akan datang', news: 'Kabar terbaru', ended: 'Sudah berakhir' };

const titles = (k: Item[]) => k.map((x) => x.title);
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
/** Judul kartu yang terlihat di dalam wadah */
const visibleTitles = (page: Page, scope: string) =>
  page.locator(`${scope} li h3`).evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.textContent?.trim()));
const boxOf = (page: Page) => page.getByRole('region', { name: 'Promo & acara', exact: true });
const bannerOf = (page: Page) => page.getByRole('complementary', { name: 'Kabar, Promo & Acara' });

async function open(page: Page, path: string, base = UNIFORM_URL) {
  await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.prerender')).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator('main h1').first()).toBeVisible();
}

/** Tidak ada scroll horizontal (scrollingElement, sesuai permintaan pemilik) */
async function expectNoScrollX(page: Page) {
  const r = await page.evaluate(() => ({ scroll: document.scrollingElement!.scrollWidth, inner: window.innerWidth }));
  expect(r.scroll, `scrollWidth ${r.scroll} > innerWidth ${r.inner}`).toBeLessThanOrEqual(r.inner);
}

/** JSON-LD dari HTML hasil build (tanpa JavaScript) */
async function jsonLdOf(page: Page, path: string): Promise<Record<string, unknown>[]> {
  const html = await (await page.request.get(`${UNIFORM_URL}${path}`)).text();
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
}

/* ---------- Toggle mati (build bawaan) ---------- */

test('Tampilkan Kabar mati: /kabar* 301 ke beranda, tanpa menu, sitemap, llms.txt, kotak cabang, & banner', async ({ request, page, isMobile }) => {
  for (const path of ['/kabar', '/kabar/', detail(K.promoCibubur)]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(301);
    expect(new URL(res.headers()['location'], 'http://x').pathname, path).toBe('/');
  }
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/kabar');
  expect(await (await request.get('/llms.txt')).text()).not.toMatch(/kabar/i);
  for (const b of Object.values(E2E_BRANCHES)) expect(await (await request.get(`/cabang/${b.slug}/`)).text(), b.slug).not.toContain('data-kabar');
  expect(await (await request.get('/')).text()).not.toContain('data-kabar');
  expect(await (await request.get('/')).text()).not.toContain('promo-panel');

  await open(page, '/', '');
  await expect(bannerOf(page)).toHaveCount(0);
  await expect(page.locator('#promo-panel')).toHaveCount(0);
  await expect(page.locator('footer').getByRole('link', { name: 'Kabar', exact: true })).toHaveCount(0);
  if (isMobile) {
    // Wadah yang sama dengan tes toggle-aktif; harus terbuka dulu supaya pemeriksaan tidak lolos hampa
    await page.getByRole('button', { name: 'Buka menu' }).click();
    await expect(page.locator('#mobile-menu')).toBeVisible();
    await expect(page.locator('#mobile-menu').getByRole('link', { name: 'Kabar', exact: true })).toHaveCount(0);
  }
  await expect(page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Kabar', exact: true })).toHaveCount(0);

  await open(page, `/cabang/${E2E_BRANCHES.cibubur.slug}/`, '');
  await expect(boxOf(page)).toHaveCount(0);
});

/* ---------- /kabar/ ---------- */

test('/kabar/: tiga grup berurutan, acara terdekat di atas, Draf tidak ada, "Mulai …" pada promo akan datang', async ({ page }) => {
  await open(page, '/kabar/');
  await expect(page.getByRole('heading', { level: 1, name: 'Kabar, Promo & Acara' })).toBeVisible();
  expect(await page.locator('#kabar section h2').allTextContents()).toEqual([GROUPS.active, GROUPS.news, GROUPS.ended]);
  expect(await group(page, GROUPS.active).locator('li h3').allTextContents()).toEqual(titles(ACTIVE));
  expect(await group(page, GROUPS.news).locator('li h3').allTextContents()).toEqual(titles(NEWS));
  expect(await group(page, GROUPS.ended).locator('li h3').allTextContents()).toEqual(titles(ENDED));
  await expect(page.getByText(K.draf.title)).toHaveCount(0);

  const upcoming = group(page, GROUPS.active).getByRole('listitem').filter({ hasText: K.promoAkanDatang.title });
  await expect(upcoming).toContainText('Mulai 1 Januari 2099');
  const ended = group(page, GROUPS.ended);
  await expect(ended.getByRole('listitem').filter({ hasText: K.promoLewat.title })).toContainText('Promo telah berakhir');
  await expect(ended.getByRole('listitem').filter({ hasText: K.acaraLewat.title })).toContainText('Acara telah selesai');
  // Kartu bergambar: alt dari CMS
  await expect(page.getByRole('img', { name: K.kabarGambar.imageAlt })).toBeVisible();
  await expect(page.locator('main')).toHaveCount(1);
  await expectNoScrollX(page);
});

test('/kabar/ tanpa JavaScript: semua item terbit ada di HTML statis, Draf tidak; halaman detail 200', async ({ request, isMobile }) => {
  test.skip(isMobile, 'pemeriksaan server');
  const html = await (await request.get(`${UNIFORM_URL}/kabar/`)).text();
  for (const k of PUBLISHED) {
    expect(html, k.slug).toContain(`<a href="${detail(k)}">${k.title}</a>`);
    expect((await request.get(`${UNIFORM_URL}${detail(k)}`)).status(), k.slug).toBe(200);
  }
  expect(html).not.toContain(K.draf.title);
  expect(html).not.toContain(K.draf.slug);
  const sitemap = await (await request.get(`${UNIFORM_URL}/sitemap.xml`)).text();
  expect(sitemap).toContain('/kabar/</loc>');
  for (const k of PUBLISHED) expect(sitemap).toContain(`/kabar/${k.slug}/</loc><lastmod>${k.publishedAt}</lastmod>`);
  expect(sitemap).not.toContain(K.draf.slug);
  const llms = await (await request.get(`${UNIFORM_URL}/llms.txt`)).text();
  for (const k of ACTIVE) expect(llms).toContain(`[${k.title}](${UNIFORM_URL}${detail(k)}): ${k.summary}`);
  for (const k of [...ENDED, ...NEWS, K.draf]) expect(llms).not.toContain(k.title);
});

test('/kabar/: saring cabang & jenis', async ({ page }) => {
  await open(page, '/kabar/');
  const select = page.locator('main select');
  await select.selectOption(E2E_BRANCHES.cibubur.slug);
  // Cibubur: item Bogor saja (acara di cabang Bogor, acara lewat Bogor) tersembunyi; "semua" & Cibubur tetap
  expect(await visibleTitles(page, 'main')).toEqual(titles([K.acaraTempatLain, K.promoLima, K.promoCibubur2, K.promoSemua, K.promoDua, K.promoAkanDatang, K.promoCibubur, ...NEWS, K.promoLewat]));
  await select.selectOption(E2E_BRANCHES.bogor.slug);
  expect(await visibleTitles(page, 'main')).toEqual(titles([K.acaraCabang, K.acaraTempatLain, K.promoLima, K.promoSemua, K.promoDua, K.promoAkanDatang, ...NEWS, ...ENDED]));

  await select.selectOption('');
  const kinds = page.getByRole('group', { name: 'Jenis' });
  await kinds.getByRole('button', { name: 'Acara', exact: true }).click();
  await expect(kinds.getByRole('button', { name: 'Acara', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await visibleTitles(page, 'main')).toEqual(titles([K.acaraCabang, K.acaraTempatLain, K.acaraLewat]));
  // Grup tanpa item terlihat ikut tersembunyi
  await expect(group(page, GROUPS.news)).toBeHidden();
  await kinds.getByRole('button', { name: 'Promo', exact: true }).click();
  expect(await visibleTitles(page, 'main')).toEqual(titles([K.promoLima, K.promoCibubur2, K.promoSemua, K.promoDua, K.promoAkanDatang, K.promoCibubur, K.promoLewat]));
  await kinds.getByRole('button', { name: 'Semua', exact: true }).click();
  expect(await visibleTitles(page, 'main')).toEqual(titles([...ACTIVE, ...NEWS, ...ENDED]));
});

/* ---------- Detail ---------- */

test('detail Kabar (gambar + alt) & Promo periode dengan dua tombol WhatsApp (satu per cabang)', async ({ page }) => {
  await open(page, detail(K.kabarGambar));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(K.kabarGambar.title);
  await expect(page.locator('main').getByText('Kabar', { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: K.kabarGambar.imageAlt })).toBeVisible();
  await expect(page.locator('main').getByText('Periode')).toHaveCount(0);
  // Isi Markdown: HTML mentah tampil sebagai teks, tidak dieksekusi
  expect(await page.evaluate(() => (window as unknown as { __kabarXss?: boolean }).__kabarXss)).toBeUndefined();
  await expectNoScrollX(page);

  await open(page, detail(K.promoDua));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(K.promoDua.title);
  await expect(page.locator('main')).toContainText('Periode Berlaku 1 Oktober 2026 – 30 Juni 2099');
  for (const b of [E2E_BRANCHES.bogor, E2E_BRANCHES.cibubur]) {
    const wa = parseWa((await page.getByRole('link', { name: `Booking di ${b.name}` }).getAttribute('href'))!);
    expect(wa.number, b.name).toBe(b.whatsappNumber);
    expect(wa.text).toBe(`Halo Kak! Saya tertarik dengan "${K.promoDua.title}" di Cutless Hair Studio cabang ${b.name}.`);
  }
  await expect(page.locator('main').getByRole('link', { name: /Booking/ })).toHaveCount(2);
  await expectNoScrollX(page);
});

test('detail Promo satu cabang: satu tombol ke WhatsApp cabang itu, judul di pesan', async ({ page }) => {
  await open(page, detail(K.promoCibubur));
  await expect(page.locator('main')).toContainText('Berlaku sampai 31 Desember 2099');
  const buttons = page.locator('main').getByRole('link', { name: /Booking/ });
  await expect(buttons).toHaveCount(1);
  await expect(buttons).toHaveText('Booking via WhatsApp');
  await expect(buttons).toHaveAttribute('target', '_blank');
  const wa = parseWa((await buttons.getAttribute('href'))!);
  expect(wa.number).toBe(E2E_BRANCHES.cibubur.whatsappNumber);
  expect(wa.text).toContain(`"${K.promoCibubur.title}"`);
  expect(wa.text).toContain(`cabang ${E2E_BRANCHES.cibubur.name}`);
  await expectNoScrollX(page);
});

test('detail Acara "Di cabang": waktu, lokasi = cabang + alamat cabang', async ({ page }) => {
  await open(page, detail(K.acaraCabang));
  const main = page.locator('main');
  await expect(main).toContainText('Mulai 20 Desember 2099, 10.00 WIB');
  await expect(main).toContainText('Waktu 20 Desember 2099, 10.00 WIB – 20 Desember 2099, 15.00 WIB');
  await expect(main).toContainText(`Lokasi ${E2E_BRANCHES.bogor.name}`);
  await expect(main).toContainText(E2E_BRANCHES.bogor.address);
  await expect(main).not.toContainText(E2E_BRANCHES.cibubur.address);
  const wa = parseWa((await main.getByRole('link', { name: 'Booking via WhatsApp' }).getAttribute('href'))!);
  expect(wa.number).toBe(E2E_BRANCHES.bogor.whatsappNumber);
  await expectNoScrollX(page);
});

test('detail Acara "Tempat lain": tempat, tautan peta, tombol pendaftaran https; semua cabang → pemilih cabang', async ({ page, context }) => {
  const a = K.acaraTempatLain;
  await open(page, detail(a));
  const main = page.locator('main');
  await expect(main).toContainText(`Lokasi ${a.venueName}, ${a.venueAddress}`);
  const map = main.getByRole('link', { name: 'Lihat di peta' });
  await expect(map).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\//);
  expect(decodeURIComponent((await map.getAttribute('href'))!)).toContain(`${a.venueName} ${a.venueAddress}`);
  await expect(map).toHaveAttribute('target', '_blank');
  await expect(map).toHaveAttribute('rel', /noopener/);
  const reg = main.getByRole('link', { name: 'Buka tautan acara' });
  await expect(reg).toHaveAttribute('href', a.linkUrl);
  await expect(reg).toHaveAttribute('target', '_blank');
  await expect(reg).toHaveAttribute('rel', /noopener/);
  await expectNoScrollX(page);

  await main.getByRole('link', { name: 'Booking via WhatsApp' }).click();
  const picker = page.getByRole('dialog', { name: 'Pilih cabang' });
  await expect(picker).toBeVisible();
  await picker.getByRole('button', { name: /Cibubur/ }).click();
  const popup = context.waitForEvent('page');
  await picker.getByRole('button', { name: /^Cibubur/ }).last().click();
  const wa = parseWa((await popup).url());
  expect(wa.number).toBe(E2E_BRANCHES.cibubur.whatsappNumber);
  expect(wa.text).toContain(`"${a.title}"`);
});

test('detail yang sudah berakhir: 200, label berakhir, tanpa tombol WhatsApp', async ({ page }) => {
  for (const [k, label] of [
    [K.promoLewat, 'Promo telah berakhir'],
    [K.acaraLewat, 'Acara telah selesai'],
  ] as const) {
    const res = await page.goto(`${UNIFORM_URL}${detail(k)}`, { waitUntil: 'domcontentloaded' });
    expect(res?.status(), k.slug).toBe(200);
    await expect(page.locator('.prerender')).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(k.title);
    await expect(page.locator('main')).toContainText(label);
    await expect(page.locator('main').getByRole('link', { name: /Booking/ })).toHaveCount(0);
    await expectNoScrollX(page);
  }
});

/* ---------- Kotak cabang & banner ---------- */

test('kotak "Promo & acara" di halaman cabang: aktif & akan datang untuk cabang itu atau semua, tanpa yang berakhir', async ({ page }) => {
  await open(page, `/cabang/${E2E_BRANCHES.cibubur.slug}/`);
  await expect(boxOf(page)).toBeVisible();
  expect(await boxOf(page).locator('li h3').allTextContents()).toEqual(titles([K.acaraTempatLain, K.promoLima, K.promoCibubur2, K.promoSemua, K.promoDua, K.promoAkanDatang, K.promoCibubur]));
  await expect(boxOf(page).getByRole('listitem').filter({ hasText: K.promoAkanDatang.title })).toContainText('Mulai 1 Januari 2099');
  await expect(boxOf(page).getByRole('link', { name: new RegExp(K.promoCibubur.title) })).toHaveAttribute('href', detail(K.promoCibubur));

  await open(page, `/cabang/${E2E_BRANCHES.bogor.slug}/`);
  expect(await boxOf(page).locator('li h3').allTextContents()).toEqual(titles([K.acaraCabang, K.acaraTempatLain, K.promoLima, K.promoSemua, K.promoDua, K.promoAkanDatang]));
  await expect(boxOf(page)).not.toContainText(K.promoCibubur.title);
  await expect(boxOf(page)).not.toContainText(K.draf.title);
  await expect(page.locator('main')).toHaveCount(1);
});

test('banner beranda menaut ke item aktif terdekat (acara)', async ({ page }) => {
  await open(page, '/');
  const banner = bannerOf(page);
  await expect(banner).toBeVisible();
  await expect(banner).toContainText(K.acaraCabang.title);
  await expect(banner).toContainText('Mulai 20 Desember 2099, 10.00 WIB');
  await expect(banner.getByRole('link')).toHaveAttribute('href', detail(K.acaraCabang));
  await expect(page.locator('main')).toHaveCount(1);
  await banner.getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${detail(K.acaraCabang)}$`));
});

/* ---------- Panel promo beranda (Tampilkan panel promo, varian uniform) ---------- */

const panelOf = (page: Page) => page.getByRole('region', { name: 'Promo yang sedang berlangsung', exact: true });
const panelTitles = (page: Page) => panelOf(page).locator('li h3').allTextContents();
const chooseBranch = (page: Page, slug: string) => page.addInitScript((v) => localStorage.setItem('cutless:branch', v), slug);
/** Promo "semua cabang" yang berakhir Feb/Mar 2099 sudah lewat; promoAkanDatang (mulai 1 Jan 2099) sudah berlangsung */
const APRIL_2099 = new Date('2099-04-01T00:00:00+07:00');
/** promoDua (sampai 30 Jun 2099) juga sudah lewat */
const JULY_2099 = new Date('2099-07-01T00:00:00+07:00');
const { cibubur, bogor } = E2E_BRANCHES;

test('panel promo: tepat di bawah Hero (sebelum banner), maks. 5 slide terurut, belum memilih cabang = semua cabang, tautan "Lihat semua promo"', async ({ page }) => {
  await open(page, '/');
  await expect(panelOf(page)).toBeVisible();
  // 5 promo berlangsung (Lima, Cibubur2, Semua, Dua, Cibubur) = batas panel; AkanDatang belum mulai; Acara & Kabar bukan Promo
  expect(await panelTitles(page)).toEqual(titles([K.promoLima, K.promoCibubur2, K.promoSemua, K.promoDua, K.promoCibubur]));
  for (const k of [K.promoAkanDatang, K.promoLewat, K.acaraCabang, K.kabar, K.draf]) await expect(panelOf(page)).not.toContainText(k.title);
  await expect(panelOf(page).getByRole('link', { name: 'Lihat semua promo' })).toHaveAttribute('href', '/kabar/');
  const pos = await page.evaluate(() => {
    const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    return { heroBottom: r('#top').bottom, panelTop: r('#promo-panel').top, panelBottom: r('#promo-panel').bottom, bannerTop: r('aside[aria-label="Kabar, Promo & Acara"]').top };
  });
  expect(pos.panelTop).toBeGreaterThanOrEqual(pos.heroBottom - 1);
  expect(pos.panelBottom).toBeLessThanOrEqual(pos.bannerTop + 1);
  await expect(page.locator('main')).toHaveCount(1);
  await expectNoScrollX(page);
});

test('kartu panel: ringkasan, periode, tautan detail, tombol WhatsApp (teks dari waLabel bila ada); tanpa cabang → pemilih cabang', async ({ page }) => {
  await open(page, '/');
  const card = (k: Item) => panelOf(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: k.title, exact: true }) });
  await expect(card(K.promoSemua)).toContainText(K.promoSemua.summary);
  await expect(card(K.promoSemua)).toContainText('Berlaku sampai 31 Maret 2099');
  await expect(card(K.promoDua)).toContainText('Berlaku 1 Oktober 2026 – 30 Juni 2099');
  await expect(card(K.promoSemua).getByRole('link', { name: 'Selengkapnya' })).toHaveAttribute('href', detail(K.promoSemua));
  await expect(card(K.promoSemua).getByRole('heading', { name: K.promoSemua.title }).getByRole('link')).toHaveAttribute('href', detail(K.promoSemua));
  await expect(card(K.promoSemua).getByRole('link', { name: 'Klaim Promo Uji' })).toBeVisible();
  await expect(card(K.promoDua).getByRole('link', { name: 'Booking via WhatsApp' })).toBeVisible();
  // Belum memilih cabang → klik tombol WhatsApp membuka pemilih cabang
  await card(K.promoSemua).getByRole('link', { name: 'Klaim Promo Uji' }).click();
  await expect(page.getByRole('dialog', { name: 'Pilih cabang' })).toBeVisible();
});

test('cabang dipilih: tombol WhatsApp langsung ke cabang itu (label waLabel, judul & cabang di pesan)', async ({ page }) => {
  await chooseBranch(page, cibubur.slug);
  await open(page, '/');
  const btn = panelOf(page).getByRole('link', { name: 'Klaim Promo Uji' });
  await expect(btn).toHaveAttribute('target', '_blank');
  const wa = parseWa((await btn.getAttribute('href'))!);
  expect(wa.number).toBe(cibubur.whatsappNumber);
  expect(wa.text).toBe(`Halo Kak! Saya tertarik dengan "${K.promoSemua.title}" di Cutless Hair Studio cabang ${cibubur.name}.`);
});

test('mengganti cabang lewat pemilih: panel berubah tanpa memuat ulang halaman', async ({ page, context }) => {
  await page.clock.setFixedTime(APRIL_2099);
  await open(page, '/');
  expect(await panelTitles(page)).toEqual(titles([K.promoDua, K.promoAkanDatang, K.promoCibubur]));
  const popup = context.waitForEvent('page');
  await panelOf(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: K.promoDua.title, exact: true }) }).getByRole('link', { name: 'Booking via WhatsApp' }).click();
  const dialog = page.getByRole('dialog', { name: 'Pilih cabang' });
  // Promo Dua hanya Bogor + Cibubur: pemilih dibatasi cabang itu
  await dialog.getByRole('button', { name: new RegExp(bogor.city) }).first().click();
  await dialog.getByRole('button', { name: new RegExp(`^${bogor.name}`) }).last().click();
  await (await popup).close();
  await expect(dialog).toHaveCount(0);
  expect(await panelTitles(page)).toEqual(titles([K.promoDua, K.promoAkanDatang]));
});

test('per cabang (jam 1 April 2099): Bogor tanpa promo khusus Cibubur; Cibubur memuatnya dengan poster tegak UTUH, tombol langsung ke Cibubur', async ({ page }) => {
  await page.clock.setFixedTime(APRIL_2099);
  await chooseBranch(page, bogor.slug);
  await open(page, '/');
  expect(await panelTitles(page)).toEqual(titles([K.promoDua, K.promoAkanDatang]));
  await expect(panelOf(page)).not.toContainText(K.promoCibubur.title);

  const cib = await page.context().newPage();
  await cib.clock.setFixedTime(APRIL_2099);
  await chooseBranch(cib, cibubur.slug);
  await open(cib, '/');
  expect(await panelTitles(cib)).toEqual(titles([K.promoDua, K.promoAkanDatang, K.promoCibubur]));
  const card = panelOf(cib).getByRole('listitem').filter({ has: cib.getByRole('heading', { name: K.promoCibubur.title, exact: true }) });
  const wa = parseWa((await card.getByRole('link', { name: 'Booking via WhatsApp' }).getAttribute('href'))!);
  expect(wa.number).toBe(cibubur.whatsappNumber);
  const img = card.getByRole('img', { name: K.promoCibubur.imageAlt });
  await expect(img).toBeVisible();
  // Slide ke-3 di luar tampilan: gambar lazy baru termuat setelah slide mendekat
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
  await expect(img).toHaveAttribute('width', '800');
  await expect(img).toHaveAttribute('height', '1000');
  const m = await img.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { fit: getComputedStyle(e).objectFit, w: r.width, h: r.height, card: e.closest('li')!.getBoundingClientRect().width, vh: innerHeight, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) };
  });
  expect(m.fit).toBe('contain');
  expect(m.w).toBeLessThanOrEqual(m.card + 0.5);
  expect(m.h).toBeLessThanOrEqual(Math.min(m.vh * 0.7, 32 * m.rem) + 1);
  // Pita magenta (atas) & cyan (bawah) hanya terlihat bila poster tidak dipotong
  await img.scrollIntoViewIfNeeded();
  await img.evaluate((e: HTMLImageElement) => e.decode());
  const shot = await img.screenshot();
  expect(await colorShare(cib, shot, [255, 0, 255])).toBeGreaterThan(0.02);
  expect(await colorShare(cib, shot, [0, 255, 255])).toBeGreaterThan(0.02);
  await expectNoScrollX(cib);
  expect(await clsOf(cib)).toBeLessThan(0.005);
});

test('jumlah kartu: 2 (jam April 2099 untuk Bogor), 1 (jam Juli 2099 untuk Bogor), 0 (jam 2100 → panel tidak ada sama sekali)', async ({ page }) => {
  await page.clock.setFixedTime(APRIL_2099);
  await chooseBranch(page, bogor.slug);
  await open(page, '/');
  await expect(panelOf(page).locator('li')).toHaveCount(2);

  const juli = await page.context().newPage();
  await juli.clock.setFixedTime(JULY_2099);
  await chooseBranch(juli, bogor.slug);
  await open(juli, '/');
  expect(await panelTitles(juli)).toEqual(titles([K.promoAkanDatang]));

  const habis = await page.context().newPage();
  await habis.clock.setFixedTime(AFTER_ALL);
  expect(await (await habis.request.get(`${UNIFORM_URL}/`)).text()).toContain('data-kabar-promo-panel');
  await open(habis, '/');
  await expect(habis.locator('#promo-panel, [data-kabar-promo-panel]')).toHaveCount(0);
});

/* Tombol "Lihat semua promo", latar buram gambar, dan tengah vertikal isi kartu (desktop) */

const WIDTHS = [360, 768, 1280];

test('tombol "Lihat semua promo": <a> ke /kabar/ bergaya sama dengan "Selengkapnya", di tengah tepat di bawah carousel (5 promo) / kartu (1 promo); tanpa scroll horizontal, CLS 0', async ({ page }) => {
  const juli = await page.context().newPage();
  await juli.clock.setFixedTime(JULY_2099);
  await chooseBranch(juli, bogor.slug);
  for (const [p, label] of [[page, '5 promo'], [juli, '1 promo']] as const) {
    await open(p, '/');
    for (const w of WIDTHS) {
      await p.setViewportSize({ width: w, height: 900 });
      const all = panelOf(p).getByRole('link', { name: 'Lihat semua promo' });
      await all.scrollIntoViewIfNeeded();
      await expect(all, `${label} @${w}`).toBeVisible();
      expect(await all.evaluate((e) => e.tagName)).toBe('A');
      await expect(all).toHaveAttribute('href', '/kabar/');
      const m = await p.evaluate(() => {
        const a = [...document.querySelectorAll('#promo-panel a')].find((e) => e.textContent?.includes('Lihat semua promo'))!;
        const more = [...document.querySelectorAll('#promo-panel a')].find((e) => e.textContent?.includes('Selengkapnya'))!;
        const rect = a.getBoundingClientRect();
        const section = document.querySelector('#promo-panel')!;
        // Tepat di bawah baris panah+titik (carousel) atau kartu (1 promo)
        const above = section.querySelector('button[aria-label^="Ke promo"]')?.parentElement?.parentElement ?? section.querySelector('ul')!;
        const st = (e: Element) => { const c = getComputedStyle(e); return { border: c.borderTopColor, bw: c.borderTopWidth, bg: c.backgroundColor, color: c.color, br: c.borderTopLeftRadius, fs: c.fontSize, svg: !!e.querySelector('svg') }; };
        const secRect = section.getBoundingClientRect();
        return { centerDelta: Math.abs(rect.left + rect.width / 2 - (secRect.left + secRect.width / 2)), below: rect.top - above.getBoundingClientRect().bottom, h: rect.height, a: st(a), more: st(more) };
      });
      expect(m.centerDelta, `tengah ${label} @${w}`).toBeLessThanOrEqual(2);
      expect(m.below, `di bawah ${label} @${w}`).toBeGreaterThanOrEqual(0);
      expect(m.a).toEqual(m.more);
      expect(m.a.svg).toBe(true);
      if (w === 360) expect(m.h).toBeGreaterThanOrEqual(44);
      await expectNoScrollX(p);
    }
    expect(await clsOf(p), label).toBeLessThan(0.005);
  }
});

test('latar buram: salinan dekoratif dari file yang sama (tanpa unduhan tambahan), gambar utama tetap utuh (contain) dengan alt asli', async ({ page }) => {
  await chooseBranch(page, cibubur.slug);
  const requests: string[] = [];
  page.on('request', (r) => { if (/\/uploads\/kabar\//.test(r.url())) requests.push(r.url()); });
  await open(page, '/');
  for (const [k, w, h] of [[K.promoCibubur, 800, 1000], [K.promoCibubur2, 1200, 675]] as const) {
    const card = panelOf(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: k.title, exact: true }) });
    const main = card.getByRole('img', { name: k.imageAlt });
    await main.scrollIntoViewIfNeeded();
    await expect.poll(() => main.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
    await expect(main).toHaveCount(1);
    await expect(main).toHaveAttribute('width', String(w));
    await expect(main).toHaveAttribute('height', String(h));
    expect(await main.evaluate((e) => getComputedStyle(e).objectFit)).toBe('contain');
    const bg = card.locator('[aria-hidden="true"] img');
    await expect(bg).toHaveCount(1);
    await expect(bg).toHaveAttribute('alt', '');
    expect(await bg.evaluate((e: HTMLImageElement) => ({ cur: e.currentSrc, sizes: e.sizes, ptr: getComputedStyle(e.parentElement!).pointerEvents, fit: getComputedStyle(e).objectFit })))
      .toEqual({ cur: await main.evaluate((e: HTMLImageElement) => e.currentSrc), sizes: await main.evaluate((e: HTMLImageElement) => e.sizes), ptr: 'none', fit: 'cover' });
    // Latar tidak menutupi gambar utama: titik tengah gambar utama jatuh pada gambar utama
    expect(await main.evaluate((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; })).toBe(true);
  }
  expect(new Set(requests).size, `unduhan ganda: ${requests.join(', ')}`).toBe(requests.length);
  await expectNoScrollX(page);
  expect(await clsOf(page)).toBeLessThan(0.005);
});

test('desktop: teks & tombol kartu bergambar berada di tengah vertikal (ruang kosong terbagi rata), tinggi slide tetap sama', async ({ page, isMobile }) => {
  test.skip(isMobile, 'tata letak dua kolom hanya di desktop');
  await chooseBranch(page, cibubur.slug);
  await open(page, '/');
  const heights = await trackOf(page).evaluate((ul) => [...ul.children].map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(new Set(heights).size, 'tinggi slide harus sama').toBe(1);
  for (const k of [K.promoCibubur2, K.promoCibubur]) {
    const card = panelOf(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: k.title, exact: true }) });
    const gaps = await card.evaluate((li) => {
      const body = li.lastElementChild!;
      const top = li.getBoundingClientRect().top + 1; // 1 px bingkai
      const bottom = li.getBoundingClientRect().bottom - 1;
      return { above: body.firstElementChild!.getBoundingClientRect().top - top, below: bottom - body.lastElementChild!.getBoundingClientRect().bottom };
    });
    expect(Math.abs(gaps.above - gaps.below), `${k.title}: ${JSON.stringify(gaps)}`).toBeLessThanOrEqual(2);
  }
});

/* ---------- Carousel panel promo (≥ 2 promo) ---------- */

const carouselOf = (page: Page) => panelOf(page).getByRole('region', { name: 'Daftar promo', exact: true });
const trackOf = (page: Page) => panelOf(page).locator('ul');
const dotsOf = (page: Page) => carouselOf(page).getByRole('button', { name: /^Ke promo \d+ dari \d+$/ });
const arrow = (page: Page, name: 'Promo sebelumnya' | 'Promo berikutnya') => carouselOf(page).getByRole('button', { name, exact: true });
const scrollLeftOf = (page: Page) => trackOf(page).evaluate((e) => e.scrollLeft);
/** Jarak antar slide (lebar slide + celah) */
const pitchOf = (page: Page) => trackOf(page).evaluate((e) => (e.children[1] as HTMLElement).offsetLeft - (e.children[0] as HTMLElement).offsetLeft);

test('carousel: region berlabel, slide "n dari N", selebar lintasan, sama tinggi, satu titik per slide; kontrol sesuai perangkat', async ({ page, isMobile }) => {
  await open(page, '/');
  await expect(carouselOf(page)).toHaveAttribute('aria-roledescription', 'carousel');
  const slides = trackOf(page).locator('li');
  await expect(slides).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    await expect(slides.nth(i)).toHaveAttribute('aria-roledescription', 'slide');
    await expect(slides.nth(i)).toHaveAttribute('aria-label', `${i + 1} dari 5`);
  }
  await expect(dotsOf(page)).toHaveCount(5);
  await expect(dotsOf(page).first()).toHaveAttribute('aria-current', 'true');
  const m = await trackOf(page).evaluate((ul) => ({ track: ul.clientWidth, widths: [...ul.children].map((e) => Math.round(e.getBoundingClientRect().width)), heights: [...ul.children].map((e) => Math.round(e.getBoundingClientRect().height)), scrollable: ul.scrollWidth > ul.clientWidth }));
  expect(m.scrollable).toBe(true);
  expect(new Set(m.widths)).toEqual(new Set([m.track]));
  expect(new Set(m.heights).size, 'tinggi slide harus sama').toBe(1);
  if (isMobile) {
    // Layar sentuh: panah disembunyikan, titik tetap ada dengan target sentuh ≥ 44 px
    await expect(arrow(page, 'Promo berikutnya')).toBeHidden();
    for (const d of await dotsOf(page).all()) {
      const box = (await d.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    for (const a of await trackOf(page).locator('li a[class*="btn"]').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  } else {
    await expect(arrow(page, 'Promo berikutnya')).toBeVisible();
    await expect(arrow(page, 'Promo sebelumnya')).toBeVisible();
  }
  await expectNoScrollX(page);
});

test('geser: titik (dan panah di desktop) memindah slide, titik aktif ikut, panah nonaktif di ujung', async ({ page, isMobile }) => {
  await open(page, '/');
  const pitch = await pitchOf(page);
  if (!isMobile) {
    await expect(arrow(page, 'Promo sebelumnya')).toBeDisabled();
    await arrow(page, 'Promo berikutnya').click();
    await expect.poll(() => scrollLeftOf(page)).toBeGreaterThan(pitch - 2);
    await expect(dotsOf(page).nth(1)).toHaveAttribute('aria-current', 'true');
    await arrow(page, 'Promo sebelumnya').click();
    await expect.poll(() => scrollLeftOf(page)).toBeLessThan(2);
    await expect(dotsOf(page).first()).toHaveAttribute('aria-current', 'true');
  }
  await dotsOf(page).nth(4).click();
  await expect.poll(() => scrollLeftOf(page)).toBeGreaterThan(4 * pitch - 2);
  await expect(dotsOf(page).nth(4)).toHaveAttribute('aria-current', 'true');
  await expect(dotsOf(page).first()).not.toHaveAttribute('aria-current', 'true');
  if (!isMobile) await expect(arrow(page, 'Promo berikutnya')).toBeDisabled();
  await expectNoScrollX(page);
});

test('keyboard: ArrowRight/ArrowLeft pada lintasan memindah slide; fokus ke tautan di slide lain menggulirkannya', async ({ page }) => {
  await open(page, '/');
  const pitch = await pitchOf(page);
  await trackOf(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => scrollLeftOf(page)).toBeGreaterThan(pitch - 2);
  await expect(dotsOf(page).nth(1)).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => scrollLeftOf(page)).toBeLessThan(2);
  await trackOf(page).locator('li').nth(2).getByRole('link', { name: 'Selengkapnya' }).focus();
  await expect.poll(() => scrollLeftOf(page)).toBeGreaterThan(2 * pitch - 2);
  await expect(dotsOf(page).nth(2)).toHaveAttribute('aria-current', 'true');
});

test('penyaringan cabang: slide & titik = kartu terlihat (Bogor 3, Cibubur 5); tersisa 1 kartu → tanpa carousel dan kontrol', async ({ page }) => {
  await chooseBranch(page, bogor.slug);
  await open(page, '/');
  expect(await panelTitles(page)).toEqual(titles([K.promoLima, K.promoSemua, K.promoDua]));
  await expect(dotsOf(page)).toHaveCount(3);

  const cib = await page.context().newPage();
  await chooseBranch(cib, cibubur.slug);
  await open(cib, '/');
  await expect(cib.locator('#promo-panel ul > li')).toHaveCount(5);
  await expect(dotsOf(cib)).toHaveCount(5);

  const juli = await page.context().newPage();
  await juli.clock.setFixedTime(JULY_2099);
  await chooseBranch(juli, bogor.slug);
  await open(juli, '/');
  expect(await panelTitles(juli)).toEqual(titles([K.promoAkanDatang]));
  await expect(carouselOf(juli)).toHaveCount(0);
  await expect(dotsOf(juli)).toHaveCount(0);
  await expect(panelOf(juli).getByRole('button')).toHaveCount(0);
  await expect(panelOf(juli).locator('li[aria-roledescription]')).toHaveCount(0);
  await expect(panelOf(juli).getByRole('link', { name: 'Lihat semua promo' })).toBeVisible();
  await expectNoScrollX(juli);
});

test('ganti cabang saat di slide terakhir: jumlah titik menyesuaikan dan posisi kembali ke slide pertama', async ({ page, context }) => {
  await page.clock.setFixedTime(APRIL_2099);
  await open(page, '/');
  await expect(dotsOf(page)).toHaveCount(3);
  await dotsOf(page).nth(2).click();
  await expect(dotsOf(page).nth(2)).toHaveAttribute('aria-current', 'true');
  // Klik lewat DOM (tanpa menggulir slide Promo Dua kembali ke tampilan), lalu pilih Bogor di pemilih cabang
  const popup = context.waitForEvent('page');
  await panelOf(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: K.promoDua.title, exact: true }) }).getByRole('link', { name: 'Booking via WhatsApp' }).evaluate((e) => (e as HTMLElement).click());
  const dialog = page.getByRole('dialog', { name: 'Pilih cabang' });
  await dialog.getByRole('button', { name: new RegExp(bogor.city) }).first().click();
  await dialog.getByRole('button', { name: new RegExp(`^${bogor.name}`) }).last().click();
  await (await popup).close();
  await expect(dialog).toHaveCount(0);
  await expect(dotsOf(page)).toHaveCount(2);
  await expect(dotsOf(page).first()).toHaveAttribute('aria-current', 'true');
  expect(await scrollLeftOf(page)).toBeLessThan(2);
});

test('prefers-reduced-motion: geser tanpa animasi; tanpa preferensi: geser halus', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __behaviors: unknown[] };
    w.__behaviors = [];
    const orig = Element.prototype.scrollTo as (...a: unknown[]) => void;
    Element.prototype.scrollTo = function (this: Element, ...a: unknown[]) {
      const o = a[0] as ScrollToOptions | undefined;
      if (o && typeof o === 'object') w.__behaviors.push(o.behavior);
      return orig.apply(this, a);
    } as typeof Element.prototype.scrollTo;
  });
  await open(page, '/');
  const last = () => page.evaluate(() => (window as unknown as { __behaviors: unknown[] }).__behaviors.at(-1));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await dotsOf(page).nth(1).click();
  expect(await last()).toBe('auto');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await dotsOf(page).nth(2).click();
  expect(await last()).toBe('smooth');
});

test('HTML statis: 5 slide ada di HTML tanpa kontrol (panah/titik hanya dari React)', async ({ page }) => {
  const html = await (await page.request.get(`${UNIFORM_URL}/`)).text();
  const section = html.match(/<section data-kabar-box data-kabar-promo-panel>[\s\S]*?<\/section>/)![0];
  expect(section.match(/<li /g)).toHaveLength(5);
  for (const k of [K.promoLima, K.promoCibubur2, K.promoSemua, K.promoDua, K.promoCibubur]) expect(section).toContain(k.title);
  expect(section).not.toContain('<button');
  expect(section).not.toContain('aria-roledescription');
});

test('pra-paint: kartu khusus Cibubur tidak pernah terlihat saat Bogor dipilih (HTML statis memuatnya), maks. 5 kartu sejak frame pertama', async ({ page }) => {
  // Kontrol positif: HTML statis memang memuat kartu khusus Cibubur (kalau tidak, tes ini hampa)
  expect(await (await page.request.get(`${UNIFORM_URL}/`)).text()).toContain('data-branches="cibubur"');
  await chooseBranch(page, bogor.slug);
  await page.addInitScript(() => {
    const w = window as unknown as { __cibOnly: number; __maxVisible: number; __frames: number };
    w.__cibOnly = 0;
    w.__maxVisible = 0;
    w.__frames = 0;
    let frame = 0;
    const check = () => {
      frame++;
      const sheets = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
      if (sheets.length && sheets.every((l) => l.sheet)) {
        w.__frames++;
        const li = [...document.querySelectorAll<HTMLElement>('[data-kabar-promo-panel] li')];
        const vis = li.filter((e) => e.checkVisibility());
        w.__cibOnly += vis.filter((e) => e.getAttribute('data-branches') === 'cibubur').length;
        w.__maxVisible = Math.max(w.__maxVisible, vis.length);
      }
      if (frame < 120) requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
  await page.goto(`${UNIFORM_URL}/`, { waitUntil: 'load' });
  await expect(page.locator('.prerender')).toHaveCount(0, { timeout: 20_000 });
  await page.waitForTimeout(1000);
  const r = await page.evaluate(() => {
    const w = window as unknown as { __cibOnly: number; __maxVisible: number; __frames: number };
    return { __cibOnly: w.__cibOnly, __maxVisible: w.__maxVisible, __frames: w.__frames };
  });
  expect(r.__frames).toBeGreaterThan(0);
  expect(r.__cibOnly, 'kartu khusus Cibubur terlihat padahal Bogor dipilih').toBe(0);
  expect(r.__maxVisible).toBeLessThanOrEqual(5);
  expect(r.__maxVisible).toBeGreaterThan(0);
});

/* ---------- Kedaluwarsa di browser (jam pengunjung) ---------- */

test('jam 2100: kotak cabang & banner hilang walau HTML statis memuatnya; /kabar/ memindahkan item ke "Sudah berakhir"', async ({ page }) => {
  await page.clock.setFixedTime(AFTER_ALL);
  const cibubur = `/cabang/${E2E_BRANCHES.cibubur.slug}/`;
  expect(await (await page.request.get(`${UNIFORM_URL}${cibubur}`)).text()).toContain('data-kabar-box');
  expect(await (await page.request.get(`${UNIFORM_URL}/`)).text()).toContain('data-kabar-banner');

  await open(page, cibubur);
  await expect(page.locator('#promo-acara, [data-kabar-box]')).toHaveCount(0);
  await open(page, `/cabang/${E2E_BRANCHES.bogor.slug}/`);
  await expect(page.locator('#promo-acara, [data-kabar-box]')).toHaveCount(0);
  await open(page, '/');
  await expect(bannerOf(page)).toHaveCount(0);
  await expect(page.locator('[data-kabar-banner]')).toHaveCount(0);

  await open(page, '/kabar/');
  await expect(group(page, GROUPS.active)).toHaveCount(0);
  const ended = await group(page, GROUPS.ended).locator('li h3').allTextContents();
  expect([...ended].sort()).toEqual(titles([...ACTIVE, ...ENDED]).sort());
  // Promo/acara yang baru berakhir: label berakhir, bukan "Mulai …"
  await expect(group(page, GROUPS.ended).getByRole('listitem').filter({ hasText: K.promoAkanDatang.title })).toContainText('Promo telah berakhir');
  await expect(group(page, GROUPS.ended).getByRole('listitem').filter({ hasText: K.acaraCabang.title })).toContainText('Acara telah selesai');
  // Detail item yang baru berakhir: tanpa tombol WhatsApp
  await open(page, detail(K.promoCibubur));
  await expect(page.locator('main')).toContainText('Promo telah berakhir');
  await expect(page.locator('main').getByRole('link', { name: /Booking/ })).toHaveCount(0);
});

/* ---------- CLS & paint pertama ---------- */

/**
 * Catat setiap frame (requestAnimationFrame, dipasang sebelum skrip situs) selama ±2 detik: apakah kotak/banner Kabar
 * (statis atau React) terlihat. Frame selama stylesheet <head> belum termuat tidak dihitung: dokumen masih
 * render-blocked (tidak ada yang tergambar), dan skrip pra-paint inline memang menunggu stylesheet itu (script-blocking).
 */
async function recordKabarVisibility(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __kabarSeen: string[]; __kabarFrames: number };
    w.__kabarSeen = [];
    w.__kabarFrames = 0;
    const sel = '[data-kabar-box], [data-kabar-banner], #promo-acara, #promo-panel, aside[aria-label="Kabar, Promo & Acara"]';
    let frame = 0;
    const check = () => {
      frame++;
      const sheets = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
      if (sheets.length && sheets.every((l) => l.sheet)) {
        w.__kabarFrames++;
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          const r = el.getBoundingClientRect();
          if (el.checkVisibility() && r.width > 0 && r.height > 0) w.__kabarSeen.push(`frame ${w.__kabarFrames}: ${el.tagName}#${el.id}`);
        }
      }
      if (frame < 120) requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
}

for (const path of ['/', `/cabang/${E2E_BRANCHES.cibubur.slug}/`]) {
  for (const expired of [false, true]) {
    test(`CLS ${path} ${expired ? 'jam 2100 (sudah berakhir, masih di HTML statis)' : 'item aktif'} < 0,005`, async ({ page }, testInfo) => {
      if (expired) await page.clock.setFixedTime(AFTER_ALL);
      await recordKabarVisibility(page);
      await page.goto(`${UNIFORM_URL}${path}`, { waitUntil: 'load' });
      await expect(page.locator('.prerender')).toHaveCount(0, { timeout: 20_000 });
      await page.waitForTimeout(1000);
      const cls = await clsOf(page);
      const seen = await page.evaluate(() => (window as unknown as { __kabarSeen: string[] }).__kabarSeen);
      testInfo.annotations.push({ type: 'CLS', description: `${testInfo.project.name} ${path} ${expired ? 'berakhir' : 'aktif'}: ${cls.toFixed(5)}` });
      console.log(`[CLS] ${testInfo.project.name} ${path} ${expired ? 'berakhir' : 'aktif'}: ${cls.toFixed(5)}`);
      expect(cls).toBeLessThan(0.005);
      if (expired) expect(seen, 'kotak/banner yang sudah berakhir tidak boleh pernah terlihat').toEqual([]);
      else expect(seen[0], 'kotak/banner aktif terlihat sejak frame pertama yang tergambar').toMatch(/^frame 1: /);
      expect(await page.evaluate(() => (window as unknown as { __kabarFrames: number }).__kabarFrames)).toBeGreaterThan(0);
    });
  }
}

/* ---------- Menu ---------- */

/**
 * Pengukuran (desktop 1280 px, varian uniform: Produk & Tips aktif): dengan "Kabar" di navbar desktop (9 menu) ruang
 * kosong di kiri menu tinggal 16 px, dan begitu cabang "Bogor Bantarjati" dipilih tombol cabang meluap 21 px dari
 * kontainer header (label cabang maks. 14rem → 83 px, keluar layar). Aturan pemilik: tidak muat → "Kabar" hanya di
 * menu HP & footer. Tes ini menjaga navbar desktop tetap muat (satu baris, tidak meluap) dengan cabang terpilih.
 */
test('menu Kabar: tidak di navbar desktop (1280 px tetap muat), ada di menu HP & footer', async ({ page, isMobile }, testInfo) => {
  await open(page, '/');
  await expect(page.locator('footer').getByRole('link', { name: 'Kabar', exact: true })).toHaveAttribute('href', '/kabar/');
  if (isMobile) {
    await page.getByRole('button', { name: 'Buka menu' }).click();
    await expect(page.locator('#mobile-menu').getByRole('link', { name: 'Kabar', exact: true })).toBeVisible();
    return;
  }
  const measure = async (label: string) => {
    const m = await page.evaluate(() => {
      const nav = document.querySelector('header nav')!;
      const ul = nav.querySelector('ul')!;
      const inner = nav.parentElement!;
      const links = [...ul.querySelectorAll('a')];
      const logo = inner.querySelector('a')!.getBoundingClientRect();
      const actions = nav.nextElementSibling!.getBoundingClientRect();
      const box = nav.getBoundingClientRect();
      const inBox = inner.getBoundingClientRect();
      return {
        labels: links.map((a) => a.textContent),
        heights: links.map((a) => Math.round(a.getBoundingClientRect().height)),
        tops: links.map((a) => Math.round(a.getBoundingClientRect().top)),
        ul: { scroll: ul.scrollWidth, client: ul.clientWidth },
        inner: { scroll: inner.scrollWidth, client: inner.clientWidth },
        logoRight: Math.round(logo.right),
        navLeft: Math.round(box.left),
        navRight: Math.round(box.right),
        actionsLeft: Math.round(actions.left),
        actionsRight: Math.round(actions.right),
        contentRight: Math.round(inBox.right - parseFloat(getComputedStyle(inner).paddingRight)),
      };
    });
    testInfo.annotations.push({ type: 'menu', description: `${label}: ${JSON.stringify(m)}` });
    console.log(`[menu] ${label} ${JSON.stringify(m)}`);
    expect(m.labels).not.toContain('Kabar');
    expect(new Set(m.tops).size, 'menu satu baris').toBe(1);
    expect(new Set(m.heights).size, 'tidak ada label menu yang membungkus').toBe(1);
    expect(m.ul.scroll).toBeLessThanOrEqual(m.ul.client);
    expect(m.inner.scroll).toBeLessThanOrEqual(m.inner.client);
    expect(m.logoRight).toBeLessThanOrEqual(m.navLeft);
    expect(m.navRight).toBeLessThanOrEqual(m.actionsLeft);
    expect(m.actionsRight, 'tombol header tidak meluap dari kontainer').toBeLessThanOrEqual(m.contentRight);
  };
  for (const path of ['/', '/kabar/', `/cabang/${E2E_BRANCHES.bogor.slug}/`]) {
    await open(page, path);
    await measure(path);
  }
  // Label tombol cabang terpanjang (nama cabang terpilih) memperlebar area tombol di kanan navbar
  await open(page, '/kabar/');
  await page.locator('header').getByRole('button', { name: 'Pilih cabang' }).click();
  const picker = page.getByRole('dialog', { name: 'Pilih cabang' });
  await picker.getByRole('button', { name: /Bogor/ }).first().click();
  await picker.getByRole('button', { name: new RegExp(`^${E2E_BRANCHES.bogor.name}`) }).last().click();
  await expect(page.locator('header')).toContainText(E2E_BRANCHES.bogor.name);
  await measure(`/kabar/ (cabang ${E2E_BRANCHES.bogor.name} dipilih)`);
});

/* ---------- JSON-LD (Rich Results) ---------- */

test('JSON-LD: Event (Acara) lengkap tanpa offers, BlogPosting (Promo/Kabar), CollectionPage + ItemList', async ({ page, isMobile }) => {
  test.skip(isMobile, 'pemeriksaan HTML hasil build');
  for (const a of [K.acaraCabang, K.acaraTempatLain]) {
    const ld = (await jsonLdOf(page, detail(a))).find((x) => x['@type'] === 'Event')!;
    expect(ld, a.slug).toBeTruthy();
    expect(requiredEventProps(ld), a.slug).toEqual([]);
    expect(ld.startDate).toBe(`${a.startsAt}:00+07:00`);
    expect(ld.endDate).toBe(`${a.endsAt}:00+07:00`);
    expect(ld.eventStatus).toBe('https://schema.org/EventScheduled');
    expect(ld.eventAttendanceMode).toBe('https://schema.org/OfflineEventAttendanceMode');
    expect(ld).not.toHaveProperty('offers');
    // Pengisi acara hanya bila diisi (acaraTempatLain: ya; acaraCabang: tidak)
    if ('performer' in a) expect(ld.performer).toEqual({ '@type': 'PerformingGroup', name: a.performer });
    else expect(ld).not.toHaveProperty('performer');
    expect(ld.organizer).toMatchObject({ '@type': 'Organization', name: 'Cutless Hair Studio' });
    const places = ([] as Record<string, Record<string, unknown>>[]).concat(ld.location as never);
    for (const p of places) {
      expect(p['@type']).toBe('Place');
      expect(p.address['@type']).toBe('PostalAddress');
    }
  }
  const cabang = (await jsonLdOf(page, detail(K.acaraCabang))).find((x) => x['@type'] === 'Event')!;
  expect(cabang.location).toEqual([
    expect.objectContaining({ name: `Cutless Hair Studio ${E2E_BRANCHES.bogor.name}`, address: expect.objectContaining({ postalCode: '16152', addressCountry: 'ID' }) }),
  ]);
  const lain = (await jsonLdOf(page, detail(K.acaraTempatLain))).find((x) => x['@type'] === 'Event')!;
  expect(lain.location).toEqual({ '@type': 'Place', name: K.acaraTempatLain.venueName, address: { '@type': 'PostalAddress', streetAddress: K.acaraTempatLain.venueAddress } });

  for (const k of [K.promoDua, K.promoCibubur, K.kabarGambar]) {
    const ld = (await jsonLdOf(page, detail(k))).find((x) => x['@type'] === 'BlogPosting')!;
    // datePublished lengkap dengan zona waktu WIB; author = Organization yang sama dengan publisher
    expect(ld, k.slug).toMatchObject({ headline: k.title, description: k.summary, datePublished: `${k.publishedAt}T00:00:00+07:00`, url: `${UNIFORM_URL}${detail(k)}` });
    expect(ld.author).toMatchObject({ '@type': 'Organization', name: 'Cutless Hair Studio' });
    expect((ld.author as Record<string, unknown>)['@id']).toBe((ld.publisher as Record<string, unknown>)['@id']);
    expect(ld).toHaveProperty('publisher');
    expect(ld).not.toHaveProperty('offers');
  }

  const index = await jsonLdOf(page, '/kabar/');
  const collection = index.find((x) => x['@type'] === 'CollectionPage')!;
  const list = collection.mainEntity as { '@type': string; numberOfItems: number; itemListElement: { url: string }[] };
  expect(list['@type']).toBe('ItemList');
  expect(list.numberOfItems).toBe(PUBLISHED.length);
  expect(list.itemListElement.map((i) => i.url)).not.toContain(`${UNIFORM_URL}${detail(K.draf)}`);
  expect(index.map((x) => x['@type'])).toContain('BreadcrumbList');
});

/* ---------- Gambar utuh di detail, kartu rata atas, pengisi acara ---------- */

/** Porsi piksel PNG yang mendekati warna (toleransi per kanal); PNG didekode di halaman kosong terpisah */
async function colorShare(page: Page, png: Buffer, rgb: number[], tolerance = 60): Promise<number> {
  const tool = await page.context().newPage();
  try {
    return await tool.evaluate(
      async ({ b64, rgb, tolerance }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let hit = 0;
        for (let i = 0; i < d.length; i += 4) if (rgb.every((v, c) => Math.abs(d[i + c] - v) <= tolerance)) hit++;
        return hit / (d.length / 4);
      },
      { b64: png.toString('base64'), rgb, tolerance },
    );
  } finally {
    await tool.close();
  }
}

test('detail: poster tegak tampil utuh (tidak dipotong), selebar kolom, tinggi ≤ 80vh, tanpa CLS', async ({ page }) => {
  await page.goto(`${UNIFORM_URL}${detail(K.promoCibubur)}`, { waitUntil: 'load' });
  await expect(page.locator('.prerender')).toHaveCount(0, { timeout: 20_000 });
  const img = page.getByRole('img', { name: K.promoCibubur.imageAlt });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
  // Ukuran asli dari pipeline gambar (bukan cadangan 1600 × 900): rasio 4:5 terpasang sebelum gambar termuat
  await expect(img).toHaveAttribute('width', '800');
  await expect(img).toHaveAttribute('height', '1000');
  const m = await img.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { fit: getComputedStyle(e).objectFit, w: r.width, h: r.height, column: e.closest('article')!.getBoundingClientRect().width, vh: innerHeight };
  });
  expect(m.fit).toBe('contain');
  expect(m.w).toBeLessThanOrEqual(m.column + 0.5);
  expect(m.h).toBeLessThanOrEqual(m.vh * 0.8 + 1);
  // Pita magenta (tepi atas) & cyan (tepi bawah) poster hanya terlihat bila gambar tidak dipotong
  const shot = await img.screenshot();
  expect(await colorShare(page, shot, [255, 0, 255])).toBeGreaterThan(0.02);
  expect(await colorShare(page, shot, [0, 255, 255])).toBeGreaterThan(0.02);
  await expectNoScrollX(page);
  expect(await clsOf(page)).toBeLessThan(0.005);
});

test('detail: gambar mendatar 16:9 tetap utuh sesuai rasio aslinya', async ({ page }) => {
  await open(page, detail(K.kabarGambar));
  const img = page.getByRole('img', { name: K.kabarGambar.imageAlt });
  await expect(img).toHaveAttribute('width', '1200');
  await expect(img).toHaveAttribute('height', '675');
  const m = await img.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { fit: getComputedStyle(e).objectFit, ratio: r.width / r.height };
  });
  expect(m.fit).toBe('contain');
  expect(Math.abs(m.ratio - 1200 / 675)).toBeLessThan(0.02);
});

test('kartu di /kabar/ dan kotak cabang boleh di-crop tetapi rata atas (judul poster lebih sering terlihat)', async ({ page }) => {
  await open(page, '/kabar/');
  const positions = await page.locator('main li img').evaluateAll((els) => els.map((e) => getComputedStyle(e).objectPosition));
  expect(positions.length).toBeGreaterThanOrEqual(2);
  for (const p of positions) expect(p).toBe('50% 0%');
  await open(page, `/cabang/${E2E_BRANCHES.cibubur.slug}/`);
  const box = await page.locator('#promo-acara img').evaluateAll((els) => els.map((e) => getComputedStyle(e).objectPosition));
  expect(box.length).toBeGreaterThanOrEqual(1);
  for (const p of box) expect(p).toBe('50% 0%');
});

test('Pengisi acara tampil di halaman detail Acara hanya bila diisi', async ({ page }) => {
  await open(page, detail(K.acaraTempatLain));
  await expect(page.locator('main article header').getByText('Pengisi acara', { exact: true })).toBeVisible();
  await expect(page.locator('main article header')).toContainText(`Pengisi acara ${K.acaraTempatLain.performer}`);
  await open(page, detail(K.acaraCabang));
  await expect(page.locator('main')).not.toContainText('Pengisi acara');
  await open(page, detail(K.promoDua));
  await expect(page.locator('main')).not.toContainText('Pengisi acara');
});
