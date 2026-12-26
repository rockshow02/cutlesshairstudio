# Bot booking WhatsApp, tahap 1 (Owner)

Bot menu di **nomor WhatsApp khusus bot**: pelanggan memilih cabang, layanan, hari, dan jam lewat tombol dan daftar. Nama diambil dari profil WhatsApp pelanggan dan kapster default "Siapa saja"; keduanya hanya ditanya bila pelanggan menekan **Ubah** di ringkasan. Hasilnya **permintaan** yang muncul di halaman admin `/booking/`; staf yang memutuskan Konfirmasi atau Tolak.

- **Tanpa AI** dan tanpa layanan berbayar selain tier gratis Cloudflare (Worker + D1). Lihat bagian **Biaya Meta** di bawah.
- Bot **tidak mengecek ketersediaan slot dan tidak menjanjikan slot**. Setiap ringkasan menyebut bahwa ini baru permintaan.
- Nama layanan, harga, jam buka, cabang, dan kapster diambil dari konten situs (Pages CMS) saat build (`dist/booking-bot.json`). Tidak ada yang ditulis ulang di kode.
- **Default MATI**: Pages CMS → Pengaturan Situs → **Bot booking WhatsApp** → *Aktifkan bot booking* (`bookingBot.enabled`).
  - Mati: webhook membalas `200` dan tidak melakukan apa pun; `/booking/` tidak ada (URL dialihkan 301 ke beranda); tidak ada di menu, sitemap, atau `llms.txt`.
  - Aktif: webhook memproses pesan, `/booking/` tersedia (terkunci Cloudflare Access).
  - Halaman `/booking/` **tidak pernah** masuk menu, sitemap, atau `llms.txt` (halaman admin, `noindex`).

## Yang dilakukan pemilik sendiri

Kode sudah siap di branch `feat/bot-booking-wa`. Langkah di bawah memakai akun Meta dan Cloudflare milik pemilik; agen coding tidak membuat atau memakai kredensial apa pun. Urutan: 1 → 6, lalu nyalakan toggle (langkah 7). Untuk uji di staging dulu, ikuti bagian **Uji coba di staging** di bawah.

> Langkah di dashboard Meta dan Cloudflare dapat berubah. Bila tampilan berbeda, ikuti dokumentasi resmi Meta *WhatsApp Cloud API → Get started* dan *Webhooks*.

### 1. Migrasi database D1

Data bot ada di **database D1 terpisah** (binding `BOOKING_DB`), tidak bercampur dengan statistik klik (`DB`) maupun ulasan (`REVIEWS_DB`). Tabel (`bot_sessions`, `booking_requests`, `bot_messages`) ada di [`migrations-booking/0001_bot_booking.sql`](../migrations-booking/0001_bot_booking.sql).

1. Buat dua database di Cloudflare (Workers & Pages → D1, atau `npx wrangler d1 create cutless-booking` dan `npx wrangler d1 create cutless-booking-staging`).
2. **database_id** kedua database sudah diisi di [`wrangler.jsonc`](../wrangler.jsonc) (binding `BOOKING_DB`, produksi `cutless-booking`, staging `cutless-booking-staging`). ID bukan rahasia. Bila database dibuat ulang, ganti ID-nya di sana.
3. Pasang migrasi:

```
npx wrangler d1 migrations apply BOOKING_DB --remote               # produksi (cutless-booking)
npx wrangler d1 migrations apply BOOKING_DB --env staging --remote  # staging (cutless-booking-staging)
```

(Atau tempel isi file SQL di D1 → Console database yang sesuai.) Aman diulang: semua `CREATE ... IF NOT EXISTS`. Tabel bot **tidak** dipasang di `cutless-analytics`.

### 2. App dan nomor di Meta

1. Buka **developers.facebook.com** → *My Apps* → buat app (tipe *Business*) → tambahkan produk **WhatsApp**.
2. Siapkan **nomor khusus bot**. Nomor yang didaftarkan ke Cloud API tidak bisa dipakai bersamaan di aplikasi WhatsApp/WhatsApp Business biasa, jadi **jangan** memakai nomor booking cabang yang sekarang. Untuk uji, pakai **nomor uji** yang disediakan Meta (gratis, hanya bisa mengirim ke nomor penerima yang didaftarkan di dashboard).
3. Catat dari dashboard: **Phone number ID** (bukan nomor teleponnya) dan **App Secret** (App settings → Basic).
4. Buat **access token permanen**: Business settings → Users → *System users* → buat system user → *Add assets* (app) → *Generate token* dengan izin `whatsapp_business_messaging` (dan `whatsapp_business_management`). Token sementara 24 jam di halaman *API Setup* hanya untuk uji singkat.
5. Tentukan sendiri **verify token**: kalimat acak panjang, hanya Anda dan Worker yang tahu.

