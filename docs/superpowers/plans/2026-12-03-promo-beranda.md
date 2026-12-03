# Panel Promo di Beranda Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (tugas kecil-menengah, satu pemilik) atau superpowers:subagent-driven-development. Steps memakai checkbox.

**Goal:** Panel promo di beranda tepat di bawah Hero, berisi promo Kabar (kind Promo, Terbit, masa berlaku WIB) untuk cabang yang dipilih pengunjung; toggle CMS default mati.

**Architecture:** Memakai ulang `groupKabar`/`kabarForBranch` (src/content/kabarSeo.ts) dan pola banner: HTML statis di `homeBody` + saringan pra-paint `data-kabar-end`, komponen React yang menghitung ulang dari jam pengunjung dan `useBranch().effective`. Tombol WhatsApp lewat `useBooking` (sudah menangani cabang terpilih / pemilih cabang).

**Tech Stack:** React 19 + Vite (createRoot, bukan hydrate), Zod (`src/content/schema.ts`), Pages CMS (`.pages.yml`), Vitest, Playwright.

**Spec:** prompt pemilik 2026-12-03 (fase 1). Basis kode: `origin/staging` @ 47b686c.

## Global Constraints
- Branch kerja `feat/promo-beranda` dari `origin/staging`, PR ke `staging`; bukan dari `main`; tidak merge, tidak push ke `main`.
- Toggle baru di CMS, **default mati** (`default: false` di `.pages.yml`, `z.boolean().default(false)`).
- `.pages.yml` dan `src/content/schema.ts` selaras (`tests/cms-schema.test.ts`). Jangan memakai `view.sort` string (skema Pages CMS 3.0.1 mensyaratkan array).
- Tes memakai fixture `e2e/fixtures/content.ts`, bukan isi CMS. Jangan ubah `src/content/kabar/*`. Jangan mengarang data.
- Waktu selalu WIB lewat `parseWIB`/fungsi di `kabarSeo.ts`, bukan zona mesin.
- Banner lama (`KabarBanner`, `showKabarBanner`) tidak diubah.
- Tanpa JSON-LD baru di beranda.

## Review Focus
1. Pengunjung belum memilih cabang: panel tetap benar (bukan kosong, bukan salah cabang) dan tombol WA membuka pemilih cabang.
2. Pengunjung mengganti cabang di Navbar/Hero: panel berganti tanpa reload.
3. Promo berakhir antara build dan kunjungan (jam 2100 di e2e): tidak pernah terlihat (pra-paint + React), panel ikut hilang bila kosong, tanpa CLS.
4. Poster tegak 4:5 dan mendatar 16:9: utuh (contain), tanpa CLS, tinggi terbatas di 360 px.
5. Cabang dipilih tidak punya promo tetapi promo cabang lain ada: panel tersembunyi total.
6. Toggle mati atau `showKabar` mati: tidak ada di HTML statis maupun DOM.

## File Structure
| File | Perubahan |
|---|---|
| `src/content/schema.ts` | `showKabarPromoPanel: z.boolean().default(false)` di skema settings (dekat baris 342); `waLabel` ikut di tipe ringkasan (lihat Task 1) |
| `.pages.yml` | field boolean `showKabarPromoPanel`, `default: false`, di Pengaturan Situs setelah `showKabarBanner` |
| `src/content/settings.json` | `"showKabarPromoPanel": false` (tanpa mengubah nilai lain) |
| `src/content/kabarSeo.ts` | `kabarPromoPanelVisible`, `promoPanelItems`; `waLabel?` di `KabarSummary` |
| `scripts/kabar.ts` | `kabarSummaryOf` menyertakan `waLabel`; `promoPanelBody` (HTML statis) |
| `scripts/vite-content-plugin.ts` | `homeBody` menyisipkan `promoPanelBody` tepat setelah subtitle hero, sebelum banner; prepaint aktif bila `kabarVisible` (sudah) |
| `src/lib/contentTransforms.ts`, `src/lib/content.ts`, `src/types/site.ts` | `features.kabarPromoPanel` |
| `src/components/sections/KabarPromoPanel.tsx` + `.module.css` | komponen baru |
| `src/App.tsx` | `<KabarPromoPanel />` di dalam `Deferred`, sebelum `<KabarBanner />` (atau di luar `Deferred`, lihat Risiko 2) |
| `src/content/kabarCopy.ts` | teks panel (judul, "Berlaku …" memakai `kabarPeriodLabel`) |
| `tests/stubs/kabar.ts`, `tests/*` | tes unit |
| `e2e/fixtures/content.ts`, `e2e/kabar.spec.ts` | varian `uniform` menyalakan toggle; tes e2e |
| `docs/panduan-admin.md`, `CHANGELOG.md` (`[Belum dirilis]`), `docs/build-harian-kabar.md` | dokumentasi |

