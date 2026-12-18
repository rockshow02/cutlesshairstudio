# Daftar terjemahan Inggris (tahap 1)

> Dibuat otomatis dari kode dengan `npm run terjemahan-en`; jangan diedit manual. Kolom **Inggris** sengaja kosong: teks ditulis dan disetujui pemilik bersama klien, tidak dibuat otomatis.

**Total 247 teks**: 148 teks antarmuka (diisi di `src/content/copyEn.json`) + 99 teks konten (diisi di Pages CMS, kolom bertanda **[EN]**).

Tahap 1 hanya beranda (`/` ↔ `/en/`). Tetap Indonesia: Kabar/Promo, Tips & Trik, Galeri, Testimoni, Produk, Video, Cuci Sepatu, Barber, pengumuman, halaman cabang & layanan, Kebijakan Privasi (lihat panduan admin).

## A. Teks antarmuka (`src/content/copyEn.json`)

Berkas `copyEn.json` berisi pasangan `"<kunci>": "<teks Inggris>"` (JSON). Salin kunci dari kolom pertama. Placeholder seperti `{branch}` atau `{count}` harus persis sama dengan teks Indonesia. Kunci yang salah ketik membuat build gagal.

| Kunci | Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|---|
| `site.nav.0.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Layanan |  |  – |
| `site.nav.1.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Harga |  |  – |
| `site.nav.2.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Cuci Sepatu |  |  – |
| `site.nav.3.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Hairstylist |  |  – |
| `site.nav.4.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Galeri |  |  – |
| `site.nav.5.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Produk |  |  – |
| `site.nav.6.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Tips |  |  – |
| `site.nav.7.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Kabar |  |  – |
| `site.nav.8.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Ulasan |  |  – |
| `site.nav.9.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Lokasi |  |  – |
| `site.nav.10.label` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Kontak |  |  – |
| `site.whatsapp.templates.general` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand} cabang {branch}, saya mau booking haircut untuk [hari/jam]. |  |  – |
| `site.whatsapp.templates.service` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand} cabang {branch}, saya mau booking {service} untuk [hari/jam]. |  |  – |
| `site.whatsapp.templates.barber` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo Kak! Untuk reservasi di {brand} cabang {branch}, mohon isi formulir berikut ya:<br>Nama Lengkap:<br>Nomor HP / WA:<br>Hari & Tanggal:<br>Jam Kedatangan:<br>Pilihan Layanan: (mis. Haircut / Treatment / Coloring)<br>Kapster Pilihan: {barber}<br>Kirim kembali format ini jika sudah diisi, kami akan segera mengonfirmasi jadwalnya. 😊<br>Catatan: Toleransi keterlambatan maks. 15 menit. Lewat dari itu, slot dialihkan ke antrean berikutnya. Terima kasih telah memilih {brand}! |  |  – |
| `site.whatsapp.templates.branch` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand} cabang {branch}, saya mau booking haircut untuk [hari/jam]. |  |  – |
| `site.whatsapp.templates.package` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand} cabang {branch}, saya mau ambil paket {package}. Bisa dibantu? |  |  – |
| `site.whatsapp.templates.question` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand}, saya mau tanya-tanya dulu. |  |  – |
| `site.whatsapp.templates.priceQuestion` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand} cabang {branch}, saya mau tanya harga {service}. |  |  – |
| `site.whatsapp.templates.product` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand} cabang {branch}, saya mau pesan {product} untuk diambil di studio. Masih ada stoknya? |  |  – |
| `site.whatsapp.templates.productRestock` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Halo {brand} cabang {branch}, kapan {product} ready lagi? Saya mau pesan. |  |  – |
| `site.seo.title` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | {brand} \| Barbershop & Hair Studio di {cities} |  |  70 (setelah {brand} & {cities} terisi) |
| `site.seo.description` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | {brand}, hair studio di {cities} untuk haircut, fade, pompadour, shaving, hair coloring, perming, dan hair spa. Pilih cabang terdekat & booking via WhatsApp. |  |  160 (setelah {brand} & {cities} terisi) |
| `site.ui.skipToContent` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Langsung ke konten |  |  – |
| `site.ui.mainNavigation` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Menu utama |  |  – |
| `site.ui.openMenu` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Buka menu |  |  – |
| `site.ui.closeMenu` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Tutup menu |  |  – |
| `site.ui.bookNow` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Booking Sekarang |  |  – |
| `site.ui.bookNowShort` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Booking |  |  – |
| `site.ui.book` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Booking |  |  – |
| `site.ui.bookWithBarber` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Booking {name} |  |  – |
| `site.ui.floatingWhatsApp` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Booking via WhatsApp |  |  – |
| `site.ui.floatingWhatsAppLabel` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Booking |  |  – |
| `site.ui.loading` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Memuat… |  |  – |
| `site.ui.empty` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Konten belum tersedia. Hubungi kami via WhatsApp untuk info terbaru. |  |  – |
| `site.ui.error` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Konten gagal dimuat. Coba muat ulang halaman. |  |  – |
| `site.ui.askPrice` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Tanya harga |  |  – |
| `site.ui.viewPrice` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Lihat harga |  |  – |
| `site.ui.priceFrom` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | mulai |  |  – |
| `site.ui.previous` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Sebelumnya |  |  – |
| `site.ui.next` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Berikutnya |  |  – |
| `site.ui.close` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Tutup |  |  – |
| `site.ui.opensInNewTab` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | (membuka tab baru) |  |  – |
| `site.ui.goToSlide` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Ke ulasan {{index}} |  |  – |
| `site.ui.scrollHint` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Geser untuk melihat lainnya |  |  – |
| `site.ui.socialLinks` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Sosial media |  |  – |
| `site.ui.dismissAnnouncement` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Tutup pengumuman |  |  – |
| `site.ui.announcementRegion` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Pengumuman |  |  – |
| `site.ui.languageSwitcher` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Pilih bahasa |  |  – |
| `site.footer.description` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Hair studio di {cities}. Goodstyle, goodmood. |  |  – |
| `site.footer.contactTitle` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Kontak |  |  – |
| `site.footer.exploreTitle` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Jelajahi |  |  – |
| `site.footer.branchesTitle` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | Cabang |  |  – |
| `site.footer.copyright` | Menu, tombol & label umum, footer, SEO (src/content/site.ts) | © {year} {brand}. Semua hak dilindungi. |  |  – |
| `hero.secondaryHref` | Hero: teks bawaan (hero.ts) | #layanan |  |  – |
| `hero.scrollHint` | Hero: teks bawaan (hero.ts) | Scroll |  |  – |
| `about.slideshowLabel` | Tentang Kami: label statistik (about.ts) | Foto studio Cutless |  |  – |
| `about.statLabels.branches` | Tentang Kami: label statistik (about.ts) | Cabang |  |  – |
| `about.statLabels.barbers` | Tentang Kami: label statistik (about.ts) | Hairstylist |  |  – |
| `about.statLabels.customers` | Tentang Kami: label statistik (about.ts) | Pelanggan dilayani |  |  – |
| `about.statLabels.foundedYear` | Tentang Kami: label statistik (about.ts) | Tahun berdiri |  |  – |
| `about.statLabels.rating` | Tentang Kami: label statistik (about.ts) | Rating Google |  |  – |
| `about.statLabels.reviewCount` | Tentang Kami: label statistik (about.ts) | Ulasan Google |  |  – |
| `services.heading.kicker` | Layanan: judul bagian & tautan (services.ts) | Layanan |  |  – |
| `services.heading.title` | Layanan: judul bagian & tautan (services.ts) | Semua yang kepalamu butuhin. |  |  – |
| `services.heading.intro` | Layanan: judul bagian & tautan (services.ts) | Dari haircut harian sampai ganti warna total. Pilih layanannya, sisanya biar kami yang urus. |  |  – |
| `pricing.heading.kicker` | Daftar Harga: judul, kategori, label (pricing.ts) | Daftar Harga |  |  – |
| `pricing.heading.title` | Daftar Harga: judul, kategori, label (pricing.ts) | Harga jelas, tanpa kejutan. |  |  – |
| `pricing.heading.intro` | Daftar Harga: judul, kategori, label (pricing.ts) | Semua harga sudah termasuk konsultasi dan styling. Harga chemical tergantung panjang & ketebalan rambut. |  |  – |
| `pricing.categoryLabels.Haircut` | Daftar Harga: judul, kategori, label (pricing.ts) | Haircut |  |  – |
| `pricing.categoryLabels.Special Treatment` | Daftar Harga: judul, kategori, label (pricing.ts) | Special Treatment |  |  – |
| `pricing.categoryLabels.Woman Haircut & Treatment` | Daftar Harga: judul, kategori, label (pricing.ts) | Woman Haircut & Treatment |  |  – |
| `pricing.categoryLabels.Haircut & Grooming` | Daftar Harga: judul, kategori, label (pricing.ts) | Haircut & Grooming |  |  – |
| `pricing.categoryLabels.Wanita` | Daftar Harga: judul, kategori, label (pricing.ts) | Wanita |  |  – |
| `pricing.categoryLabels.Treatment` | Daftar Harga: judul, kategori, label (pricing.ts) | Treatment |  |  – |
| `pricing.categoryLabels.Coloring` | Daftar Harga: judul, kategori, label (pricing.ts) | Coloring |  |  – |
| `pricing.categoryLabels.Perming` | Daftar Harga: judul, kategori, label (pricing.ts) | Perming |  |  – |
| `pricing.categoryLabels.Braids & Dreadlock` | Daftar Harga: judul, kategori, label (pricing.ts) | Braids & Dreadlock |  |  – |
| `pricing.categoryLabels.Shaving` | Daftar Harga: judul, kategori, label (pricing.ts) | Shaving & Beard |  |  – |
| `pricing.categoryLabels.Kids` | Daftar Harga: judul, kategori, label (pricing.ts) | Kids |  |  – |
| `pricing.priceFromLabel` | Daftar Harga: judul, kategori, label (pricing.ts) | Start from |  |  – |
| `pricing.packagesTitle` | Daftar Harga: judul, kategori, label (pricing.ts) | Paket & Membership |  |  – |
| `pricing.packageCtaLabel` | Daftar Harga: judul, kategori, label (pricing.ts) | Ambil Paket |  |  – |
| `pricing.packageDefaultTag` | Daftar Harga: judul, kategori, label (pricing.ts) | Paket |  |  – |
| `branches.heading.kicker` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Lokasi & Jam Buka |  |  – |
| `branches.heading.title` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Mampir ke cabang terdekat. |  |  – |
| `branches.indexHeading.kicker` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Cabang |  |  – |
| `branches.indexHeading.title` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Semua cabang Cutless. |  |  – |
| `branches.indexHeading.intro` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Pilih cabang terdekat untuk lihat jam buka, harga, hairstylist, dan booking langsung via WhatsApp. |  |  – |
| `branches.labels.hoursCaption` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Jam operasional |  |  – |
| `branches.labels.today` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Hari ini |  |  – |
| `branches.labels.closed` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Tutup |  |  – |
| `branches.labels.directions` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Petunjuk Arah |  |  – |
| `branches.labels.book` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Booking cabang ini |  |  – |
| `branches.labels.branchTabs` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Pilih cabang |  |  – |
| `branches.labels.selectThis` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Jadikan cabang saya |  |  – |
| `branches.labels.selected` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Cabang pilihanmu |  |  – |
| `branches.labels.viewPage` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Lihat halaman cabang |  |  – |
| `branches.labels.allBranches` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Semua cabang |  |  – |
| `branches.labels.dayNames.0` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Minggu |  |  – |
| `branches.labels.dayNames.1` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Senin |  |  – |
| `branches.labels.dayNames.2` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Selasa |  |  – |
| `branches.labels.dayNames.3` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Rabu |  |  – |
| `branches.labels.dayNames.4` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Kamis |  |  – |
| `branches.labels.dayNames.5` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Jumat |  |  – |
| `branches.labels.dayNames.6` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Sabtu |  |  – |
| `branches.labels.statusBadge.Aktif` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Buka |  |  – |
| `branches.labels.statusBadge.Segera Dibuka` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Segera dibuka |  |  – |
| `branches.labels.statusBadge.Tutup Sementara` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Tutup sementara |  |  – |
| `branches.labels.openNow` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Buka hari ini {open} – {close} |  |  – |
| `branches.labels.opensLaterToday` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Buka hari ini {open} – {close} |  |  – |
| `branches.labels.closedToday` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Tutup hari ini |  |  – |
| `branches.labels.opensTomorrow` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Buka besok {open} |  |  – |
| `branches.labels.opensOn` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Buka {day} {open} |  |  – |
| `branches.labels.specialHours` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Jam khusus: {message} |  |  – |
| `branches.labels.comingSoonNote` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Segera dibuka. Booking belum tersedia. |  |  – |
| `branches.labels.temporarilyClosedNote` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Sedang tutup sementara. Booking belum tersedia. |  |  – |
| `branches.labels.summary` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | {count} cabang · {cities} |  |  – |
| `branches.labels.pickBranch` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Pilih Cabang |  |  – |
| `branches.labels.changeBranch` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Ganti |  |  – |
| `branches.labels.yourBranch` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Cabang {branch} |  |  – |
| `branches.labels.priceFor` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Harga cabang {branch} |  |  – |
| `branches.labels.priceAllBranches` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Berlaku di semua cabang |  |  – |
| `branches.labels.pricePicker` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Pilih cabang untuk melihat harga |  |  – |
| `branches.labels.barbersFor` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Hairstylist di cabang {branch}. |  |  – |
| `branches.labels.noBarbers` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Belum ada data hairstylist untuk cabang ini. |  |  – |
| `branches.labels.servicesTitle` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Layanan |  |  – |
| `branches.labels.galleryMarquee` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Foto hasil karya Cutless |  |  – |
| `branches.labels.pauseMotion` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Jeda animasi foto |  |  – |
| `branches.labels.playMotion` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Putar animasi foto |  |  – |
| `branches.labels.promoFor` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Berlaku di cabang {branches} |  |  – |
| `branches.labels.notFoundTitle` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Cabang tidak ditemukan |  |  – |
| `branches.labels.notFoundText` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Halaman cabang ini tidak ada atau sudah dipindah. |  |  – |
| `branches.labels.backToBranches` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Lihat semua cabang |  |  – |
| `branches.picker.title` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Pilih cabang |  |  – |
| `branches.picker.subtitle` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Booking & harga akan menyesuaikan cabang yang kamu pilih. |  |  – |
| `branches.picker.chooseCity` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Pilih kota |  |  – |
| `branches.picker.chooseBranch` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Pilih cabang |  |  – |
| `branches.picker.nearest` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Cabang terdekat |  |  – |
| `branches.picker.nearestLoading` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Mencari lokasimu… |  |  – |
| `branches.picker.nearestDenied` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Izin lokasi tidak diberikan. Pilih cabang secara manual. |  |  – |
| `branches.picker.nearestUnavailable` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Lokasi tidak bisa dideteksi. Pilih cabang secara manual. |  |  – |
| `branches.picker.nearestFound` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Terdekat: {branch} (±{distance} km) |  |  – |
| `branches.picker.back` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Kembali |  |  – |
| `branches.picker.close` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Tutup |  |  – |
| `branches.picker.unavailableBadge` | Lokasi & cabang: judul, label jam buka, pemilih cabang (branches.ts) | Belum bisa booking |  |  – |
| `cta.fallbackImage.alt` | CTA Penutup: teks bawaan (cta.ts) | Suasana studio Cutless Hair Studio saat hairstylist melayani pelanggan |  |  – |
| `showcase.heading` | Kartu Studio: teks bawaan (showcase.ts) | Suasana studio Cutless |  |  – |
| `showcase.fallbackImage.alt` | Kartu Studio: teks bawaan (showcase.ts) | Suasana studio Cutless Hair Studio saat hairstylist melayani pelanggan |  |  – |