### 3. Mengisi secret lewat wrangler

Empat nama rahasia (dicatat di [`.dev.vars.example`](../.dev.vars.example), tanpa nilai). Versi Graph API **bukan rahasia**: variabel biasa `WA_GRAPH_VERSION` di `wrangler.jsonc` (saat ini `v26.0`, versi terbaru di tabel versi resmi Meta per penulisan ini; bila kosong, kode memakai `v26.0`). Ganti nilainya di sana bila Meta merilis versi baru atau menghentikan versi ini. **Jangan** menulis nilainya di repo, chat, log, atau berkas uji.

```
npx wrangler secret put WA_ACCESS_TOKEN
npx wrangler secret put WA_APP_SECRET
npx wrangler secret put WA_VERIFY_TOKEN
npx wrangler secret put WA_PHONE_NUMBER_ID
```

Untuk staging tambahkan `--env staging` di setiap perintah. Wrangler menanyakan nilainya di terminal. Pengembangan lokal: salin `.dev.vars.example` ke `.dev.vars` (sudah di-ignore git).

### 4. Mendaftarkan webhook di Meta

1. Aktifkan toggle dulu (langkah 7) dan tunggu build selesai. **Selama toggle mati, Worker membalas 200 tanpa menjawab tantangan verifikasi, sehingga Meta menolak URL ini.**
2. Meta → WhatsApp → *Configuration* → Webhook: **Callback URL** `https://cutlesshairstudio.com/api/wa-bot`, **Verify token** = nilai `WA_VERIFY_TOKEN` → *Verify and save*.
3. *Webhook fields*: **Subscribe** ke `messages`.
4. Setiap kiriman Meta diperiksa tanda tangan `X-Hub-Signature-256` dengan `WA_APP_SECRET`. Tanda tangan salah = `401`, tanpa efek apa pun.

### 5. Cloudflare Access untuk /booking/

Worker melayani halaman dan API admin bot hanya di path berikut (semua di bawah `/booking`):

| Path | Metode | Fungsi |
| --- | --- | --- |
| `/booking/` | `GET`, `HEAD` | daftar permintaan (filter `?cabang=`, `?status=`) |
| `/booking/aksi` | `POST` | tombol Konfirmasi / Tolak (formulir halaman) |
| `/booking` | semua → `301` ke `/booking/` | pengalihan, setelah cek Access |

Metode lain mendapat `405`; path lain di bawah `/booking/…` tidak dilayani Worker bot (`/booking/saya` dst. tetap `301` ke beranda). Worker membaca token Access **hanya dari header `Cf-Access-Jwt-Assertion`**, yang disisipkan Cloudflare Access setelah login; cookie `CF_Authorization` tidak dibaca. Endpoint `/booking/aksi` berada di bawah `/booking`, jadi satu path Access `booking` sudah menutup halaman dan API-nya. Tidak ada API admin lain. Di luar itu, Worker bot hanya melayani webhook publik `/api/wa-bot` (`GET` verifikasi Meta, `POST` pesan; diamankan tanda tangan, bukan Access).

Di Zero Trust → Access → Applications, **tambahkan path `booking`** (mencakup `/booking/` dan `/booking/aksi`) pada aplikasi yang sama dengan `/statistik/` dan `/ulasan/` (atau buat aplikasi baru, kebijakan sama): hostname `cutlesshairstudio.com`, path `booking`. Worker memverifikasi JWT Access sendiri, jadi tanpa langkah ini `/booking/` tetap 403 untuk semua orang (aman, tetapi staf tidak bisa masuk). Agen **tidak** mengubah pengaturan Access.

> **Jangan** menaruh `/api/wa-bot` di belakang Access: Meta tidak bisa login. Webhook diamankan oleh tanda tangan.

Staging kini memakai `ACCESS_TEAM_DOMAIN` (sama dengan produksi) dan `ACCESS_AUD` **terisi** (aplikasi Access staging) di `wrangler.jsonc`, jadi `/booking/` di staging bisa dibuka setelah hostname staging dan path `booking` ditambahkan ke aplikasi Access staging itu. Selama belum ditambahkan, atau JWT tidak cocok, hasilnya tetap `403`.

### 6. Menguji dengan nomor uji Meta