## Task 1: Data & toggle (TDD)
**Files:** `src/content/schema.ts`, `src/content/settings.json`, `.pages.yml`, `src/content/kabarSeo.ts`, `scripts/kabar.ts`, `src/lib/contentTransforms.ts`, `src/lib/content.ts`, `src/types/site.ts`; Test: `tests/kabar-schema.test.ts`, `tests/cms-schema.test.ts`, `tests/kabar.test.ts`
**Interfaces:**
- Produces: `kabarPromoPanelVisible(s: { showKabar?: boolean|null; showKabarPromoPanel?: boolean|null }): boolean`; `promoPanelItems(list: KabarSummary[], branchSlug: string | undefined, now: number): KabarSummary[]`; `KabarSummary.waLabel?: string`; `site.features.kabarPromoPanel: boolean`.
- [ ] Tes gagal: `showKabarPromoPanel` default `false` bila kunci tidak ada (pola `kabar-schema.test.ts:269`); field CMS bertipe boolean `default: false` (pola `cms-schema.test.ts:217`); `kabarPromoPanelVisible({showKabar:false,showKabarPromoPanel:true})===false`.
- [ ] Tes gagal untuk `promoPanelItems`: hanya `kind==='Promo'`; berstatus `berlangsung` (keputusan C1: akan-datang dikecualikan); cabang `undefined` → semua promo aktif; cabang X → promo berisi X atau `semua`; urutan memakai `groupKabar().active` (validUntil terdekat dulu); promo berakhir 00:00 WIB hari sesudah `validUntil` tidak ikut (uji batas 23:59:59 vs 00:00 WIB, bukan zona mesin).
- [ ] Implementasi sesuai signature; `kabarSummaryOf` menyalin `waLabel`; field CMS + schema + settings.json `false`.
- [ ] `node node_modules/vitest/vitest.mjs run tests/kabar-schema.test.ts tests/cms-schema.test.ts tests/kabar.test.ts` hijau.
- [ ] Commit `feat(promo-beranda): toggle, data, dan pemilihan promo`.

## Task 2: HTML statis + pra-paint (TDD)
**Files:** `scripts/kabar.ts`, `scripts/vite-content-plugin.ts`; Test: `tests/kabar-build.test.ts`
**Interfaces:** Produces `promoPanelBody(items: KabarSummary[], now: number): string` ('' bila kosong).
- [ ] Tes gagal: output memuat `<section data-kabar-box data-kabar-promo-panel>`, satu `<li data-kabar-end=…>` per promo (judul, ringkasan, periode, tautan `/kabar/<slug>/`), tanpa atribut cabang yang tidak ada di statis; '' bila kosong; `homeBody` memuatnya hanya bila `kabarPromoPanelVisible`, posisinya sebelum `data-kabar-banner`.
- [ ] Statis memuat **semua** promo aktif semua cabang (server tidak tahu cabang pilihan); saringan per cabang oleh React (Risiko 1). Pakai atribut `data-kabar-end` dan `data-kabar-box` yang sudah dipahami `kabarPrepaintScript` (tidak ada perubahan skrip).
- [ ] Tes parity: teks `promoPanelBody` = teks komponen (pola `tests/kabar-ui.test.ts`).
- [ ] Commit.

