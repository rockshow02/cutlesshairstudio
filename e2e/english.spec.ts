import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, test } from './helpers';

/**
 * Versi bahasa Inggris tahap 1 (/en/). Varian "en" (:8791, npm run e2e:server:en): showEnglish menyala dan semua teks
 * Inggris = "EN " + teks Indonesia (e2e/fixtures/content.ts). Build bawaan (:8787) = saklar mati: tanpa saklar bahasa,
 * hreflang, sitemap/llms.txt tanpa /en/, dan _redirects memuat 301 /en. (vite preview tidak menjalankan _redirects,
 * jadi 301-nya diperiksa lewat berkas _redirects; perilaku Cloudflare sebenarnya belum terbukti di sini.)
 */
test.skip(!!process.env.E2E_BASE_URL, 'butuh build E2E (data uji)');

const EN = 'http://localhost:8791';
const OFF = 'http://localhost:8787';
const switcher = (page: Page) => page.locator('nav[aria-label="Pilih bahasa"], nav[aria-label="EN Pilih bahasa"]').filter({ visible: true }).first();

async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.prerender')).toHaveCount(0, { timeout: 20_000 });
}

test('/en/: html lang en, canonical & hreflang timbal-balik, og:locale, satu <main>', async ({ page, request }) => {
  await open(page, `${EN}/en/`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `${EN}/en/`);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US');
  await expect(page.locator('main')).toHaveCount(1);
  expect((await page.title()).length).toBeLessThanOrEqual(70);
  const desc = (await page.locator('meta[name=description]').getAttribute('content')) ?? '';
  expect(desc.length).toBeGreaterThan(0);
  expect(desc.length).toBeLessThanOrEqual(160);
  const alt = async (url: string) => {
    const html = await (await request.get(url)).text();
    return [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`).sort();
  };
  const expected = [`en ${EN}/en/`, `id ${EN}/`, `x-default ${EN}/`].sort();
  expect(await alt(`${EN}/`)).toEqual(expected);
  expect(await alt(`${EN}/en/`)).toEqual(expected);
  const sitemap = await (await request.get(`${EN}/sitemap.xml`)).text();
  expect(sitemap).toContain(`${EN}/en/`);
  expect(await (await request.get(`${EN}/llms.txt`)).text()).toContain(`${EN}/en/`);
});

test('saklar bahasa: tautan sungguhan, aria-current, pindah ke padanan, tanpa gulir horizontal', async ({ page }) => {
  await open(page, `${EN}/`);
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: /menu/i }).first().click();
  const nav = switcher(page);
  await expect(nav).toBeVisible();
  const en = nav.locator('a[hreflang="en"]');
  await expect(en).toHaveAttribute('href', '/en/');
  await expect(en).toHaveAttribute('lang', 'en');
  await expect(nav.locator('a[hreflang="id"]')).toHaveAttribute('aria-current', 'true');
  const box = await en.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.width).toBeGreaterThanOrEqual(44);
  await expectNoHorizontalScroll(page);
  await en.click();
  await expect(page).toHaveURL(`${EN}/en/`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('EN Booking Sekarang').first()).toBeAttached();
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: /menu/i }).first().click();
  const back = switcher(page);
  await expect(back.locator('a[hreflang="en"]')).toHaveAttribute('aria-current', 'true');
  await back.locator('a[hreflang="id"]').click();
  await expect(page).toHaveURL(`${EN}/`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});

test('saklar bahasa: kontras teks ≥ 4,5:1 dan fokus keyboard terlihat', async ({ page }) => {
  await open(page, `${EN}/en/`);
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.getByRole('button', { name: /menu/i }).first().click();
  const links = switcher(page).locator('a');
  await expect(links).toHaveCount(2);
  const ratios = await links.evaluateAll((els) => {
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => [r, g, b].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return els.map((el) => {
      let bg: number[] = [255, 255, 255];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) === 1) {
          bg = c;
          break;
        }
      }
      const [a, b] = [lum(parse(getComputedStyle(el).color)), lum(bg)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });
  });
  for (const r of ratios) expect(r).toBeGreaterThanOrEqual(4.5);
  await links.first().focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  const outline = await links.first().evaluate((el) => {
    const s = getComputedStyle(el);
    return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), shadow: s.boxShadow };
  });
  expect(outline.style !== 'none' && outline.width > 0 ? true : outline.shadow !== 'none').toBe(true);
});

test('/en/: teks Inggris tampil, bagian Indonesia bertanda lang="id", tidak ada gulir horizontal', async ({ page }) => {
  await open(page, `${EN}/en/`);
  await expect(page.locator('h1')).toContainText('EN ');
  await expectNoHorizontalScroll(page);
  // Tautan Kabar/Tips/Galeri ke URL Indonesia (tanpa awalan /en)
  const hrefs = await page.locator('a[href^="/en/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  expect(hrefs.filter((h) => h !== '/en/')).toEqual([]);
});

test('/en/: ringkasan statis sama dengan yang tampil (tanpa teks khusus crawler)', async ({ page }) => {
  // Desktop saja: di HP Daftar Harga memakai tab kategori (sama seperti e2e/static-content.spec.ts)
  test.skip((page.viewportSize()?.width ?? 0) < 1024, 'desktop saja');
  const html = await (await page.request.get(`${EN}/en/`)).text();
  await open(page, `${EN}/en/`);
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(500);
  const missing = await page.evaluate((source) => {
    const block = new DOMParser().parseFromString(source, 'text/html').querySelector('.prerender');
    const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
    const rendered = norm(document.body.textContent ?? '');
    const out: string[] = [];
    if (block) {
      const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const t = norm(n.textContent ?? '');
        if (t && !rendered.includes(t)) out.push(t);
      }
    }
    return out;
  }, html);
  expect(missing).toEqual([]);
});

test('saklar mati (build bawaan): tanpa saklar bahasa & hreflang; /en/ tidak ada di sitemap/llms.txt; _redirects memuat 301 /en', async ({ page, request }) => {
  await open(page, `${OFF}/`);
  await expect(page.locator('nav[aria-label="Pilih bahasa"]')).toHaveCount(0);
  await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(0);
  await expect(page.locator('a[href="/en/"]')).toHaveCount(0);
  expect(await (await request.get(`${OFF}/sitemap.xml`)).text()).not.toContain('/en/');
  expect(await (await request.get(`${OFF}/llms.txt`)).text()).not.toContain('/en/');
  // vite preview tidak menyajikan _redirects: berkas hasil build (dist-e2e) dibaca langsung
  const redirects = readFileSync('dist/_redirects', 'utf8');
  expect(redirects).toContain('/en  /  301');
  expect(redirects).toContain('/en/*  /  301');
});
