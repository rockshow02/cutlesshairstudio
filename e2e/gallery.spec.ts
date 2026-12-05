import { expect, type Page } from '@playwright/test';
import { E2E_GALLERY, E2E_GALLERY_NO_LABEL } from './fixtures/content';
import { clsOf, expectNoHorizontalScroll, test } from './helpers';

/**
 * Galeri (data uji e2e/fixtures/content.ts → E2E_GALLERY): kartu foto tegak seragam 4:5 dengan label "<nama gaya> by <barber>",
 * 360 px (HP) & desktop; 768 px lewat setViewportSize. Barber hanya pada sebagian foto; tanpa barber → hanya nama gaya.
 */
test.skip(!!process.env.E2E_BASE_URL, 'butuh build E2E (data uji)');

const [withBarber, styleOnly, longName, noCaption] = E2E_GALLERY;
const NAMES = {
  withBarber: `${withBarber.caption} by ${withBarber.barber}`,
  styleOnly: styleOnly.caption,
  longName: `${longName.caption} by ${longName.barber}`,
  noCaption: noCaption.styleCategory,
};
const WIDTHS = [
  { w: 360, cols: 2 },
  { w: 768, cols: 3 },
  { w: 1280, cols: 4 },
] as const;

const gallery = (page: Page) => page.locator('#galeri');
const tile = (page: Page, name: string) => gallery(page).getByRole('button', { name, exact: true });

async function openGallery(page: Page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#lokasi')).toBeAttached({ timeout: 20_000 });
  await tile(page, NAMES.withBarber).scrollIntoViewIfNeeded();
  await expect(tile(page, NAMES.withBarber)).toBeVisible();
}

test('label: "Gaya by Barber" bila barber diisi, hanya nama gaya bila kosong, gaya rambut bila nama gaya kosong; alt foto tetap dari altText', async ({ page }) => {
  await openGallery(page);
  await expect(gallery(page).locator('ul > li')).toHaveCount(E2E_GALLERY.length + E2E_GALLERY_NO_LABEL.length);
  for (const name of [NAMES.withBarber, NAMES.styleOnly, NAMES.longName, NAMES.noCaption]) await expect(tile(page, name)).toBeVisible();
  // Teks yang terlihat = nama aksesibel (tidak ada teks tersembunyi tambahan, tidak terbaca dua kali)
  expect(await tile(page, NAMES.withBarber).innerText()).toBe(`${withBarber.caption}\nby ${withBarber.barber}`);
  expect(await tile(page, NAMES.styleOnly).innerText()).toBe(styleOnly.caption);
  expect(await tile(page, NAMES.noCaption).innerText()).toBe(noCaption.styleCategory);
  await expect(tile(page, NAMES.styleOnly)).not.toContainText('by');
  await expect(tile(page, NAMES.withBarber).locator('img')).toHaveAttribute('alt', 'Foto galeri uji 1');
  // Ikon panah dekoratif
  await expect(tile(page, NAMES.withBarber).locator('[aria-hidden="true"] svg')).toHaveCount(1);
  await expect(gallery(page).locator('button')).toHaveCount(E2E_GALLERY.length + E2E_GALLERY_NO_LABEL.length);
});

for (const { w, cols } of WIDTHS) {
  test(`${w} px: ${cols} kolom, kartu seragam 4:5, label di dalam kartu (nama panjang dipotong), tanpa scroll horizontal, CLS < 0,005`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await openGallery(page);
    const m = await gallery(page).locator('ul > li > button[data-label="on"]').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        const label = e.querySelector('span[id]')!.getBoundingClientRect();
        const title = e.querySelector('span[id] > span')! as HTMLElement;
        return { left: Math.round(r.left), top: Math.round(r.top), w: r.width, h: r.height, labelIn: label.left >= r.left - 0.5 && label.right <= r.right + 0.5 && label.bottom <= r.bottom + 0.5, truncated: title.scrollWidth > title.clientWidth };
      }),
    );
    expect(m).toHaveLength(E2E_GALLERY.length);
    for (const t of m) {
      expect(t.w / t.h, 'rasio 4:5').toBeCloseTo(0.8, 2);
      expect(t.labelIn).toBe(true);
    }
    expect(new Set(m.map((t) => Math.round(t.w))).size, 'lebar kartu seragam').toBe(1);
    expect(new Set(m.filter((t) => t.top === m[0].top).map((t) => t.left)).size, 'kolom per baris').toBe(Math.min(cols, E2E_GALLERY.length));
    expect(m[2].truncated, 'nama gaya panjang dipotong ellipsis').toBe(true);
    expect(m[0].truncated).toBe(false);
    await expectNoHorizontalScroll(page);
    await expect(page.locator('main')).toHaveCount(1);
    expect(await clsOf(page)).toBeLessThan(0.005);
  });
}

test('kartu = satu <button> yang membuka lightbox; lightbox memuat "by <barber>" bila ada; Esc menutup dan fokus kembali', async ({ page }) => {
  await openGallery(page);
  await tile(page, NAMES.withBarber).click();
  const dialog = page.getByRole('dialog', { name: withBarber.caption });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('figcaption')).toHaveText(`${withBarber.caption} by ${withBarber.barber}`);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(tile(page, NAMES.withBarber)).toBeFocused();

  await tile(page, NAMES.styleOnly).click();
  const d2 = page.getByRole('dialog', { name: styleOnly.caption });
  await expect(d2.locator('figcaption')).toHaveText(styleOnly.caption);
  await page.keyboard.press('Escape');
});