1. Di *API Setup*, daftarkan nomor HP Anda sebagai penerima uji, lalu kirim pesan *Hi* ke nomor uji Meta.
2. Bot membalas sapaan + menu. Jalankan satu booking sampai **Kirim**.
3. Buka `/booking/` (login Access): permintaan berstatus **Menunggu**. Tekan **Konfirmasi**: pelanggan menerima balasan (selama pesan terakhirnya < 24 jam).
4. Coba **Tolak**, "staf" / "admin", dan teks bebas. Biarkan sesi diam > 30 menit: pesan berikutnya memulai dari menu.

### 7. Menyalakan di produksi

Isi dulu teks di Pages CMS (Pesan sapaan, konfirmasi, penolakan: lihat *Pertanyaan untuk klien*), centang **Aktifkan bot booking**, Save. Tunggu build selesai (±3–5 menit), lalu lakukan langkah 4 dan 6.

## Rilis staging → main

Nilai `bookingBot.enabled` ada di `src/content/settings.json` (diubah lewat Pages CMS), bukan di kode. Saat staging dirilis ke main, **nilainya ikut seperti di staging**: bila toggle dinyalakan di staging untuk uji coba, produksi ikut menyala begitu rilis masuk. Sebelum merilis, cek `bookingBot.enabled` di `settings.json` pada branch staging dan pastikan sesuai rencana rilis (matikan lebih dulu bila bot belum boleh aktif di produksi; prasyaratnya: secret, webhook, Access, dan persetujuan teks privasi, lihat langkah 1–7). Tes otomatis tidak memeriksa nilai ini karena memakai fixture.

## Cara kerja ringkas

| Bagian | Berkas |
| --- | --- |
| Webhook `GET/POST /api/wa-bot` | `worker/bot/webhook.ts`, `worker/bot/signature.ts` |
| Mesin percakapan (fungsi murni) | `worker/bot/flow.ts` |
| Pengiriman Cloud API | `worker/bot/whatsapp.ts` |
| Halaman admin | `worker/bot/page.ts` |
| Data situs untuk bot | `dist/booking-bot.json` (`bookingBotConfig` di `scripts/vite-content-plugin.ts`, tipe di `src/content/bookingBot.ts`) |
| Tabel D1 (database `cutless-booking`, binding `BOOKING_DB`) | `migrations-booking/0001_bot_booking.sql` |

- Balas `200` cepat; pemrosesan lewat `ctx.waitUntil`. Id pesan masuk (`wamid`) disimpan, kiriman ulang Meta diabaikan.
- **Alur standar** (satu pesan bot per langkah): sapaan + menu → cabang → (kategori, hanya bila layanan > 10 butir) → layanan → hari → jam → ringkasan → *diterima*. Ringkasan: tombol **Kirim / Ubah / Batal**. **Ubah** membuka daftar *Ganti nama* (isian teks hanya muncul bila ditekan), *Pilih kapster* (hanya bila cabang punya kapster; bawaan "Siapa saja"), *Ulangi dari awal*, *Kembali*. Bila profil WhatsApp tidak punya nama, bot menanyakan nama sekali setelah jam. Hitungan pesan bot: **6 sampai ringkasan, 7 dengan balasan "diterima"** (8 bila layanan > 10 butir dan perlu langkah kategori).
- **Batas per nomor:** paling banyak **3 permintaan berstatus Menunggu** per nomor WhatsApp. Permintaan ke-4 dijawab sopan agar menunggu konfirmasi staf (plus tautan staf) dan tidak dicatat. Setelah staf memutuskan, hitungan turun lagi.
- **Pemberitahuan privasi:** pesan pertama ke pelanggan baru (nomor yang belum pernah tercatat) memuat satu kalimat bahwa nama dan nomor dipakai memproses booking, dihapus otomatis setelah `retensiHari`, dengan tautan Kebijakan Privasi. Ikut di pesan sapaan yang sama (bukan pesan tambahan). **Teks ini menunggu persetujuan pemilik** (sama seperti usulan kalimat Kebijakan Privasi di bawah); ubah di `privacyNotice` pada `worker/bot/flow.ts` bila diminta.
- Sesi kedaluwarsa setelah **30 menit** tanpa balasan. Kata *staf* / *admin* atau tombol **Bicara dengan staf** kapan saja mengirim tautan `wa.me` nomor WhatsApp cabang (dari konten).
- Pesan interaktif mengikuti batas Meta: tombol maks. 3 (judul ≤ 20 karakter); daftar maks. 10 baris (judul ≤ 24, deskripsi ≤ 72, tombol ≤ 20, isi ≤ 1.024). Daftar lebih panjang dipecah per kategori atau halaman "Lainnya".
- Hari yang ditawarkan: hari ini sampai 6 hari ke depan, menurut zona waktu cabang. Hari tutup (jadwal cabang atau pengumuman berjenis **Tutup** yang aktif) tidak ditawarkan. Pengumuman berjenis **Jam Khusus** tampil sebagai catatan di langkah jam (jam khusus per hari di jadwal cabang ikut otomatis). Jam ditawarkan sebagai **blok** dalam jam buka (maks. 10 baris; panjang blok naik 30 menit sampai muat), blok hari ini yang sudah lewat tidak ditawarkan.
- **Jendela 24 jam:** Konfirmasi/Tolak mengirim balasan hanya bila pesan terakhir pelanggan < 24 jam. Di luar itu status tetap berubah, tetapi **tidak ada yang dikirim** dan staf melihat peringatan; hubungi pelanggan langsung lewat WhatsApp (kirim di luar jendela memerlukan *message template* berbayar; di luar cakupan tahap 1).

