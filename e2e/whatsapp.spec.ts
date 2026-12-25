import { expect } from '@playwright/test';
import { E2E_BARBERS, E2E_BRANCHES, E2E_HERO_CTA } from './fixtures/content';
import { expectNoHorizontalScroll, parseWa, test } from './helpers';

/**
 * Situs statis: semua tombol booking & pesan membuka WhatsApp cabang yang benar (360 px & desktop),
 * tidak ada request ke /api/*, rute fitur yang dicabut → beranda (bila pernah ditautkan) atau 404.
 */
// Cabang & barber uji tetap (Aktif, nomor WhatsApp uji), bukan data CMS: lihat e2e/fixtures/content.ts & npm run build:e2e
const { bogor, cibubur } = E2E_BRANCHES;
// URL staging/produksi sungguhan (E2E_BASE_URL) memakai data CMS, bukan data uji: tes per cabang dilewati
const fixtureBuild = !process.env.E2E_BASE_URL;
const barbers: readonly { name: string; branchSlug: string; whatsappNumber?: string; isActive?: boolean }[] = E2E_BARBERS;

/**
 * Tombol booking/pesan. Sengaja tidak termasuk: footer (WhatsApp PUSAT untuk pertanyaan umum) dan section Cuci Sepatu
 * (selalu ke nomor partner / cabang partner, diuji di shoe-care.spec.ts).
 */
const waLinks = (page: import('@playwright/test').Page) =>
  page.locator('a[href^="https://wa.me/"]').evaluateAll((els) =>
    els.filter((a) => !a.closest('footer, #cuci-sepatu')).map((a) => ({ href: (a as HTMLAnchorElement).href, label: (a.textContent ?? '').trim().replace(/\s+/g, ' ') })),
  );

test('belum memilih cabang: tombol hero → pemilih cabang → WhatsApp cabang itu dengan pesan menyebut cabang', async ({ page, context, apiCalls }) => {
  test.skip(!fixtureBuild, 'butuh build E2E (data uji)');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const hero = page.getByRole('link', { name: E2E_HERO_CTA }).first();
  await expect(hero).toBeVisible();
  await hero.click();
  const picker = page.getByRole('dialog', { name: 'Pilih cabang' });
  await picker.getByRole('button', { name: /Cibubur/ }).click(); // kota
  const popup = context.waitForEvent('page');
  await picker.getByRole('button', { name: /^Cibubur/ }).last().click(); // cabang
  const wa = parseWa((await popup).url());
  expect(wa.number).toBe(cibubur.whatsappNumber);
  expect(wa.text).toContain(`cabang ${cibubur.name}`);
  await expectNoHorizontalScroll(page);
  expect(apiCalls).toEqual([]);
});

test('setelah cabang dipilih: semua tombol booking/pesan di beranda langsung ke WhatsApp cabang itu', async ({ page, apiCalls }) => {
  test.skip(!fixtureBuild, 'butuh build E2E (data uji)');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate((slug) => localStorage.setItem('cutless:branch', slug), cibubur.slug);
  await page.reload({ waitUntil: 'domcontentloaded' });
  // Muat semua section (lazy) dengan menggulir sampai bawah
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
  });
  await expect(page.locator('#layanan a[href^="https://wa.me/"]').first()).toBeVisible();
  const links = await waLinks(page);
  const ownBarbers = new Map(barbers.filter((b) => b.whatsappNumber).map((b) => [b.name, b.whatsappNumber!]));
  // Tombol umum (hero, navbar "Booking Sekarang", CTA penutup, tombol melayang, kartu layanan & harga) → nomor cabang
  const general = links.filter((l) => ![...ownBarbers.keys()].some((name) => decodeURIComponent(l.href).includes(name)));
  expect(general.length).toBeGreaterThanOrEqual(5);
  for (const l of general) {
    const wa = parseWa(l.href);
    expect.soft(wa.number, l.label).toBe(cibubur.whatsappNumber);
    expect.soft(wa.text, l.label).toContain(`cabang ${cibubur.name}`);
  }
  // Pesan menyebut layanan / paket bila tombolnya di kartu layanan atau harga
  const texts = links.map((l) => parseWa(l.href).text);
  expect(texts.some((t) => /mau booking .*Haircut|layanan/i.test(t))).toBe(true);
  // Navbar "Booking Sekarang" (desktop) / tombol melayang
  const labels = links.map((l) => l.label.toLowerCase());
  expect(labels.some((t) => t.includes('booking'))).toBe(true);
  await expectNoHorizontalScroll(page);
  expect(apiCalls).toEqual([]);
});