## B. Teks konten (Pages CMS, kolom [EN])

Isi lewat Pages CMS pada kolom bertanda **[EN]** di sebelah kolom Indonesianya. Hanya item aktif yang dihitung. Daftar (judul per baris, teks berjalan, paragraf) diisi satu isian per baris dengan urutan yang sama.

### Hero (`hero.json`): 14 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| kicker (kolom `kickerEn`) | Hair Studio · {cities} |  | 80 |
| titleLines[1] (kolom `titleLinesEn`) | Good Style, |  | 40 |
| titleLines[2] (kolom `titleLinesEn`) | Good Mood |  | 40 |
| subtitle (kolom `subtitleEn`) | Dari skin fade, two block, sampai cornrow dan dreadlock. Hairstylist kami ngobrol dulu soal bentuk wajah dan gaya hidupmu, baru eksekusi. Hasilnya rapi hari ini, tetap enak di-styling minggu depan. |  | 240 |
| primaryCtaLabel (kolom `primaryCtaLabelEn`) | Booking via WhatsApp |  | 30 |
| secondaryCtaLabel (kolom `secondaryCtaLabelEn`) | Lihat Layanan |  | 30 |
| imageAlt (kolom `imageAltEn`) | Hairstylist merapikan pompadour pelanggan di kursi barber |  | 150 |
| marquee[1] (kolom `marqueeEn`) | Good Style, Good Mood |  | 40 |
| marquee[2] (kolom `marqueeEn`) | On Point, Always |  | 40 |
| marquee[3] (kolom `marqueeEn`) | Fade · Crop · Perming |  | 40 |
| marquee[4] (kolom `marqueeEn`) | Cornrow · Braids · Dreadlock |  | 40 |
| marquee[5] (kolom `marqueeEn`) | Pria & Wanita Welcome |  | 40 |
| marquee[6] (kolom `marqueeEn`) | Konsultasi Dulu, Baru Eksekusi |  | 40 |
| marquee[7] (kolom `marqueeEn`) | We Got You |  | 40 |

