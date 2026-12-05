import { expect, type Page, type Route } from '@playwright/test';
import { E2E_BRANCHES, E2E_REVIEW, E2E_SITE_NAME } from './fixtures/content';
import { clsOf, expectNoHorizontalScroll, test } from './helpers';

/**
 * Halaman /review/ (widget Google Reviews SociableKIT) mengikuti Tampilkan halaman Review saat build:
 * - build bawaan (Worker, :8787): MATI → /review* 301 ke beranda, tidak di menu/sitemap/llms.txt, skrip tidak pernah diminta;
 * - varian uniform (:8788): aktif + ID widget + cabang sumber → widget dimuat lazy, tepat sekali, hanya dari domain yang diizinkan;
 * - varian review-kosong (:8789): aktif TANPA ID → hanya tautan Google, tanpa skrip.
 * Skrip SociableKIT SELALU di-stub dengan page.route: tidak ada permintaan ke jaringan asli. Dijalankan di HP 360 px & desktop.
 */
test.skip(!!process.env.E2E_BASE_URL, 'butuh build E2E (data uji)');

const UNIFORM_URL = 'http://localhost:8788';
const KOSONG_URL = 'http://localhost:8789';
const WIDGET_HOST = 'widgets.sociablekit.com';
const BRANCH = E2E_BRANCHES.cibubur.name;
const SHOTS = '.playwright-cli';

/** Pesan jujur & tautan yang harus selalu ada saat halaman aktif */
const H1 = `Ulasan Google ${E2E_SITE_NAME} ${BRANCH}`;
const H1_TANPA_CABANG = `Ulasan Google ${E2E_SITE_NAME}`;

/** Isi widget uji: kartu gelap seperti dashboard (±#15191e), grid, tinggi realistis; baru tiba setelah jeda jaringan */
const STUB_JS = `(() => {
  const el = document.querySelector('.sk-ww-google-reviews');
  if (!el) return;
  const card = (i) => '<article style="background:#15191e;color:#f2efea;border-radius:8px;padding:16px;min-height:200px"><strong style="color:#f2efea">Pengulas Uji ' + i + '</strong><p style="color:#f2efea">Ulasan uji nomor ' + i + '. Teks ini hanya data uji e2e.</p><span style="color:#ffd24a">★★★★★</span></article>';
  setTimeout(() => {
    el.innerHTML = '<div data-stub-widget style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;padding:16px">' + [1, 2, 3, 4, 5, 6].map(card).join('') + '</div><p style="color:#f2efea;padding:0 16px 16px">Powered by SociableKIT</p>';
  }, 250);
})();`;

/** Catat setiap permintaan ke domain SociableKIT (dan ke domain pihak ketiga mana pun) di seluruh konteks */
function trackExternal(page: Page) {
  const widget: string[] = [];
  const external: string[] = [];
  page.context().on('request', (r) => {
    const u = new URL(r.url());
    if (u.host === WIDGET_HOST) widget.push(r.url());
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http') && u.host !== WIDGET_HOST) external.push(r.url());
  });
  return { widget, external };
}

async function stubWidget(page: Page, handler: (route: Route) => Promise<void> | void = (route) => route.fulfill({ contentType: 'application/javascript', body: STUB_JS })) {
  await page.route(`https://${WIDGET_HOST}/**`, handler);
}

const holder = (page: Page) => page.getByRole('region', { name: 'Ulasan Google', exact: true });

/** Gulirkan sampai wadah widget tepat di tepi atas layar */
const scrollToWidget = (page: Page) => holder(page).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));

/* ---------- Toggle MATI (build bawaan) ---------- */