test('kartu hairstylist: WhatsApp hairstylist (atau cabangnya) dengan nama kapster & cabang', async ({ page, context }) => {
  test.skip(!fixtureBuild, 'butuh build E2E (data uji)');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate((slug) => localStorage.setItem('cutless:branch', slug), bogor.slug);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#hairstylist').scrollIntoViewIfNeeded();
  const active = barbers.filter((b) => b.isActive !== false && b.branchSlug === bogor.slug);
  const links = await page.locator('#hairstylist a[href^="https://wa.me/"]').evaluateAll((els) => els.map((a) => (a as HTMLAnchorElement).href));
  expect(links.length).toBeGreaterThan(0);
  for (const href of links) {
    const wa = parseWa(href);
    const barber = active.find((b) => wa.text.includes(b.name));
    expect(barber, wa.text).toBeTruthy();
    expect(wa.number).toBe(barber!.whatsappNumber || bogor.whatsappNumber);
    expect(wa.text).toContain(`cabang ${bogor.name}`);
    // Template pesan booking kapster (Pengaturan Situs): {barber} = nama barber yang diklik
    expect(wa.text).toContain(`Kapster Pilihan: ${barber!.name}`);
    expect(wa.text).toContain('Nama Lengkap:');
  }
  // Klik tombol "Booking [nama]" sungguhan membuka wa.me dengan nama kapster yang benar
  const first = active[0];
  const button = page.locator('#hairstylist a[href^="https://wa.me/"]', { hasText: first.name }).first();
  if (await button.count()) {
    const popup = context.waitForEvent('page');
    await button.click();
    expect(parseWa((await popup).url()).text).toContain(`Kapster Pilihan: ${first.name}`);
  }
});

test('halaman /cabang/:slug: tombol booking selalu ke cabang halaman itu (bukan cabang tersimpan)', async ({ page, apiCalls }) => {
  test.skip(!fixtureBuild, 'butuh build E2E (data uji)');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate((slug) => localStorage.setItem('cutless:branch', slug), cibubur.slug);
  await page.goto(`/cabang/${bogor.slug}/`, { waitUntil: 'domcontentloaded' });
  const book = page.getByRole('main').locator('a[href^="https://wa.me/"]').first();
  await expect(book).toBeVisible();
  const wa = parseWa((await book.getAttribute('href'))!);
  expect(wa.number).toBe(bogor.whatsappNumber);
  expect(wa.text).toContain(`cabang ${bogor.name}`);
  await expectNoHorizontalScroll(page);
  expect(apiCalls).toEqual([]);
});

test('rute fitur yang dicabut: /booking/saya & /shop → beranda, lainnya 404', async ({ page }) => {
  // /booking & /booking/ = halaman admin bot booking bila bot aktif (build uji ini aktif; 403 tanpa Access: e2e/bot-booking.spec.ts).
  // Bot mati: /booking → 301 ke beranda (tests/bot-admin.test.ts). Rute lama di bawahnya selalu ke beranda.
  for (const path of ['/booking/saya', '/shop', '/shop/beard-oil']) {
    const r = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(new URL(page.url()).pathname, path).toBe('/');
    expect(r?.status()).toBe(200);
  }
  for (const path of ['/masuk', '/profil', '/pesanan', '/admin', '/api/health']) {
    const r = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(r?.status(), path).toBe(404);
  }
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