### Tentang Kami (`about.json`): 15 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| kicker (kolom `kickerEn`) | About Us |  | 40 |
| title (kolom `titleEn`) | Bukan sekadar potong rambut. |  | 80 |
| paragraphs[1] (kolom `paragraphsEn`) | Cutless lahir dari satu ide sederhana: potong rambut seharusnya bikin kamu lebih percaya diri, bukan bikin deg-degan. Makanya di sini kami ngobrol dulu, baca bentuk wajah, tekstur rambut, dan keseharianmu, baru mulai eksekusi. |  | 600 |
| paragraphs[2] (kolom `paragraphsEn`) | Namanya juga Cutless: cut less, style more. Kami nggak sekadar memangkas, tapi membentuk gaya yang gampang kamu rawat sendiri, rapi hari ini dan tetap enak di-styling minggu depan. |  | 600 |
| paragraphs[3] (kolom `paragraphsEn`) | Dari skin fade dan two block, coloring, perming, sampai cornrow, braids, dan dreadlock, semua dikerjakan hairstylist yang paham tren. Pria dan wanita, semua welcome di studio kami. |  | 600 |
| caption (kolom `captionEn`) | Cutless Hair Studio · Bogor & Cibubur |  | 80 |
| values[1].title (kolom `titleEn`) | Konsultasi dulu |  | 40 |
| values[1].description (kolom `descriptionEn`) | Gaya ditentukan bareng, bukan ditebak. |  | 120 |
| values[2].title (kolom `titleEn`) | Detail sampai rapi |  | 40 |
| values[2].description (kolom `descriptionEn`) | Fade halus, garis tegas, finishing bersih. |  | 120 |
| values[3].title (kolom `titleEn`) | Nyaman & on time |  | 40 |
| values[3].description (kolom `descriptionEn`) | Booking jelas, nggak pakai antre lama. |  | 120 |
| images[1].alt (kolom `altEn`) | Hairstylist Cutless merapikan skin fade pelanggan di cabang Bogor Bantarjati |  | 150 |
| images[2].alt (kolom `altEn`) | Suasana studio Cutless Hair Studio dengan kursi barber dan cermin besar |  | 150 |
| images[3].alt (kolom `altEn`) | Detail proses cornrow oleh hairstylist Cutless Hair Studio |  | 150 |