test.describe('toggle mati (default)', () => {
  test('/review & /review/ → 301 ke beranda; tidak di sitemap, llms.txt, menu, footer', async ({ page, request, isMobile }) => {
    for (const path of ['/review', '/review/', '/review/apa-saja']) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(301);
      expect(new URL(res.headers().location, 'http://localhost:8787').pathname, path).toBe('/');
    }
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/review');
    expect(await (await request.get('/llms.txt')).text()).not.toContain('/review');
    const klik = await (await request.get('/klik-wa.json')).json();
    expect(klik.pages.some((p: string) => p.startsWith('/review'))).toBe(false);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main h1').first()).toBeVisible();
    if (isMobile) await page.getByRole('button', { name: 'Buka menu' }).click();
    await expect(page.locator('a[href="/review/"]')).toHaveCount(0);
  });

  test('skrip widget tidak pernah diminta: beranda sampai dasar halaman, /kebijakan-privasi/, /cabang/', async ({ page }) => {
    const seen = trackExternal(page);
    await stubWidget(page);
    for (const path of ['/', '/kebijakan-privasi/', '/cabang/']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(600);
    }
    expect(seen.widget).toEqual([]);
    expect(await page.evaluate(() => document.querySelectorAll('script[src*="sociablekit"], .sk-ww-google-reviews').length)).toBe(0);
  });

  test('kebijakan privasi tidak menyebut SociableKIT saat halaman mati', async ({ page }) => {
    await page.goto('/kebijakan-privasi/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Kebijakan Privasi' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('SociableKIT');
  });
});

/* ---------- Toggle AKTIF + ID widget (varian uniform) ---------- */

