# Carousel Panel Promo Beranda: Rencana

> **Untuk agen:** kerjakan task berurutan (executing-plans, inline). Langkah memakai checkbox.

**Tujuan:** panel promo beranda menjadi carousel (satu slide per tampilan) bila ada 2 promo atau lebih; 1 promo tetap seperti sekarang.

**Arsitektur:** daftar `<ul>` yang sama dipakai sebagai lintasan geser (CSS scroll-snap horizontal, tanpa dependensi). Semua `<li>` selalu ada di DOM dan di HTML statis. Kontrol (panah, titik) komponen React terpisah, hanya dirender bila kartu terlihat ≥ 2. Penyaringan cabang tidak berubah: React sudah menyaring lewat `promoPanelItems`, skrip pra-paint menyembunyikan `<li>` statis.

**Tech:** React 18, CSS Modules, Vitest, Playwright. Tanpa library baru, tanpa toggle baru (`showKabarPromoPanel` tetap satu-satunya).

**Spec:** prompt pemilik (keputusan desain disetujui), lanjutan [2026-12-03-promo-beranda.md](2026-12-03-promo-beranda.md).

## Batasan global

- Maksimal **5** slide (`PROMO_PANEL_MAX` 3 → 5). HTML statis memuat ≤ 5 `<li>` (teks statis ⊆ teks tampil, tanpa tanggal terbit).
- TANPA autoplay. CLS 0,00000 di beranda dan halaman cabang. Tinggi slide sama rata (grid meregangkan ke slide tertinggi; semua slide sudah di DOM sejak render pertama, jadi tinggi tidak berubah setelahnya).
- Jangan ubah `src/content` (data asli). Fixture bersama diubah seminimal mungkin dan dilaporkan.
- Versi tidak dinaikkan. Tes memakai fixture, bukan data CMS.

## Perilaku

| Kartu terlihat | Tampilan |
|---|---|
| 0 | panel tidak dirender (tetap) |
| 1 | kartu tunggal seperti sekarang, tanpa kontrol |
| 2–5 | carousel: panah prev/next + N titik |
| >5 | dipotong 5 pertama (urutan: paling cepat berakhir), HTML statis juga 5 |

- Setelah penyaringan cabang tersisa 1 kartu → tampilan 1 promo, kontrol hilang. Titik dan slide = kartu yang terlihat.
- Panah: tidak melingkar (prev nonaktif di slide pertama, next di terakhir). Disembunyikan di layar sentuh kasar (`@media (hover: none) and (pointer: coarse)`); titik tetap ada.
- Aksesibilitas: `<section>` panel diberi `aria-roledescription="carousel"` (sudah region berlabel judul) hanya bila ≥ 2 slide; tiap `<li>` `aria-roledescription="slide"` + `aria-label="n dari N"` (tetap `listitem`, tes lama tidak patah); tombol berlabel; lintasan fokus-able dan ArrowLeft/ArrowRight memindah slide; Tab ke tautan di slide lain menggulirkannya ke tampilan (bawaan browser).
- `prefers-reduced-motion: reduce` → geser tanpa animasi (`behavior: 'auto'`).
- HP 360 px: slide = kartu ditumpuk (poster atas, teks bawah), seperti kartu tunggal HP.

## Berkas

- `src/content/kabarSeo.ts`: `PROMO_PANEL_MAX = 5`.
- `src/lib/carousel.ts` (baru): `nearestSlide(scrollLeft: number, slideWidth: number, count: number): number`.
- `src/components/sections/PromoCarouselControls.tsx` (baru): `PromoCarouselControls({ track, count })`.
- `src/components/sections/KabarPromoPanel.tsx` + `.module.css`: pasang atribut a11y, ref lintasan, kontrol; CSS carousel menggantikan grid 2 kolom.
- `scripts/kabar.ts`, `scripts/vite-content-plugin.ts`: hanya komentar "maks. 3" → 5.
- `e2e/fixtures/content.ts`: tambah dua promo (lihat Task 4). `e2e/kabar.spec.ts`, `tests/*`: perbarui dan tambah tes.
- `docs/panduan-admin.md` (baris "Maksimal 3 kartu"). `.pages.yml` TIDAK disentuh (deskripsi `showKabarPromoPanel` masih "maksimal 3 kartu": usang, dilaporkan sebagai tindak lanjut karena validasi skema asli Pages CMS tidak bisa diulang dari repo).

## Fokus review (kasus yang mudah terlewat)

1. Cabang tersimpan dengan promo di urutan > 5 statis: panel kosong sampai React render (batas lama, kini 5).
2. Slug cabang usang di localStorage: kartu sempat hilang lalu muncul (batas lama, tidak diubah).
3. Promo tanpa poster di antara promo berposter tegak: slide teks-saja ikut setinggi slide tertinggi.
4. Jam pengunjung melewati akhir promo: jumlah titik harus turun, tanpa titik/slide kosong.
5. Jumlah kartu berubah saat cabang diganti: indeks aktif harus kembali valid (0).

---

### Task 1: Logika indeks slide + batas 5

**Files:** `src/lib/carousel.ts` (baru), `tests/carousel.test.ts` (baru), `src/content/kabarSeo.ts`, `tests/kabar.test.ts`.

**Interfaces:** Produces `nearestSlide(scrollLeft, slideWidth, count): number` (dibulatkan, dijepit 0..count-1; `slideWidth <= 0` → 0). Produces `PROMO_PANEL_MAX = 5`.