test('panah di kanan atas berubah ke warna aksen saat hover (desktop) dan fokus keyboard', async ({ page, isMobile }) => {
  await openGallery(page);
  const arrow = (name: string) => tile(page, name).locator('span[aria-hidden="true"]');
  const bg = (name: string) => arrow(name).evaluate((e) => getComputedStyle(e).backgroundColor);
  const rest = await bg(NAMES.styleOnly);
  if (!isMobile) {
    await tile(page, NAMES.styleOnly).hover();
    await expect.poll(() => bg(NAMES.styleOnly)).not.toBe(rest);
    await page.mouse.move(0, 0);
    await expect.poll(() => bg(NAMES.styleOnly)).toBe(rest);
  }
  await tile(page, NAMES.withBarber).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(tile(page, NAMES.withBarber)).toBeFocused();
  await expect.poll(() => bg(NAMES.withBarber)).not.toBe(rest);
  const outline = await tile(page, NAMES.withBarber).evaluate((e) => getComputedStyle(e).outlineStyle);
  expect(outline).not.toBe('none');
});

/* ---------- showLabel: false (tulisan gaya/barber sudah ada di gambar) ---------- */

const [noLabelNamed] = E2E_GALLERY_NO_LABEL;
const NO_LABEL_NAMES = { named: `${noLabelNamed.caption} by ${noLabelNamed.barber}`, plain: `Foto galeri uji ${E2E_GALLERY.length + 2}` };
const SHOTS = '.playwright-cli';

test('showLabel mati: tanpa kotak label, tombol tetap bernama (gaya + barber, atau deskripsi foto), tidak terbaca dua kali; panah & kartu berlabel tidak berubah', async ({ page }) => {
  await openGallery(page);
  for (const name of Object.values(NO_LABEL_NAMES)) {
    const t = tile(page, name);
    await expect(t).toBeVisible();
    await expect(t).toHaveAttribute('data-label', 'off');
    await expect(t.locator('span[id]')).toHaveCount(0);
    expect(await t.innerText(), 'tidak ada teks visual').toBe('');
    // Nama dari satu aria-label (bukan labelledby + teks), jadi tidak diulang oleh pembaca layar
    await expect(t).toHaveAttribute('aria-label', name);
    await expect(t).not.toHaveAttribute('aria-labelledby', /.+/);
    await expect(t.locator('span[aria-hidden="true"] svg')).toHaveCount(1);
    await expect(t).toHaveAttribute('aria-haspopup', 'dialog');
  }
  // Nama gaya & barber tidak tampil sebagai teks di mana pun di kartu itu
  await expect(gallery(page).getByText(noLabelNamed.caption, { exact: true })).toHaveCount(0);
  // Kartu berlabel tetap sama
  for (const name of [NAMES.withBarber, NAMES.styleOnly, NAMES.longName, NAMES.noCaption]) await expect(tile(page, name)).toHaveAttribute('data-label', 'on');
  expect(await tile(page, NAMES.withBarber).innerText()).toBe(`${withBarber.caption}\nby ${withBarber.barber}`);
});

test('lightbox kartu showLabel mati: tanpa keterangan gaya/barber; alt foto tetap; kartu berlabel tetap berketerangan', async ({ page }) => {
  await openGallery(page);
  await tile(page, NO_LABEL_NAMES.named).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('figcaption')).toHaveCount(0);
  await expect(dialog.locator('img')).toHaveAttribute('alt', `Foto galeri uji ${E2E_GALLERY.length + 1}`);
  await expect(dialog).not.toContainText(noLabelNamed.caption);
  await expect(dialog).not.toContainText('by ');
  await page.keyboard.press('Escape');
  await expect(tile(page, NO_LABEL_NAMES.named)).toBeFocused();
  await tile(page, NO_LABEL_NAMES.plain).click();
  await expect(page.getByRole('dialog').locator('figcaption')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await tile(page, NAMES.withBarber).click();
  await expect(page.getByRole('dialog').locator('figcaption')).toHaveText(`${withBarber.caption} by ${withBarber.barber}`);
  await page.keyboard.press('Escape');
});

test('pita foto section Lokasi: label hanya untuk foto showLabel menyala', async ({ page }) => {
  await openGallery(page);
  const marquee = page.locator('#lokasi').getByRole('group', { name: /foto/i });
  await marquee.scrollIntoViewIfNeeded();
  const figures = marquee.locator('figure');
  await expect(figures).toHaveCount(E2E_GALLERY.length + E2E_GALLERY_NO_LABEL.length);
  const captions = await marquee.locator('figcaption').allTextContents();
  expect(captions.sort()).toEqual([withBarber.caption, styleOnly.caption, longName.caption, noCaption.styleCategory].sort());
  await expect(marquee).not.toContainText(noLabelNamed.caption);
});

for (const { w } of WIDTHS) {
  test(`${w} px: kartu campuran berlabel & tanpa label seragam 4:5, tanpa scroll horizontal, CLS < 0,005`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: w, height: 900 });
    await openGallery(page);
    const dims = await gallery(page).locator('ul > li > button').evaluateAll((els) => els.map((e) => ({ w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })));
    expect(dims).toHaveLength(E2E_GALLERY.length + E2E_GALLERY_NO_LABEL.length);
    for (const d of dims) expect(d.w / d.h, 'rasio 4:5').toBeCloseTo(0.8, 2);
    expect(new Set(dims.map((d) => Math.round(d.w))).size).toBe(1);
    await expectNoHorizontalScroll(page);
    expect(await clsOf(page)).toBeLessThan(0.005);
    if (testInfo.project.name === 'hp') {
      await gallery(page).locator('ul').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/galeri-saklar-label-${w}.png` });
    }
  });
}