test.describe('toggle aktif + ID widget', () => {
  test('HTML statis: satu <main>, satu <h1>, cabang, tautan Google, <noscript>; tanpa skrip pihak ketiga & tanpa JSON-LD Review', async ({ request }) => {
    const html = await (await request.get(`${UNIFORM_URL}/review/`)).text();
    expect(html.match(/<main[\s>]/g)).toHaveLength(1);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain(`<h1>${H1}</h1>`);
    expect(html).toContain(`hanya dari cabang ${BRANCH}`);
    expect(html).toContain(`href="${E2E_REVIEW.googleUrl}"`);
    expect(html).toMatch(/<noscript><p>[^<]+<\/p><p><a href="[^"]+"/);
    expect(html).not.toMatch(/sociablekit\.com|sk-ww|data-embed-id/i);
    expect(html).toContain(`<link rel="canonical" href="http://localhost:8788/review/" />`);
    const description = html.match(/<meta name="description" content="([^"]*)"/)![1];
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toContain(BRANCH);
    expect(html).not.toMatch(/"@type"\s*:\s*"(?:Review|AggregateRating)"/);
    expect(html).not.toMatch(/rel="(?:preconnect|dns-prefetch|prefetch|preload)"[^>]*sociablekit/i);
  });

  test('sitemap, llms.txt, daftar klik WA, menu HP & footer memuat /review/ (navbar desktop tidak)', async ({ page, request, isMobile }) => {
    expect(await (await request.get(`${UNIFORM_URL}/sitemap.xml`)).text()).toContain('/review/</loc>');
    expect(await (await request.get(`${UNIFORM_URL}/llms.txt`)).text()).toContain(`[${H1}](http://localhost:8788/review/)`);
    expect((await (await request.get(`${UNIFORM_URL}/klik-wa.json`)).json()).pages).toContain('/review/');
    expect((await request.get(`${UNIFORM_URL}/review`, { maxRedirects: 0 })).status()).not.toBe(301);
    await page.goto(`${UNIFORM_URL}/`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('footer').getByRole('link', { name: 'Ulasan', exact: true })).toHaveAttribute('href', '/review/');
    if (isMobile) {
      await page.getByRole('button', { name: 'Buka menu' }).click();
      await expect(page.locator('#mobile-menu').getByRole('link', { name: 'Ulasan', exact: true })).toHaveAttribute('href', '/review/');
    } else {
      await expect(page.locator('header nav a[href="/review/"]')).toHaveCount(0);
    }
  });

  test('skrip TIDAK diminta di halaman lain walau toggle aktif (hanya dimuat di /review/)', async ({ page }) => {
    const seen = trackExternal(page);
    await stubWidget(page);
    for (const path of ['/', '/kebijakan-privasi/', '/kabar/', `/cabang/${E2E_BRANCHES.cibubur.slug}/`]) {
      await page.goto(`${UNIFORM_URL}${path}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(500);
    }
    expect(seen.widget).toEqual([]);
  });

  test('lazy: tidak diminta sebelum wadah mendekati viewport; lalu tepat satu kali, hanya ke domain & alamat yang diizinkan', async ({ page }) => {
    const seen = trackExternal(page);
    await stubWidget(page);
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 300 });
    await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
    // Prasyarat: wadah lebih jauh dari viewport + margin pramuat (200 px)
    const top = await holder(page).evaluate((el) => el.getBoundingClientRect().top);
    expect(top, 'wadah harus di luar viewport + 200 px agar tes ini bermakna').toBeGreaterThan(300 + 200);
    await page.waitForTimeout(1500);
    expect(seen.widget, 'belum digulir → belum diminta').toEqual([]);
    expect(await page.locator('script[src*="sociablekit"]').count()).toBe(0);
    await scrollToWidget(page);
    await expect(page.locator('[data-stub-widget]')).toBeVisible();
    // Gulir bolak-balik: tidak ada permintaan ke-2
    for (const y of [0, 3000, 0, 3000]) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(150);
    }
    expect(seen.widget).toEqual([E2E_REVIEW.scriptUrl]);
    expect(await page.locator('script[src*="sociablekit"]').count()).toBe(1);
    expect(seen.external, 'tidak ada domain pihak ketiga lain').toEqual([]);
  });

  test('wadah memakai kelas & ID dari kode embed; dilabeli untuk pembaca layar; petunjuk hilang saat widget tiba', async ({ page }) => {
    await stubWidget(page);
    await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
    const slot = holder(page).locator('.sk-ww-google-reviews');
    await expect(slot).toHaveAttribute('data-embed-id', E2E_REVIEW.widgetId);
    await scrollToWidget(page);
    await expect(page.locator('[data-stub-widget]')).toBeVisible();
    await expect(holder(page).getByText('Ulasan dimuat saat Anda menggulir')).toBeHidden();
    // Tulisan milik widget tidak disembunyikan/diubah
    await expect(holder(page).getByText('Powered by SociableKIT')).toBeVisible();
  });

  test('skrip gagal (diblokir) atau 404 → pesan singkat + tautan Google; tanpa error halaman; satu <main>', async ({ page }) => {
    for (const mode of ['abort', '404'] as const) {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.unroute(`https://${WIDGET_HOST}/**`);
      await stubWidget(page, (route) => (mode === 'abort' ? route.abort('blockedbyclient') : route.fulfill({ status: 404, contentType: 'text/plain', body: 'tidak ada' })));
      await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
      await scrollToWidget(page);
      const fallback = holder(page).getByRole('status');
      await expect(fallback, mode).toContainText('Ulasan belum bisa ditampilkan di sini saat ini');
      await expect(fallback.getByRole('link', { name: 'Lihat semua ulasan di Google' })).toHaveAttribute('href', E2E_REVIEW.googleUrl);
      await expect(page.locator('main')).toHaveCount(1);
      expect(errors, mode).toEqual([]);
    }
  });

  test('fokus keyboard terlihat pada tautan Google; tanpa scroll horizontal di 360/768/1280 px', async ({ page }) => {
    await stubWidget(page);
    await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
    const link = page.getByRole('article').getByRole('link', { name: 'Lihat semua ulasan di Google' });
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press('Tab');
      if (await link.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(link).toBeFocused();
    const ring = await link.evaluate((el) => {
      const s = getComputedStyle(el);
      return { outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, shadow: s.boxShadow !== 'none' };
    });
    expect(ring.outline || ring.shadow, 'indikator fokus terlihat').toBe(true);
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await scrollToWidget(page);
      await expect(page.locator('[data-stub-widget]')).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  });

  test('gerakan: halaman tidak menambahkan animasi di wadah widget (aman untuk prefers-reduced-motion)', async ({ page }) => {
    await stubWidget(page);
    await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
    await scrollToWidget(page);
    await expect(page.locator('[data-stub-widget]')).toBeVisible();
    const anim = await holder(page).evaluate((el) => {
      const nodes = [el, ...el.querySelectorAll<HTMLElement>(':scope > p, :scope > div:not(.sk-ww-google-reviews)')];
      return nodes.map((n) => getComputedStyle(n)).filter((s) => s.animationName !== 'none' || parseFloat(s.transitionDuration) > 0).length;
    });
    expect(anim).toBe(0);
  });

  test('latar area widget memakai nada gelap situs (bukan terang)', async ({ page }) => {
    await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
    const bg = await holder(page).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).toBe('rgb(12, 16, 20)');
  });

  test('CLS < 0,005 sejak muat, saat widget tiba, sampai footer', async ({ page }, testInfo) => {
    await stubWidget(page);
    await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
    await scrollToWidget(page);
    await expect(page.locator('[data-stub-widget]')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    const cls = await clsOf(page);
    testInfo.annotations.push({ type: 'CLS', description: `${testInfo.project.name}: ${cls.toFixed(5)}` });
    console.log(`[CLS] ${testInfo.project.name} /review/ widget tiba: ${cls.toFixed(5)}`);
    expect(cls).toBeLessThan(0.005);
  });

  test('kebijakan privasi menyebut widget SociableKIT (pihak ketiga) saat halaman aktif', async ({ page }) => {
    await page.goto(`${UNIFORM_URL}/kebijakan-privasi/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Kebijakan Privasi' })).toBeVisible();
    await expect(page.locator('main')).toContainText('Halaman /review/ memuat widget ulasan Google dari SociableKIT, layanan pihak ketiga');
  });
});

/* ---------- Toggle aktif TANPA ID widget (varian review-kosong) ---------- */

test.describe('toggle aktif, ID widget kosong', () => {
  test('hanya tautan Google: tanpa wadah, tanpa skrip, tanpa permintaan ke SociableKIT; tanpa sebutan cabang', async ({ page, request }) => {
    const seen = trackExternal(page);
    await stubWidget(page);
    const html = await (await request.get(`${KOSONG_URL}/review/`)).text();
    expect(html).not.toContain('<noscript><p>Aktifkan JavaScript untuk melihat ulasan');
    await page.goto(`${KOSONG_URL}/review/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: H1_TANPA_CABANG })).toBeVisible();
    await expect(page.locator('main')).not.toContainText(BRANCH);
    await expect(page.getByRole('link', { name: 'Lihat semua ulasan di Google' })).toHaveAttribute('href', E2E_REVIEW.googleUrl);
    await expect(page.locator('.sk-ww-google-reviews, [role="region"][aria-label="Ulasan Google"]')).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(800);
    expect(seen.widget).toEqual([]);
    expect(await page.locator('script[src*="sociablekit"]').count()).toBe(0);
    await expect(page.locator('main')).toHaveCount(1);
    await expectNoHorizontalScroll(page);
  });

  test('kebijakan privasi tidak menyebut SociableKIT bila tidak ada widget', async ({ page }) => {
    await page.goto(`${KOSONG_URL}/kebijakan-privasi/`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Kebijakan Privasi' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('SociableKIT');
  });
});

/* ---------- Tangkapan layar (gitignored): sebelum widget, sesudah widget (stub), ID kosong ---------- */

test('tangkapan layar 360/768/1280: sebelum widget dimuat, sesudah widget (stub), ID kosong', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'hp', 'cukup sekali; ukuran layar diatur di dalam tes');
  for (const width of [360, 768, 1280]) {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const height = width === 1280 ? 900 : 800;
    await page.setViewportSize({ width, height });
    await page.unroute(`https://${WIDGET_HOST}/**`).catch(() => undefined);
    await stubWidget(page, async (route) => {
      await gate;
      await route.fulfill({ contentType: 'application/javascript', body: STUB_JS });
    });
    await page.goto(`${UNIFORM_URL}/review/`, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${SHOTS}/review-sebelum-${width}.png`, fullPage: false });
    await scrollToWidget(page);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/review-sebelum-widget-${width}.png`, fullPage: false });
    release();
    await expect(page.locator('[data-stub-widget]')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/review-sesudah-${width}.png`, fullPage: false });
    await page.goto(`${KOSONG_URL}/review/`, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { level: 1, name: H1_TANPA_CABANG })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/review-id-kosong-${width}.png`, fullPage: false });
  }
});