## Data pribadi yang disimpan

Tabel `wa_clicks` (statistik klik) tetap tanpa data pribadi. Bot menambah data berikut di D1:

| Tabel | Isi | Dihapus |
| --- | --- | --- |
| `booking_requests` | cabang, layanan, kapster, hari, jam, **nama**, **nomor WhatsApp**, status, waktu | otomatis setelah `retensiHari` (default **90 hari**) |
| `bot_sessions` | nomor WhatsApp, langkah percakapan & pilihan sementara, waktu pesan terakhir | otomatis setelah `retensiHari` (sejak pesan terakhir) |
| `bot_messages` | hanya id pesan (`wamid`) & waktu terima, untuk idempotensi | setelah 8 hari |

Penghapusan: Cron Worker (tiap jam, bila bot aktif) **dan** saat permintaan baru ditulis. Isi pesan bebas pelanggan **tidak** disimpan (hanya pilihan tombol, serta nama yang diketik bila pelanggan menekan Ganti nama; selain itu nama diambil dari profil WhatsApp). Rahasia tidak masuk log; log Worker hanya mencatat status kegagalan kirim.

### Usulan kalimat Kebijakan Privasi (menunggu persetujuan pemilik)

Halaman `/kebijakan-privasi/` **tidak diubah** di branch ini. Teks sekarang menyatakan *"Website tidak melihat atau menyimpan isi pesan Anda"* untuk percakapan WhatsApp; bila bot dinyalakan, kalimat itu perlu disesuaikan. Usulan:

> **Bot booking WhatsApp.** Bila Anda memesan lewat bot WhatsApp kami, kami menyimpan nomor WhatsApp, nama yang Anda ketik, dan pilihan booking Anda (cabang, layanan, kapster, hari, jam) untuk memproses permintaan dan membalas Anda. Data ini kami hapus otomatis 90 hari setelah permintaan dibuat. Percakapan tetap berlangsung di WhatsApp dan tunduk pada kebijakan privasi WhatsApp/Meta. Anda dapat meminta penghapusan lebih awal lewat kontak di halaman ini.

## Biaya Meta

- **Cloudflare:** Worker dan D1 pada tier gratis; dua database D1 (`cutless-booking`, `cutless-booking-staging`) tetap dalam kuota gratis akun. Tanpa LLM, tanpa dependensi baru.
- **Meta, per 1 Oktober 2026:** pesan layanan (*service messages*) yang dikirim bot **di dalam jendela 24 jam pun dikenai biaya per pesan** menurut Meta. Artinya setiap balasan bot (sapaan, tiap langkah, ringkasan, diterima, konfirmasi/tolak) bisa berbiaya, dan jumlah pesan per booking (lihat alur standar di atas) langsung memengaruhi tagihan.
- **Tarif untuk Indonesia dan ada tidaknya kuota gratis harus dicek pemilik sendiri** di *Rate Card* resmi Meta (WhatsApp Business Platform → Pricing) sebelum bot dinyalakan di produksi. Dokumen ini sengaja **tidak memuat angka biaya**.
- Menerima pesan dari pelanggan tidak ditagih per pesan oleh bot ini; yang perlu dicek adalah balasan keluar.

## Uji coba di staging

Tujuan: mencoba bot dengan nomor uji Meta tanpa menyentuh produksi. Semua langkah di akun Meta/Cloudflare dilakukan **pemilik**. Jangan menulis nilai rahasia di repo atau chat.