### Kartu Studio (`studio.json`): 5 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| imageAlt (kolom `imageAltEn`) | Suasana studio Cutless Hair Studio Bogor Bantarjati dengan barber yang sedang melayani pelanggan |  | 150 |
| taglines[1] (kolom `taglinesEn`) | On point, always. |  | 60 |
| taglines[2] (kolom `taglinesEn`) | Duduk santai, keluar percaya diri. |  | 60 |
| taglines[3] (kolom `taglinesEn`) | Ngobrol dulu, baru eksekusi. |  | 60 |
| taglines[4] (kolom `taglinesEn`) | Detail yang bikin balik lagi. |  | 60 |

### CTA Penutup (`cta.json`): 5 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| kicker (kolom `kickerEn`) | On Point Always. We Got You. |  | 60 |
| title (kolom `titleEn`) | Kursimu sudah siap. |  | 60 |
| description (kolom `descriptionEn`) | Chat sekarang, pilih jam yang pas, datang tinggal duduk. Slot weekend cepat penuh, amankan dari sekarang. |  | 240 |
| ctaLabel (kolom `ctaLabelEn`) | Booking via WhatsApp |  | 40 |
| imageAlt (kolom `imageAltEn`) | Hairstylist merapikan pompadour pelanggan di kursi barber |  | 150 |