## Task 3: Komponen `KabarPromoPanel`
**Files:** create `src/components/sections/KabarPromoPanel.tsx`, `.module.css`; modify `src/App.tsx`, `src/content/kabarCopy.ts`; Test: `tests/kabar-ui.test.ts`, `tests/kabar-toggle.test.ts`
**Interfaces:** Consumes `promoPanelItems`, `useBranch().effective`, `useBooking`, `kabarImage`, `kabarPeriodLabel`, `kabarCtaMessage`.
- [ ] Tes gagal (render): toggle mati → null; 0 promo → null; 1 promo → satu kartu; >1 → semua kartu untuk cabang itu (layout: keputusan C3); cabang terpilih tanpa promo → null; tanpa cabang terpilih → semua promo aktif.
- [ ] Implementasi: `useNow()` + `site.features.kabar && site.features.kabarPromoPanel`; kartu = poster `contain` (`ResponsiveImage`, rasio dari image-meta, `aspect-ratio` dipesan agar tanpa CLS), judul `h2`/`h3`, ringkasan, periode, tombol utama → `pageUrl(kabarPath(slug))`, tombol WA (label `waLabel` atau `kabarCopy.cta.button`) lewat `useBooking()({ message: kabarCtaMessage(title), branchSlug: <cabang terpilih bila ada di item.branches, jika tidak biarkan effective>, allowedSlugs: item.branches tanpa 'semua', source: 'promo' })`.
- [ ] Desain: desktop ≥768 px poster di kiri (maks. ±40%) + teks di kanan; 360 px poster penuh lebar di atas teks, `max-height: 70vh`, tombol penuh lebar, target sentuh ≥44 px; kontras sesuai tema gelap Promo/KabarBranchBox; `prefers-reduced-motion` tanpa animasi.
- [ ] Hijau; commit.

## Task 4: e2e (fixture)
**Files:** `e2e/fixtures/content.ts` (varian `uniform` menyalakan `showKabarPromoPanel`; build bawaan mati), `e2e/kabar.spec.ts`
- [ ] Tes: toggle mati → tidak ada di HTML statis & DOM (build bawaan); varian uniform: panel tepat di bawah Hero (urutan DOM Hero → panel → banner); tanpa cabang terpilih → semua promo uji; pilih Cibubur (`promoCibubur`, poster tegak 4:5) → hanya promo Cibubur/`semua`, poster utuh (gambar `object-fit: contain`, tinggi ≤ 70vh di 360 px); ganti cabang → panel berubah tanpa reload; tombol WA ke cabang terpilih, label `waLabel`; jam 2100 → panel hilang walau statis memuatnya, `seen` kosong (pola tes CLS `kabar.spec.ts:327`), CLS < 0,005; 360 px tanpa scroll horizontal.
- [ ] Jalankan `npm run e2e` (atau spec kabar) lewat node nvm; commit.

## Task 5: Dokumentasi
- [ ] `docs/panduan-admin.md` (§Kabar, ±baris 536-620): bagian "Panel promo di beranda": nyalakan **Tampilkan Kabar** + **Tampilkan panel promo di beranda**; hanya Promo Terbit berlangsung; per cabang; tanpa isian baru; hilang bila tidak ada.
- [ ] `CHANGELOG.md` `## [Belum dirilis]` → `### Ditambahkan`. `docs/build-harian-kabar.md`: sebut panel disaring sama dengan banner.
- [ ] Jalankan checklist CONTRIBUTING (typecheck, lint, `npm test`, `check:content`, build staging); push `feat/promo-beranda`; beri link compare ke `staging`. Versi tidak dinaikkan di PR fitur.

## Self-review
- Spec: posisi (Task 2/3), sumber isi (Task 1), per cabang (Task 1/3), toggle (Task 1), tersembunyi bila kosong (Task 3/4), statis SEO + berakhir (Task 2/4), tanpa JSON-LD (tidak ada task), poster contain (Task 3/4), tombol (Task 3). Dokumentasi (Task 5).
- Tipe: `promoPanelItems`, `kabarPromoPanelVisible`, `features.kabarPromoPanel` konsisten di Task 1-4.