1. **Database.** Database `cutless-booking-staging` sudah ada dan ID-nya sudah di `wrangler.jsonc`; jalankan `npx wrangler d1 migrations apply BOOKING_DB --env staging --remote`.
2. **App Meta dan nomor uji.** Langkah 2 di atas: buat app Business + produk WhatsApp, catat Phone number ID dan App Secret dari **nomor uji Meta**, daftarkan nomor HP penguji sebagai penerima uji, siapkan access token dan verify token.
3. **Secret staging** (nilai diketik di terminal, bukan di repo):
   ```
   npx wrangler secret put WA_ACCESS_TOKEN --env staging
   npx wrangler secret put WA_APP_SECRET --env staging
   npx wrangler secret put WA_VERIFY_TOKEN --env staging
   npx wrangler secret put WA_PHONE_NUMBER_ID --env staging
   ```
4. **Daftarkan webhook staging di Meta:** Callback URL `https://<hostname-staging>/api/wa-bot` (hostname Worker staging milik pemilik), Verify token = `WA_VERIFY_TOKEN` staging, subscribe ke `messages`. Verifikasi hanya berhasil setelah toggle staging menyala dan build staging selesai (langkah 6).
5. **Cloudflare Access.** Tambahkan hostname staging dan path `/booking` ke aplikasi Access (kebijakan yang sama dengan `/statistik/` dan `/ulasan/`). **Jangan** menaruh `/api/wa-bot` di balik Access. `ACCESS_TEAM_DOMAIN` dan `ACCESS_AUD` staging sudah terisi di `wrangler.jsonc` (lihat langkah 5 di atas).
6. **Nyalakan toggle di staging:** Pages CMS (branch staging) → Pengaturan Situs → Bot booking WhatsApp → *Aktifkan bot booking*, Save, tunggu build staging.
7. **Skenario uji** (catat hasil untuk tiap butir):
   - **Booking sampai Konfirmasi:** kirim *Hi* dari nomor penguji, ikuti menu sampai **Kirim**. Cek: sapaan memuat pemberitahuan privasi (hanya kali pertama), nama di ringkasan = nama profil WhatsApp, "Kapster: Siapa saja", jumlah pesan bot sesuai hitungan di atas. Buka `/booking/` (login Access): permintaan **Menunggu** → tekan **Konfirmasi** → pelanggan menerima pesan konfirmasi.
   - **Tolak:** booking kedua → tekan **Tolak** → pelanggan menerima pesan penolakan.
   - **Jendela 24 jam terlewat:** setelah booking, biarkan > 24 jam tanpa membalas (atau gunakan permintaan lama), lalu Konfirmasi. Harapan: status berubah, **tidak ada pesan terkirim**, peringatan kuning muncul.
   - **Permintaan ke-4:** buat 3 permintaan Menunggu dari nomor yang sama, lalu mulai booking lagi. Harapan: balasan sopan agar menunggu konfirmasi staf, tidak ada permintaan baru.
   - **Ubah:** di ringkasan tekan Ubah → Ganti nama dan Pilih kapster; ringkasan ikut berubah.
   - **Toggle mati:** matikan *Aktifkan bot booking*, Save, tunggu build. Harapan: `/booking/` dialihkan ke beranda, webhook membalas 200 tanpa menjawab pelanggan.
8. Tulis hasil dan temuan; staging boleh dibiarkan menyala untuk uji berikutnya, tetapi **jangan** menyalakan toggle di produksi sebelum teks pemberitahuan privasi dan Kebijakan Privasi disetujui dan tarif Meta dicek.

## Memecahkan masalah

| Gejala | Penyebab umum |
| --- | --- |
| Meta menolak verifikasi webhook | toggle masih mati / belum dibangun; `WA_VERIFY_TOKEN` tidak sama; URL salah |
| Bot tidak membalas, webhook diterima `200` | token akses kedaluwarsa/salah (`wrangler tail` menampilkan *kirim ditolak Meta, status 401/403*), nomor penerima belum didaftarkan (nomor uji) |
| Meta menerima `401` | `WA_APP_SECRET` salah |
| `/booking/` 403 | path `booking` belum ditambahkan di Cloudflare Access (langkah 5; staging: hostname staging di aplikasi Access staging), atau `ACCESS_AUD` tidak cocok dengan aplikasinya |
| Konfirmasi tidak terkirim | pelanggan terakhir membalas > 24 jam (peringatan di halaman), atau token WhatsApp belum diisi |
| Permintaan hilang | otomatis dihapus setelah `retensiHari` |