### Kartu Layanan (`services.json`): 12 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| #1 (Haircut & Grooming) name (kolom `nameEn`) | Haircut & Grooming |  | 40 |
| #1 (Haircut & Grooming) description (kolom `descriptionEn`) | Pilihan White Grooming dan Black Grooming. |  | 160 |
| #2 (Wanita) name (kolom `nameEn`) | Wanita |  | 40 |
| #2 (Wanita) description (kolom `descriptionEn`) | Haircut, haircut & blow, catok/blow, creambath, dry wash, serta wash & styling. |  | 160 |
| #3 (Treatment) name (kolom `nameEn`) | Treatment |  | 40 |
| #3 (Treatment) description (kolom `descriptionEn`) | Hair wash, creambath, dan hair keratin. |  | 160 |
| #4 (Coloring) name (kolom `nameEn`) | Coloring |  | 40 |
| #4 (Coloring) description (kolom `descriptionEn`) | Coloring natural, coloring fashion, dan bleaching. |  | 160 |
| #5 (Perming) name (kolom `nameEn`) | Perming |  | 40 |
| #5 (Perming) description (kolom `descriptionEn`) | Hair perm dan down perming. |  | 160 |
| #6 (Braids & Dreadlock) name (kolom `nameEn`) | Braids & Dreadlock |  | 40 |
| #6 (Braids & Dreadlock) description (kolom `descriptionEn`) | Cornrow, braids box (non-extension), dan dreadlock. |  | 160 |

