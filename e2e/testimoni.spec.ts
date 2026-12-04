import { expect, type Page } from '@playwright/test';
import { E2E_REVIEW, E2E_TESTIMONIALS } from './fixtures/content';
import { clsOf, expectNoHorizontalScroll, test } from './helpers';

/**
 * Section Testimoni di beranda (data uji e2e/fixtures/content.ts → E2E_TESTIMONIALS: 8 entri = 7 aktif + 1 nonaktif):
 * - varian "testimoni" (:8790): halaman /review/ aktif + ID widget → tombol ke /review/ (tab sama);
 * - varian "review-kosong" (:8789): /review/ aktif TANPA ID (halaman tanpa widget) → tombol ke link Google (tab baru).
 * Maksimal 5 slide menurut Urutan. Build bawaan & uniform tidak menyalakan section ini. Dijalankan di HP 360 px & desktop.
 */
test.skip(!!process.env.E2E_BASE_URL, 'butuh build E2E (data uji)');

const TESTIMONI_URL = 'http://localhost:8790';
const KOSONG_URL = 'http://localhost:8789';
const SHOTS = '.playwright-cli';
const section = (page: Page) => page.locator('#testimoni');

async function open(page: Page, base: string) {
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await section(page).scrollIntoViewIfNeeded();
  await expect(section(page).locator('.swiper-slide').first()).toBeAttached({ timeout: 20_000 });
}

test('7 testimoni aktif → 5 slide menurut Urutan; yang nonaktif dan kelebihan tidak ada di halaman', async ({ page }) => {
  await open(page, TESTIMONI_URL);
  const slides = section(page).locator('.swiper-slide');
  await expect(slides).toHaveCount(5);
  expect(await slides.locator('h3').allTextContents()).toEqual(E2E_TESTIMONIALS.shown);
  const all = await page.locator('body').innerText();
  for (const gone of [...E2E_TESTIMONIALS.overflow, E2E_TESTIMONIALS.inactive]) expect(all).not.toContain(gone);
});

test('tombol "Lihat semua ulasan": /review/ aktif + ID → tautan internal di tab yang sama', async ({ page }) => {
  await open(page, TESTIMONI_URL);
  const cta = section(page).getByRole('link', { name: 'Lihat semua ulasan' });
  await expect(cta).toHaveAttribute('href', '/review/');
  await expect(cta).not.toHaveAttribute('target', /.+/);
  await expect(section(page).locator('a[href^="https://www.google.com"]')).toHaveCount(0);
  await cta.click();
  await expect(page).toHaveURL(`${TESTIMONI_URL}/review/`);
  await expect(page.locator('main h1')).toContainText('Ulasan Google');
});

test('halaman /review/ tanpa widget (ID kosong) → tombol ke link Google di tab baru, tanpa tautan ke /review/', async ({ page }) => {
  await open(page, KOSONG_URL);
  await expect(section(page).locator('.swiper-slide')).toHaveCount(5);
  const cta = section(page).getByRole('link', { name: 'Lihat semua ulasan' });
  await expect(cta).toHaveAttribute('href', E2E_REVIEW.googleUrl);
  await expect(cta).toHaveAttribute('target', '_blank');
  await expect(cta).toHaveAttribute('rel', /noopener/);
  await expect(section(page).locator('a[href="/review/"]')).toHaveCount(0);
});

test('build tanpa Testimoni (bawaan): section tidak ada', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(section(page)).toHaveCount(0);
});

for (const [name, base] of [['/review/ aktif', TESTIMONI_URL], ['ke Google', KOSONG_URL]] as const) {
  test(`tanpa scroll horizontal di 360/768/1280 px dan CLS < 0,005 (${name})`, async ({ page }, testInfo) => {
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await expect(page.locator('main h1').first()).toBeVisible();
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await section(page).scrollIntoViewIfNeeded();
      await expect(section(page).locator('.swiper-slide').first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    const cls = await clsOf(page);
    testInfo.annotations.push({ type: 'CLS', description: `${testInfo.project.name} ${name}: ${cls.toFixed(5)}` });
    console.log(`[CLS] ${testInfo.project.name} / testimoni ${name}: ${cls.toFixed(5)}`);
    expect(cls).toBeLessThan(0.005);
  });
}

test('tangkapan layar 360/768/1280 (tombol ke /review/ dan ke Google)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'hp', 'cukup sekali; ukuran layar diatur di dalam tes');
  for (const [tag, base] of [['review', TESTIMONI_URL], ['google', KOSONG_URL]] as const) {
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: width === 1280 ? 900 : 800 });
      await open(page, base);
      await section(page).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/testimoni-${tag}-${width}.png` });
    }
  }
});