- [ ] Tes gagal dulu `tests/carousel.test.ts`: `nearestSlide(0,300,3)=0`, `(160,300,3)=1`, `(149,300,3)=0`, `(900,300,3)=2` (dijepit), `(-5,300,3)=0`, `(10,0,3)=0`. Tambah di `tests/kabar.test.ts`: `PROMO_PANEL_MAX` bernilai 5 dan `promoPanelItems(6 promo).slice(0, PROMO_PANEL_MAX)` berisi 5 dengan urutan validUntil terdekat.
- [ ] Jalankan `npx vitest run tests/carousel.test.ts tests/kabar.test.ts`; harapan: gagal.
- [ ] Implementasi `nearestSlide` dan ubah konstanta.
- [ ] Jalankan lagi; harapan: lolos. Commit.

### Task 2: Komponen kontrol + CSS carousel

**Files:** `PromoCarouselControls.tsx` (baru), `KabarPromoPanel.tsx`, `KabarPromoPanel.module.css`.

**Interfaces:** Consumes `nearestSlide`. `PromoCarouselControls({ track: HTMLUListElement | null; count: number })` merender panah (`aria-label` "Promo sebelumnya"/"Promo berikutnya") dan titik (`aria-label` "Ke promo n dari N", `aria-current` pada yang aktif); melacak indeks aktif dari event `scroll` lintasan (rAF); klik → `track.scrollTo({ left: i * track.clientWidth, behavior: reducedMotion ? 'auto' : 'smooth' })`; ArrowLeft/Right pada lintasan.

- [ ] Tes gagal dulu: e2e Task 4 (perilaku DOM diuji di browser; logika murni sudah diuji Task 1).
- [ ] Implementasi: `KabarPromoPanel` memegang `useRef` lintasan; `count ≥ 2` → `aria-roledescription="carousel"` di `<Section>` (periksa `Section` meneruskan props; bila tidak, bungkus `<div>` tanpa region ganda), `tabIndex={0}` + `aria-label` pada `<ul>`, kontrol di bawahnya; `<li>` mendapat atribut slide. Reset indeks ke 0 saat `count` berubah.
- [ ] CSS: `.grid:not([data-count='1'])` = `display:grid; grid-auto-flow:column; grid-auto-columns:100%; overflow-x:auto; scroll-snap-type:x mandatory; overscroll-behavior-x:contain; scrollbar-width:none`; `li` `scroll-snap-align:start`; kartu bergambar memakai layout 1fr/2fr di ≥ 768 px (seperti kartu tunggal sekarang). Hapus aturan grid 2 kolom. Panah `display:none` di `(hover: none) and (pointer: coarse)`.
- [ ] `npm run typecheck && npm run lint`; commit.

### Task 3: HTML statis dan komentar

- [ ] Perbarui komentar "maks. 3" di `scripts/kabar.ts` dan `scripts/vite-content-plugin.ts`; tes `tests/kabar-build.test.ts` tetap (tidak ada pemotongan di `promoPanelBody`). Tambah tes: 5 kartu → 5 `<li data-branches>`, tanpa `<button>`/kontrol, teks statis tetap ⊆ teks kartu.
- [ ] `npx vitest run`; commit.

### Task 4: Fixture dan e2e

**Files:** `e2e/fixtures/content.ts`, `e2e/kabar.spec.ts`.

- [ ] Fixture (dilaporkan): tambah SATU promo, `promoLima` (semua cabang), `validUntil: '2099-01-15'` (sebelum jam uji April 2099, jadi jumlah di tes jam 2099 tidak berubah). Hasil: tanpa cabang = 5, Cibubur = 5, Bogor = 3. Kasus > 5 hanya diuji di unit (potong 5 + HTML statis 5). Perbarui komentar fixture, daftar `ACTIVE`, dan urutan di tes `/kabar/` & kotak cabang.
- [ ] Tes e2e (hp & desktop): carousel muncul untuk ≥ 2 dan tidak untuk 1 (Bogor, jam Juli 2099); jumlah slide dan titik = kartu terlihat per cabang; panah menggeser dan nonaktif di ujung; titik menggeser dan `aria-current` ikut; ArrowRight di lintasan; fokus Tab ke tautan slide 2 menggulirkannya; label a11y (`carousel`, "n dari N", tombol); `reducedMotion: 'no-preference'` memakai scroll halus dan `reduce` tanpa animasi; slide sama tinggi; pra-paint maks. 5 sejak frame pertama; ganti cabang mengembalikan indeks 0; CLS tetap 0 (tes yang ada). Perbarui tes tata letak lama (grid 2 kolom) dan "maks. 3".
- [ ] Jalankan `npx playwright test e2e/kabar.spec.ts`; commit.

### Task 5: Dokumentasi, verifikasi, PR

- [ ] `docs/panduan-admin.md` dan deskripsi `.pages.yml` (maks. 5, geser/slide). Bila `.pages.yml` berubah: validasi dengan skema asli Pages CMS (aturan `view.sort` array), seperti PR panel sebelumnya.
- [ ] Verifikasi: `npx vitest run`, `npm run typecheck`, `npm run lint`, `npm run check:content` (catat bila gagal karena data CMS, jangan diubah), `npx playwright test` penuh.
- [ ] Screenshot 360/1280/1920 px untuk 1, 2, 3, 5 promo.
- [ ] Push `feat/promo-carousel`, beri link compare ke `staging`; deskripsi PR memuat batas yang diketahui. JANGAN merge.