### Daftar Harga (`pricing.json`): 28 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| #1 (White Grooming) name (kolom `nameEn`) | White Grooming |  | 80 |
| #1 (White Grooming) description (kolom `descriptionEn`) | Haircut + Hair Wash |  | 300 |
| #2 (Black Grooming) name (kolom `nameEn`) | Black Grooming |  | 80 |
| #2 (Black Grooming) description (kolom `descriptionEn`) | Haircut + Hair Wash + Hair Tonic + Hot Towel + Black Mask |  | 300 |
| #3 (Creambath) name (kolom `nameEn`) | Creambath |  | 80 |
| #3 (Creambath) description (kolom `descriptionEn`) | Scalp & Hair Treatment + Hot Towel |  | 300 |
| #4 (Hair Wash) name (kolom `nameEn`) | Hair Wash |  | 80 |
| #5 (Coloring Natural) name (kolom `nameEn`) | Coloring Natural |  | 80 |
| #5 (Coloring Natural) description (kolom `descriptionEn`) | Natural shade hair coloring (Black & Brown) |  | 300 |
| #6 (Coloring Fashion) name (kolom `nameEn`) | Coloring Fashion |  | 80 |
| #6 (Coloring Fashion) description (kolom `descriptionEn`) | Fashion / trend hair coloring |  | 300 |
| #7 (Bleaching) name (kolom `nameEn`) | Bleaching |  | 80 |
| #7 (Bleaching) description (kolom `descriptionEn`) | Bleaching process prior to coloring / fashion color |  | 300 |
| #8 (Hair Perm) name (kolom `nameEn`) | Hair Perm |  | 80 |
| #9 (Down Perming) name (kolom `nameEn`) | Down Perming |  | 80 |
| #9 (Down Perming) description (kolom `descriptionEn`) | Hair straightening & smoothing |  | 300 |
| #10 (Cornrow) name (kolom `nameEn`) | Cornrow |  | 80 |
| #11 (Dreadlock) name (kolom `nameEn`) | Dreadlock |  | 80 |
| #12 (Braids Box) name (kolom `nameEn`) | Braids Box |  | 80 |
| #12 (Braids Box) description (kolom `descriptionEn`) | Non-Extension |  | 300 |
| #13 (Hair Keratin) name (kolom `nameEn`) | Hair Keratin |  | 80 |
| #14 (Woman Haircut) name (kolom `nameEn`) | Woman Haircut |  | 80 |
| #14 (Woman Haircut) description (kolom `descriptionEn`) | Haircut + Hair Wash |  | 300 |
| #15 (Woman Catok / Blow) name (kolom `nameEn`) | Woman Catok / Blow |  | 80 |
| #16 (Woman Creambath) name (kolom `nameEn`) | Woman Creambath |  | 80 |
| #17 (Woman Dry Wash) name (kolom `nameEn`) | Woman Dry Wash |  | 80 |
| #18 (Woman Haircut & Blow) name (kolom `nameEn`) | Woman Haircut & Blow |  | 80 |
| #19 (Woman Wash & Styling) name (kolom `nameEn`) | Woman Wash & Styling |  | 80 |

### FAQ (`faq.json`): 18 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| kicker (kolom `kickerEn`) | FAQ |  | 40 |
| title (kolom `titleEn`) | Pertanyaan yang sering ditanyakan |  | 80 |
| items[1].question (kolom `questionEn`) | Di mana lokasi Cutless Hair Studio? |  | 120 |
| items[1].answer (kolom `answerEn`) | Cutless Hair Studio punya dua cabang: Bogor Bantarjati di Jl Pandawa Raya No.4 Blk B1, RT.07/RW.15, Bantarjati, Kec. Bogor Utara, Kota Bogor, Jawa Barat 16152, dan Cibubur di Jl. Alternatif Cibubur No.87, Harjamukti, Kec. Cimanggis, Kota Depok, Jawa Barat 16454. Petunjuk arah ada di halaman masing-masing cabang. |  | 500 |
| items[2].question (kolom `questionEn`) | Jam berapa Cutless Hair Studio buka? |  | 120 |
| items[2].answer (kolom `answerEn`) | Kedua cabang, Bogor Bantarjati dan Cibubur, buka setiap hari (Senin sampai Minggu) pukul 09.00–21.00. |  | 500 |
| items[3].question (kolom `questionEn`) | Bagaimana cara booking di Cutless Hair Studio? |  | 120 |
| items[3].answer (kolom `answerEn`) | Booking lewat WhatsApp: tekan tombol Booking di website, pilih cabang, lalu kirim pesan yang sudah terisi otomatis ke WhatsApp cabang itu. Untuk hairstylist tertentu, tekan tombol booking di kartu hairstylist. |  | 500 |
| items[4].question (kolom `questionEn`) | Berapa harga potong rambut di Cutless Hair Studio? |  | 120 |
| items[4].answer (kolom `answerEn`) | Haircut mulai 100K (White Grooming: Haircut + Hair Wash). Daftar lengkap Haircut, Special Treatment, dan Woman Haircut & Treatment ada di Daftar Harga di website. |  | 500 |
| items[5].question (kolom `questionEn`) | Apakah Cutless Hair Studio melayani potong rambut wanita? |  | 120 |
| items[5].answer (kolom `answerEn`) | Ya. Woman Haircut 150K (haircut + hair wash). Layanan wanita lainnya antara lain Woman Catok / Blow 50K, Woman Dry Wash 80K, Woman Creambath 120K, Woman Wash & Styling 150K, dan Woman Haircut & Blow 200K. |  | 500 |
| items[6].question (kolom `questionEn`) | Apakah ada layanan cuci sepatu? |  | 120 |
| items[6].answer (kolom `answerEn`) | Ada, di Cutless Bogor Bantarjati oleh partner Fotless: Deep Cleaning, Unyellowing, Suede Renew, Kids Shoes, dan Sepatu Gunung. Titip dan pesan lewat WhatsApp; detailnya di halaman Cuci Sepatu. |  | 500 |
| items[7].question (kolom `questionEn`) | Bagaimana cara menghubungi Cutless Hair Studio? |  | 120 |
| items[7].answer (kolom `answerEn`) | Lewat WhatsApp +628132220932, email cutlesshairstudio@gmail.com, atau Instagram dan TikTok @cutlesshairstudio. |  | 500 |
| items[8].question (kolom `questionEn`) | Apakah bisa datang langsung tanpa booking (walk-in)? |  | 120 |
| items[8].answer (kolom `answerEn`) | Bisa. Cutless Hair Studio menerima pelanggan walk-in di kedua cabang. Agar tidak perlu menunggu, terutama di akhir pekan, kamu bisa booking lebih dulu lewat WhatsApp. |  | 500 |

### Pengaturan Situs (`settings.json`): 2 teks

| Lokasi | Indonesia | Inggris | Batas karakter |
|---|---|---|---|
| footerTagline (kolom `footerTaglineEn`) | Hair studio di {cities}. Goodstyle, goodmood. |  | 160 |
| defaultWaMessage (kolom `defaultWaMessageEn`) | Halo Kak! Untuk reservasi di {brand} cabang {branch}, mohon isi formulir berikut ya:<br>Nama Lengkap:<br>Nomor HP / WA:<br>Hari & Tanggal:<br>Jam Kedatangan:<br>Pilihan Layanan: (mis. Haircut Classic / Hair Treatment / Hair Color)<br>Kapster Pilihan: (Opsional)<br>Kirim kembali format ini jika sudah diisi. Kami akan segera mengecek dan mengonfirmasi ketersediaan jadwal. 💈<br>📌 Catatan: Toleransi keterlambatan maks. 15 menit. Jika melebihi batas waktu, slot akan dialihkan ke antrean berikutnya demi kenyamanan bersama. |  | 500 |
