/**
 * Skema konten yang dikelola lewat Pages CMS (file JSON di folder ini).
 *
 * - Dipakai saat BUILD oleh plugin Vite (scripts/vite-content-plugin.ts): JSON yang tidak sesuai skema,
 *   relasi cabang yang salah, atau konten yang belum siap tayang membuat build GAGAL dengan pesan jelas.
 * - Frontend hanya memakai tipe hasil inferensinya (`import type`), jadi Zod tidak ikut ke bundle browser.
 * - Field & enum sama dengan `.pages.yml`. Struktur branches/barbers/pricing dirancang 1:1 dengan
 *   tabel database tahap booking (lihat README → "Skema database").
 *
 * File ini sengaja tidak memakai alias `@/` agar bisa diimpor dari vite.config.ts.
 */
import { z } from 'zod';
import { parseWIB } from '../lib/dates';
import { PRICE_CATEGORIES } from './priceCategories';
import { itemsAt } from './branchPricing';
import { INSTAGRAM_POST_URL, instagramUrlProblem, normalizeInstagramUrl } from './instagram';
import { POSTAL_CODE } from './postalAddress';
import { REVIEW_WIDGET_ID_MESSAGE, REVIEW_WIDGET_ID_PATTERN, reviewPageVisible, reviewWidgetIdOf } from './reviewPage';
import { KABAR_ALL_BRANCHES, KABAR_KINDS, KABAR_LOCATION_TYPES, KABAR_SLUG, KABAR_STATUSES } from './kabarSeo';
import { RESERVED_TIP_SLUGS, TIP_CATEGORIES, TIP_SLUG, TIP_STATUSES } from './tipsSeo';
import { findUnknownPlaceholders, REPLY_MAX_LENGTH, REPLY_PLACEHOLDERS, SENTENCE_MAX_LENGTH, TEMPLATE_MAX_LENGTH, worstCaseLength } from './reviewReplies';
import { BRANCH_FACILITIES, SERVICE_PAGE_SLUG, SERVICE_PAGE_STATUSES } from './servicePages';
import type { IconName } from '../types/common';

/* ---------- Helper ---------- */

/** String opsional: Pages CMS bisa menyimpan field kosong sebagai "", null, atau tidak menulisnya. */
const optionalText = (max: number) => z.string().trim().max(max, `maksimal ${max} karakter`).nullish();

/** Penanda isian yang belum lengkap, mis. "TODO: alamat cabang". Lolos skema, tapi ditolak pemeriksaan launch. */
const TODO_MARK = /^\s*TODO\b/i;
const todoMarker = z.string().regex(TODO_MARK);

/**
 * Ekstensi file yang diterima per jenis field gambar. Form Pages CMS memakai daftar yang SAMA (options.extensions di
 * .pages.yml, diperiksa tes cms-schema), agar file yang bisa dipilih di form tidak pernah ditolak build.
 * - photo: foto biasa (JPG/PNG dikompres workflow menjadi WebP)
 * - logo: logo berlatar transparan (SVG atau PNG/WebP)
 * - logoOrPhoto: field yang wajar berisi foto ATAU logo (Foto About Us Cuci Sepatu, logo di Logo Partner)
 */
export const IMAGE_EXTENSIONS = {
  photo: ['jpg', 'jpeg', 'png', 'webp'],
  logo: ['svg', 'png', 'webp'],
  logoOrPhoto: ['jpg', 'jpeg', 'png', 'webp', 'svg'],
} as const;
type ImageKind = keyof typeof IMAGE_EXTENSIONS;
const FORMAT_LABEL: Record<string, string> = { jpg: 'JPG', png: 'PNG', webp: 'WebP', svg: 'SVG' };
const formatList = (kind: ImageKind) => {
  const names = [...new Set(IMAGE_EXTENSIONS[kind].map((e) => FORMAT_LABEL[e]).filter(Boolean))];
  return `${names.slice(0, -1).join(', ')}, atau ${names[names.length - 1]}`;
};
/** Path gambar Pages CMS di prefix (mis. "/uploads/" atau "/uploads/shoe-care/") dengan ekstensi jenis field itu */
const imageOf = (kind: ImageKind, prefix = '/uploads/', where = '/uploads/...') =>
  z
    .string()
    .regex(
      new RegExp(`^${prefix.replace(/[/|()]/g, (c) => (c === '/' ? '\\/' : c))}[\\w./-]+\\.(${IMAGE_EXTENSIONS[kind].join('|')})$`, 'i'),
      `harus file ${formatList(kind)} di ${where}`,
    );

/** Path gambar yang ditulis Pages CMS, mis. "/uploads/barbers/raka.webp" */
const imagePath = imageOf('photo');
const optionalImage = z.union([imagePath, z.literal('')]).nullish();
/** Foto atau logo (SVG diizinkan): Foto About Us Cuci Sepatu, logo Logo Partner */
const optionalLogoOrPhoto = z.union([imageOf('logoOrPhoto'), z.literal('')]).nullish();
/** Gambar section (hero, tentang, studio): upload Pages CMS (/uploads/...) atau aset bawaan situs (/images/...) */
const sectionImage = imageOf('photo', '/(uploads|images)/');
/**
 * Padanan Inggris (kolom "<nama>En", tahap 1 bahasa Inggris): opsional, dibiarkan kosong sampai teks disetujui pemilik &
 * klien. Daftar lengkapnya ada di src/i18n/enContent.ts (dijaga tes); wajib terisi hanya saat showEnglish aktif di produksi.
 */
const enText = (max: number) => optionalText(max);
const enList = (max: number) => z.array(z.string().trim().max(max, `maksimal ${max} karakter`)).nullish();
const requiredText = (max: number, label: string) => z.string().trim().min(1, `${label} wajib diisi`).max(max, `maksimal ${max} karakter`);

export const WA_REGEX = /^62\d{8,13}$/;
/** Placeholder template pesan booking kapster (Pengaturan Situs) */
export const BARBER_TEMPLATE_PATTERN = /^(?:[^{}]|\{(?:brand|branch|barber)\})*$/;
const WA_MESSAGE = 'format nomor WhatsApp harus 62xxxxxxxxxx (tanpa +, spasi, atau strip)';
const waNumber = z.string().regex(WA_REGEX, WA_MESSAGE);
const optionalWa = z.union([waNumber, z.literal('')]).nullish();
/** Nomor WA wajib; boleh berisi penanda TODO sementara (ditolak pemeriksaan launch) */
const waOrTodo = z.union([waNumber, todoMarker], { error: `${WA_MESSAGE}, atau "TODO" bila belum ada` });

/** Link https saja (dibuka di tab baru): logo partner, daftar menu cuci sepatu */
const optionalHttpsUrl = z.union([z.string().trim().regex(/^https:\/\/\S+$/, 'link harus diawali https://'), z.literal('')]).nullish();
const optionalUrl = z.union([z.url({ message: 'harus berupa link lengkap (https://...)' }), z.literal('')]).nullish();

/** "2026-10-20" atau "2026-10-20T10:00" (dibaca sebagai WIB) atau ISO lengkap dengan zona waktu */
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const dateValue = z.string().regex(DATE_REGEX, 'format tanggal tidak dikenali (mis. 2026-10-20T10:00)');
const optionalDate = z.union([dateValue, z.literal('')]).nullish();

/** Koordinat: angka, atau teks angka (Pages CMS menyimpan field teks) */
const coordinate = (min: number, max: number, label: string) =>
  z
    .union([z.number(), z.string().trim().regex(/^-?\d{1,3}([.,]\d+)?$/, `${label} harus angka desimal, mis. -6.5761`), z.literal('')])
    .nullish()
    .transform((v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.'))))
    .refine((v) => v === null || (v >= min && v <= max), `${label} di luar rentang ${min} s.d. ${max}`);

const order = z.number().int('urutan harus bilangan bulat').min(0).default(0);
const isActive = z.boolean().default(true);
/** Data demo (dummy untuk staging): badge "DEMO" di staging/dev, build produksi (mode ketat) GAGAL bila tayang */
const isDemo = z.boolean().default(false);

/** Slug cabang: huruf kecil, angka, tanda minus. Dipakai di URL /cabang/<slug>/ */
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const branchSlugRef = z.string().trim().min(1, 'cabang wajib dipilih');
const branchSlugList = z.array(z.string().trim().min(1)).nullish();

/** endDate harus setelah startDate (bila keduanya diisi) */
function dateRange<T extends { startDate?: string | null; endDate?: string | null }>(entry: T, ctx: z.RefinementCtx) {
  if (!entry.startDate || !entry.endDate) return;
  if (parseWIB(entry.endDate, true) <= parseWIB(entry.startDate)) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'tanggal selesai harus setelah tanggal mulai' });
  }
}

/* ---------- Enum ---------- */

export { PRICE_CATEGORIES } from './priceCategories';
export const PRICE_BADGES = ['Best Seller', 'Baru', 'Promo'] as const;
export const GALLERY_STYLES = ['Fade', 'Pompadour', 'Crop', 'Coloring', 'Perming', 'Lainnya'] as const;
export const GALLERY_FOCAL_POINTS = ['atas', 'tengah', 'bawah'] as const;
export const ANNOUNCEMENT_TYPES = ['Info', 'Tutup', 'Jam Khusus'] as const;
export const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const;
export const BRANCH_STATUSES = ['Aktif', 'Segera Dibuka', 'Tutup Sementara'] as const;
export const TIMEZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] as const;
export const TESTIMONIAL_SOURCES = ['Google', 'Instagram', 'TikTok', 'Langsung'] as const;
export const PRODUCT_CATEGORIES = [
  'Pomade',
  'Hair Clay',
  'Hair Powder',
  'Hair Tonic',
  'Hair Spray',
  'Shampoo & Conditioner',
  'Beard Care',
  'Aksesoris',
  'Lainnya',
] as const;

/* ---------- Jam buka (dipakai cabang) ---------- */

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const openingHourSchema = z
  .object({
    day: z.enum(DAYS, { error: `hari harus salah satu: ${DAYS.join(', ')}` }),
    openTime: z.union([z.string().regex(TIME, 'format jam HH:MM, mis. 10:00'), z.literal('')]).nullish(),
    closeTime: z.union([z.string().regex(TIME, 'format jam HH:MM, mis. 21:00'), z.literal('')]).nullish(),
    isClosed: z.boolean().nullish(),
  })
  .superRefine((h, ctx) => {
    if (h.isClosed) return;
    if (!h.openTime || !h.closeTime) {
      ctx.addIssue({ code: 'custom', path: ['openTime'], message: `${h.day}: isi jam buka & tutup, atau centang "Tutup seharian"` });
    } else if (h.closeTime <= h.openTime) {
      ctx.addIssue({ code: 'custom', path: ['closeTime'], message: `${h.day}: jam tutup harus setelah jam buka` });
    }
  });

/* ---------- Skema per file ---------- */

export const branchSchema = z.object({
  slug: z.string().trim().regex(SLUG_REGEX, 'slug hanya huruf kecil, angka, dan tanda minus (mis. bogor-bantarjati)').max(60),
  /** Nama cabang tanpa merek, mis. "Bogor Bantarjati" (dipakai di pesan WA: "... cabang Bogor Bantarjati") */
  name: z.string().trim().min(1, 'nama cabang wajib diisi').max(60),
  city: z.string().trim().min(1, 'kota wajib diisi').max(60),
  province: z.string().trim().min(1, 'provinsi wajib diisi').max(60),
  /** Alamat lengkap seperti tampil di halaman; untuk JSON-LD dipecah oleh src/content/postalAddress.ts */
  address: optionalText(300),
  /** Kode pos 5 digit (JSON-LD address.postalCode); kosong = diambil dari 5 digit di akhir alamat, bila ada */
  postalCode: z.union([z.string().trim().regex(POSTAL_CODE, 'kode pos harus 5 digit angka, mis. 16454'), z.literal('')]).nullish(),
  googleMapsUrl: optionalUrl,
  latitude: coordinate(-90, 90, 'latitude'),
  longitude: coordinate(-180, 180, 'longitude'),
  whatsappNumber: waOrTodo,
  timezone: z.enum(TIMEZONES, { error: `zona waktu harus salah satu: ${TIMEZONES.join(', ')}` }).default('Asia/Jakarta'),
  openingHours: z
    .array(openingHourSchema)
    .max(7, 'jam buka maksimal 7 baris (satu per hari)')
    .default([])
    .refine((rows) => new Set(rows.map((r) => r.day)).size === rows.length, 'ada hari yang tercantum lebih dari sekali'),
  status: z.enum(BRANCH_STATUSES, { error: `status harus salah satu: ${BRANCH_STATUSES.join(', ')}` }).default('Aktif'),
  photo: optionalImage,
  order,
  /** Deskripsi cabang (halaman cabang & JSON-LD HairSalon description); kosong = tidak tampil */
  description: optionalText(500),
  /** Area sekitar yang dilayani, mis. Bantarjati, Bogor Utara (halaman cabang & JSON-LD areaServed) */
  serviceAreas: z.array(requiredText(40, 'nama area')).max(12, 'maksimal 12 area').nullish(),
  /** Patokan & cara menuju */
  directions: optionalText(400),
  /** Fasilitas & metode pembayaran (JSON-LD amenityFeature & paymentAccepted) */
  facilities: z
    .array(z.enum(BRANCH_FACILITIES, { error: `fasilitas harus salah satu: ${BRANCH_FACILITIES.join(', ')}` }))
    .nullish()
    .refine((rows) => !rows || new Set(rows).size === rows.length, 'ada fasilitas yang dipilih lebih dari sekali'),
  /** FAQ cabang (akordeon di halaman cabang + JSON-LD FAQPage) */
  faq: z
    .array(z.object({ question: requiredText(120, 'pertanyaan'), answer: requiredText(400, 'jawaban') }))
    .max(5, 'maksimal 5 pertanyaan')
    .nullish(),
});

export const branchPriceSchema = z.object({
  branchSlug: branchSlugRef,
  price: z.number({ message: 'harga cabang harus angka' }).int('harga harus bilangan bulat').min(0),
});

export const pricingItemSchema = z.object({
  name: z.string().trim().min(1, 'nama layanan wajib diisi').max(80),
  category: z.enum(PRICE_CATEGORIES, { error: `kategori harus salah satu: ${PRICE_CATEGORIES.join(', ')}` }),
  /** Harga dasar, berlaku di semua cabang kecuali yang punya harga khusus di branchPrices */
  price: z.number({ message: 'harga harus angka' }).int('harga harus bilangan bulat (tanpa titik/koma)').min(0),
  /** true = tampil "mulai Rp ..." */
  priceFrom: z.boolean().nullish(),
  description: optionalText(300),
  nameEn: enText(80),
  descriptionEn: enText(300),
  badge: z.union([z.enum(PRICE_BADGES), z.literal('')], { error: `badge harus kosong atau salah satu: ${PRICE_BADGES.join(', ')}` }).nullish(),
  /** Harga per cabang (opsional): menimpa harga utama untuk cabang itu */
  branchPrices: z
    .array(branchPriceSchema)
    .nullish()
    .refine((rows) => !rows || new Set(rows.map((r) => r.branchSlug)).size === rows.length, 'satu cabang hanya boleh punya satu harga khusus'),
  /** Tersedia di cabang: kosong = semua cabang; diisi = item hanya tampil di cabang terpilih */
  branchSlugs: branchSlugList,
  order,
  isActive,
});

export const barberSchema = z.object({
  name: z.string().trim().min(1, 'nama barber wajib diisi').max(60),
  role: optionalText(60),
  photo: imagePath,
  /** Cabang tempat barber bekerja (wajib) */
  branchSlug: branchSlugRef,
  specialty: optionalText(120),
  /** Bio singkat (kotak penulis artikel Tips & Trik) */
  bio: optionalText(200),
  /** Pengalaman, mis. "8 tahun sebagai hairstylist" (kotak penulis artikel Tips & Trik) */
  experience: optionalText(60),
  /** Opsional; kosong = pakai nomor WA cabangnya */
  whatsappNumber: optionalWa,
  instagram: optionalUrl,
  order,
  isActive,
});

export const galleryItemSchema = z.object({
  image: imagePath,
  altText: z.string().trim().min(1, 'deskripsi foto wajib diisi').max(150),
  styleCategory: z.enum(GALLERY_STYLES, { error: `gaya rambut harus salah satu: ${GALLERY_STYLES.join(', ')}` }).default('Lainnya'),
  /** Nama gaya (mis. "Mullet"): baris pertama label kartu galeri; kosong = memakai gaya rambut */
  caption: optionalText(120),
  /** Nama barber persis seperti di barbers.json (dicek crossCheck); kosong = label tanpa "by ..." */
  barber: optionalText(60),
  /** Tampilkan label "nama gaya + barber" (kartu, lightbox, pita Lokasi); mati bila tulisannya sudah ada di dalam gambar */
  showLabel: z.boolean().default(true),
  /** Bagian foto yang dipertahankan saat dipotong (object-position vertikal) */
  focalPoint: z.enum(GALLERY_FOCAL_POINTS, { error: 'titik fokus harus atas, tengah, atau bawah' }).default('atas'),
  /** Ikut berjalan di kolom foto section Lokasi */
  showInMarquee: z.boolean().default(true),
  order,
  isActive,
});

export const promoSchema = z
  .object({
    title: z.string().trim().min(1, 'judul promo wajib diisi').max(80),
    description: optionalText(400),
    image: optionalImage,
    ctaLabel: optionalText(40),
    waMessage: optionalText(500),
    startDate: dateValue,
    endDate: dateValue,
    /** Kosong = berlaku di semua cabang */
    branchSlugs: branchSlugList,
    isActive,
  })
  .superRefine(dateRange);

export const announcementSchema = z
  .object({
    message: z.string().trim().min(1, 'pesan wajib diisi').max(160, 'pesan maksimal 160 karakter'),
    type: z.enum(ANNOUNCEMENT_TYPES, { error: `jenis harus salah satu: ${ANNOUNCEMENT_TYPES.join(', ')}` }).default('Info'),
    startDate: optionalDate,
    endDate: optionalDate,
    /** Kosong = berlaku di semua cabang */
    branchSlugs: branchSlugList,
    isActive,
  })
  .superRefine(dateRange);

export const testimonialSchema = z.object({
  author: z.string().trim().min(1, 'nama pemberi ulasan wajib diisi').max(60),
  rating: z.number({ message: 'rating harus angka 1–5' }).int().min(1).max(5),
  text: z.string().trim().min(1, 'isi ulasan wajib diisi').max(500),
  date: optionalDate,
  source: z.enum(TESTIMONIAL_SOURCES, { error: `sumber harus salah satu: ${TESTIMONIAL_SOURCES.join(', ')}` }).default('Google'),
  order,
  isActive,
});

export const settingsSchema = z.object({
  logo: optionalImage,
  siteName: z.string().trim().min(1, 'nama usaha wajib diisi').max(80),
  /** Domain resmi, satu-satunya sumber canonical/og:url/sitemap. Tanpa garis miring di akhir. */
  siteUrl: z
    .url({ message: 'siteUrl harus link lengkap, mis. https://cutlesshairstudio.com' })
    .regex(/^https:\/\//, 'siteUrl harus diawali https://')
    .transform((v) => v.replace(/\/+$/, '')),
  /** Nomor pusat untuk pertanyaan umum (bukan booking cabang) */
  mainWhatsappNumber: waNumber,
  defaultWaMessage: optionalText(500),
  /** Pesan tombol "Booking [nama barber]"; {brand}, {branch} (cabang barber), {barber}. Kosong = template bawaan */
  barberWaMessage: z
    .string()
    .max(500, 'maksimal 500 karakter (emoji dihitung 2)')
    // Zod menghitung per code point; batas WhatsApp/Pages CMS mengikuti panjang JavaScript (emoji = 2)
    .refine((v) => v.length <= 500, 'maksimal 500 karakter (emoji dihitung 2)')
    .regex(BARBER_TEMPLATE_PATTERN, 'placeholder yang boleh dipakai hanya {brand}, {branch}, dan {barber} (huruf kecil)')
    .nullish(),
  instagramUrl: optionalUrl,
  tiktokUrl: optionalUrl,
  /** Opsional: kosong = baris email di footer tidak ditampilkan */
  email: z.union([z.email({ message: 'format email tidak valid, mis. halo@cutlesshairstudio.com' }).max(100), z.literal('')]).nullish(),
  /** Kalimat di bawah logo footer; {cities} diisi otomatis dari kota cabang aktif */
  footerTagline: optionalText(160),
  /** Versi bahasa Inggris (/en/): tagline footer & pesan booking default, kosong sampai disetujui */
  footerTaglineEn: enText(160),
  defaultWaMessageEn: enText(500),
  stats: z
    .object({
      customers: z.number().int().min(0).nullish(),
      showCustomers: z.boolean().default(false),
      foundedYear: z.number().int().min(1900).max(2100).nullish(),
      showFoundedYear: z.boolean().default(false),
      /** Field teks di Pages CMS (desimal "4.9" / "4,9") → angka */
      rating: z
        .union([z.number(), z.string().trim().regex(/^\d([.,]\d)?$/, 'rating mis. 4.9'), z.literal('')])
        .nullish()
        .transform((v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.'))))
        .refine((v) => v === null || (v >= 1 && v <= 5), 'rating harus 1–5'),
      showRating: z.boolean().default(false),
      reviewCount: z.number().int().min(0).nullish(),
      showReviewCount: z.boolean().default(false),
      /** Link ke halaman ulasan (Google Maps), dipakai tombol "Lihat semua ulasan" */
      reviewsUrl: optionalUrl,
    })
    .default({ showCustomers: false, showFoundedYear: false, rating: null, showRating: false, showReviewCount: false }),
  showTestimonials: z.boolean().default(false),
  /** Versi bahasa Inggris halaman utama (/en/), saklar ID | EN, hreflang, sitemap & llms.txt. Mati = /en/* dialihkan 301 */
  showEnglish: z.boolean().default(false),
  showProducts: z.boolean().default(false),
  /** Halaman /tips/ (artikel src/content/tips/*.md), menu Tips & bagian Tips Terbaru di beranda */
  showTips: z.boolean().default(false),
  /** Halaman /kabar/ & /kabar/<slug>/ (src/content/kabar/*.md), kotak Kabar di halaman cabang */
  showKabar: z.boolean().default(false),
  /** Banner Kabar/Promo/Acara di beranda; hanya tampil bila showKabar juga aktif */
  showKabarBanner: z.boolean().default(false),
  /** Panel promo di beranda (tepat di bawah Hero); hanya tampil bila showKabar juga aktif. Terpisah dari banner */
  showKabarPromoPanel: z.boolean().default(false),
  /** Halaman /layanan/ & /layanan/<slug>/ (src/content/layanan/*.md), menu Layanan → /layanan/, link "Selengkapnya" */
  showServicePages: z.boolean().default(false),
  /** Halaman /review/ (widget Google Reviews dari SociableKIT, dimuat lazy di halaman itu saja) */
  showReviewPage: z.boolean().default(false),
  /** ID widget SociableKIT (data-embed-id di kode embed). Kosong = halaman hanya berisi tautan ke Google, tanpa skrip */
  reviewWidgetId: z.union([z.string().trim().regex(REVIEW_WIDGET_ID_PATTERN, REVIEW_WIDGET_ID_MESSAGE), z.literal('')]).nullish(),
  /** Slug cabang sumber widget (diperiksa crossCheck); kosong = halaman tidak menyebut cabang */
  reviewWidgetBranch: z.string().trim().max(60, 'maksimal 60 karakter').nullish(),
  /** Balasan ulasan Google (Worker /ulasan/). Mati = ulasan tidak diambil; Uji = semua masuk antrean, tidak ada yang terkirim ke Google; Aktif = bintang 5 tanpa kata keluhan dibalas otomatis */
  reviewReplyMode: z.enum(['Mati', 'Uji', 'Aktif'], { error: 'mode balasan ulasan harus salah satu: Mati, Uji, Aktif' }).default('Mati'),
  /** Bot booking WhatsApp (Worker /api/wa-bot, admin /booking/). Mati (bawaan) = webhook tidak berbuat apa-apa, /booking/ dialihkan 301 ke beranda */
  bookingBot: z
    .object({
      enabled: z.boolean().default(false),
      /** Kalimat sapaan di awal percakapan; kosong = sapaan bawaan singkat */
      greetingMessage: optionalText(300),
      /** Ditambahkan setelah permintaan diterima (mis. aturan toleransi keterlambatan) */
      receivedMessage: optionalText(500),
      /** Ditambahkan setelah staf mengonfirmasi */
      confirmedMessage: optionalText(500),
      /** Ditambahkan setelah staf menolak */
      rejectedMessage: optionalText(500),
      /** Permintaan booking (nama & nomor pelanggan) dihapus otomatis setelah sekian hari */
      retensiHari: z.number({ message: 'retensi harus angka' }).int('retensi harus bilangan bulat').min(1, 'minimal 1 hari').max(365, 'maksimal 365 hari').default(90),
    })
    .default({ enabled: false, retensiHari: 90 }),
  showBeforeAfter: z.boolean().default(false),
  /** Animasi pembuka (sekali per sesi; otomatis dilewati bila pengunjung memilih "kurangi gerakan") */
  enablePreloader: z.boolean().default(true),
  /** Opsional: video pendek pengganti animasi logo (mp4/webm, maks. 500 KB, ≤ 1,5 detik) */
  preloaderVideo: z
    .union([
      z.string().trim().regex(/^\/uploads\/videos\/[\w.-]+\.(mp4|webm)$/i, 'video preloader harus file .mp4/.webm dari folder Video'),
      z.literal(''),
    ])
    .nullish(),
});

export const productSchema = z
  .object({
    name: z.string().trim().min(1, 'nama produk wajib diisi').max(80),
    category: z.enum(PRODUCT_CATEGORIES, { error: `kategori harus salah satu: ${PRODUCT_CATEGORIES.join(', ')}` }),
    price: z.number({ message: 'harga harus angka' }).int('harga harus bilangan bulat (tanpa titik/koma)').min(0),
    /** Harga sebelum diskon (tampil dicoret). Opsional, harus lebih besar dari harga. */
    compareAtPrice: z.number({ message: 'harga coret harus angka' }).int().min(0).nullish(),
    /** Isi/ukuran, mis. "100 ml" atau "80 gr" */
    size: optionalText(30),
    description: optionalText(400),
    image: optionalImage,
    badge: z.union([z.enum(PRICE_BADGES), z.literal('')], { error: `badge harus kosong atau salah satu: ${PRICE_BADGES.join(', ')}` }).nullish(),
    inStock: z.boolean().default(true),
    shopeeUrl: optionalUrl,
    tokopediaUrl: optionalUrl,
    order,
    isActive,
  })
  .superRefine((p, ctx) => {
    if (p.compareAtPrice && p.compareAtPrice <= p.price) {
      ctx.addIssue({ code: 'custom', path: ['compareAtPrice'], message: 'harga coret harus lebih besar dari harga jual (atau kosongkan)' });
    }
  });

/** Daftar file konten & skemanya (dipakai plugin build untuk validasi) */
/* ---------- Hero, Tentang Kami, Studio (single file) ---------- */

export const heroSchema = z.object({
  /** {cities} diganti otomatis dengan kota cabang, mis. "Bogor & Cibubur" */
  kicker: requiredText(80, 'kicker'),
  titleLines: z.array(requiredText(40, 'baris judul')).min(1, 'minimal 1 baris judul').max(3, 'maksimal 3 baris judul'),
  subtitle: requiredText(240, 'subjudul'),
  primaryCtaLabel: requiredText(30, 'label tombol utama'),
  secondaryCtaLabel: requiredText(30, 'label tombol kedua'),
  image: sectionImage,
  mobileImage: z.union([sectionImage, z.literal('')]).nullish(),
  imageAlt: requiredText(150, 'deskripsi foto'),
  marquee: z.array(requiredText(40, 'teks berjalan')).min(1, 'minimal 1 teks berjalan').max(8),
  kickerEn: enText(80),
  titleLinesEn: enList(40),
  subtitleEn: enText(240),
  primaryCtaLabelEn: enText(30),
  secondaryCtaLabelEn: enText(30),
  imageAltEn: enText(150),
  marqueeEn: enList(40),
});

export const ABOUT_FOCAL_POINTS = ['atas', 'tengah', 'bawah'] as const;
export const ABOUT_TRANSITIONS = ['crossfade', 'ken-burns'] as const;

export const aboutSchema = z.object({
  kicker: requiredText(40, 'kicker'),
  title: requiredText(80, 'judul'),
  /** Paragraf pertama tampil lebih besar (lead) */
  paragraphs: z.array(requiredText(600, 'paragraf')).min(1, 'minimal 1 paragraf').max(4),
  values: z
    .array(z.object({ title: requiredText(40, 'judul poin'), description: requiredText(120, 'keterangan poin'), titleEn: enText(40), descriptionEn: enText(120) }))
    .max(6, 'maksimal 6 poin'),
  caption: optionalText(80),
  kickerEn: enText(40),
  titleEn: enText(80),
  paragraphsEn: enList(600),
  captionEn: enText(80),
  images: z
    .array(
      z.object({
        src: sectionImage,
        alt: requiredText(150, 'deskripsi foto'),
        altEn: enText(150),
        focalPoint: z.enum(ABOUT_FOCAL_POINTS, { error: 'titik fokus harus atas, tengah, atau bawah' }).nullish(),
      }),
    )
    .min(1, 'minimal 1 foto')
    .max(8, 'maksimal 8 foto'),
  slideInterval: z.number({ message: 'jeda harus angka (detik)' }).min(3, 'jeda minimal 3 detik').max(15, 'jeda maksimal 15 detik').default(5),
  transition: z.enum(ABOUT_TRANSITIONS, { error: 'transisi harus crossfade atau ken-burns' }).default('crossfade'),
});

export const studioSchema = z
  .object({
    /** Kosong = foto cabang pertama (seperti sebelumnya) */
    image: z.union([sectionImage, z.literal('')]).nullish(),
    imageAlt: optionalText(150),
    taglines: z.array(requiredText(60, 'tagline')).min(1, 'minimal 1 tagline').max(5, 'maksimal 5 tagline'),
    imageAltEn: enText(150),
    taglinesEn: enList(60),
  })
  .superRefine((s, ctx) => {
    if (s.image && !s.imageAlt) ctx.addIssue({ code: 'custom', path: ['imageAlt'], message: 'deskripsi foto wajib diisi bila foto dipilih' });
  });

/* ---------- Logo Partner (pita logo di beranda, sebelum CTA penutup) ---------- */


export const partnersSchema = z.object({
  /** false = pita logo tidak dirender sama sekali */
  enabled: z.boolean().default(true),
  /** Teks kecil di atas pita, mis. "Partner & Kolaborasi" (kosong = tidak tampil) */
  label: optionalText(40),
  logos: z
    .array(
      z.object({
        name: requiredText(60, 'nama partner'),
        /** Kosong = nama partner tampil sebagai teks outline. SVG diizinkan. */
        logo: optionalLogoOrPhoto,
        url: optionalHttpsUrl,
        isActive,
        order,
        isDemo,
      }),
    )
    .max(40, 'maksimal 40 logo')
    .default([]),
});

/* ---------- Kartu Layanan (section #layanan & daftar layanan di Lokasi) ---------- */

/** Ikon kartu layanan (subset src/components/ui/Icon.tsx) */
export const SERVICE_ICONS = ['scissors', 'wash', 'shave', 'color', 'perm', 'kids', 'spa', 'tattoo', 'user', 'star', 'gift', 'tag'] as const satisfies readonly IconName[];
/** Kategori Daftar Harga yang boleh dipetakan ke kartu (Paket bukan layanan) */
export const SERVICE_CATEGORIES = PRICE_CATEGORIES.filter((c) => c !== 'Paket') as Exclude<(typeof PRICE_CATEGORIES)[number], 'Paket'>[];

export const serviceCardSchema = z.object({
  name: requiredText(40, 'judul kartu'),
  description: requiredText(160, 'deskripsi kartu'),
  nameEn: enText(40),
  descriptionEn: enText(160),
  icon: z.enum(SERVICE_ICONS, { error: `ikon harus salah satu: ${SERVICE_ICONS.join(', ')}` }).default('scissors'),
  /** Opsional: tautan "Lihat harga" ke kategori ini di Daftar Harga (tampil bila kategori punya item aktif) */
  pricingCategory: z
    .union([z.enum(SERVICE_CATEGORIES as [string, ...string[]], { error: `kategori harga harus salah satu: ${SERVICE_CATEGORIES.join(', ')}` }), z.literal('')])
    .nullish(),
  order,
  isActive,
});

/* ---------- Partner Cuci Sepatu (section #cuci-sepatu, setelah Daftar Harga) ---------- */

/** Ikon keunggulan yang boleh dipilih admin (subset src/components/ui/Icon.tsx) */
export const SHOE_CARE_ICONS = ['check', 'clock', 'star', 'tag', 'wash', 'spa', 'gift', 'pin', 'calendar', 'user', 'info', 'scissors'] as const satisfies readonly IconName[];
/** Placeholder yang boleh dipakai di template pesan WhatsApp */
export const SHOE_CARE_TEMPLATE_PATTERN = /^(?:[^{}]|\{(?:partner|service|branch)\})*$/;
/**
 * Harga layanan cuci sepatu (teks, format "K" seperti Daftar Harga): "45K", "7,5K", rentang "70–120K" (tanda – atau -).
 * Sama persis dengan pattern di .pages.yml (di sana dibungkus (...)? agar boleh kosong). Batas bawah < atas tidak
 * diperiksa: form CMS tidak bisa memeriksanya, jadi Save yang lolos form tidak boleh menggagalkan build.
 */
export const SHOE_CARE_PRICE_PATTERN = /^(\d{1,4}(,\d)?\s?[–-]\s?)?\d{1,4}(,\d)?[Kk]$/;
/** File daftar menu: PDF di folder media Partner Cuci Sepatu. Ukuran (maks. 3 MB) diperiksa saat build. */
export const SHOE_CARE_MENU_FILE_PATTERN = /^\/uploads\/shoe-care\/[\w./-]+\.pdf$/i;
export const SHOE_CARE_MENU_FILE_MAX_BYTES = 3 * 1024 * 1024;

/** Logo Partner Cuci Sepatu: SVG atau PNG/WebP transparan, hanya folder media shoe-care (sama dengan form CMS) */
const shoeCareLogo = z.union([imageOf('logo', '/uploads/shoe-care/', '/uploads/shoe-care/...'), z.literal('')]).nullish();

export const shoeCareSchema = z
  .object({
  /** false = halaman /cuci-sepatu/ tidak ada (301 ke beranda), teaser & semua link hilang */
  enabled: z.boolean().default(false),
  /** Kartu teaser kecil setelah Daftar Harga (beranda & halaman cabang partner) */
  showTeaser: z.boolean().default(true),
  /** Seluruh isi section adalah data demo */
  isDemo,
  /** Satu-satunya cabang tempat layanan tersedia */
  branchSlug: z
    .union([branchSlugRef, z.literal('')])
    .nullish()
    .transform((v) => v || 'bogor-bantarjati'),
  name: requiredText(60, 'nama partner'),
  logo: shoeCareLogo,
  /** Logo/wordmark terang untuk hero (latar gelap): menggantikan nama partner sebagai judul hero; logo kecil disembunyikan.
   *  Hanya folder media shoe-care (sama dengan form CMS). WebP = PNG yang sudah dikompres workflow. */
  heroLogo: shoeCareLogo,
  /** Teks kecil (kicker) di atas judul/logo hero; kosong = tidak tampil. Pages CMS menghapus isian kosong saat Save,
   *  jadi "kosong" = kunci tidak ada; nilai awal "Cuci Sepatu" ditulis di shoeCare.json & menjadi default form CMS. */
  heroKicker: optionalText(40),
  tagline: optionalText(120),
  description: optionalText(300),
  /** Foto latar hero; kosong → foto hasil pertama → foto CTA penutup */
  heroImage: optionalImage,
  aboutTitle: optionalText(60),
  /** 0–3 paragraf; kosong = Deskripsi singkat. Sengaja tidak wajib: field list wajib yang baru ditambahkan membuat Save
   *  ditolak ("Required at …") dari editor Pages CMS yang masih memuat konfigurasi lama. */
  aboutParagraphs: z.array(requiredText(400, 'paragraf About Us')).max(3, 'maksimal 3 paragraf').default([]),
  aboutImage: optionalLogoOrPhoto,
  aboutImageAlt: optionalText(150),
  /** true = gambar About Us tanpa bingkai/latar (logo transparan), proporsional & rata tengah */
  aboutImagePlain: z.boolean().default(false),
  /** Daftar menu lengkap (PDF di /uploads/shoe-care). Prioritas tombol "Lihat Daftar Menu": file PDF → menuUrl → tidak tampil */
  menuFile: z.union([z.string().regex(SHOE_CARE_MENU_FILE_PATTERN, 'harus file PDF di /uploads/shoe-care/...'), z.literal('')]).nullish(),
  /** Daftar menu & harga partner (mis. Google Drive), dibuka di tab baru; dipakai bila file PDF kosong */
  menuUrl: optionalHttpsUrl,
  advantages: z
    .array(
      z.object({
        title: requiredText(40, 'judul keunggulan'),
        description: requiredText(120, 'deskripsi keunggulan'),
        icon: z.enum(SHOE_CARE_ICONS, { error: `ikon harus salah satu: ${SHOE_CARE_ICONS.join(', ')}` }).default('check'),
      }),
    )
    .min(2, 'minimal 2 keunggulan')
    .max(4, 'maksimal 4 keunggulan'),
  services: z
    .array(
      z.object({
        name: requiredText(40, 'nama layanan'),
        description: optionalText(120),
        /** Opsional, mis. "45K" atau "70–120K"; kosong = "Lihat di daftar menu". Boleh "0K" (tidak ada aturan harga 0). */
        price: z
          .union([z.string().trim().max(20, 'maksimal 20 karakter').regex(SHOE_CARE_PRICE_PATTERN, 'format harga: angka + K, mis. 45K atau rentang 70–120K'), z.literal('')])
          .nullish(),
        estimate: optionalText(30),
        /** Opsional: ikon atau foto kecil di kartu */
        icon: z.union([z.enum(SHOE_CARE_ICONS, { error: `ikon harus salah satu: ${SHOE_CARE_ICONS.join(', ')}` }), z.literal('')]).nullish(),
        image: optionalImage,
        isActive,
        order,
      }),
    )
    .min(1, 'minimal 1 layanan')
    .max(8, 'maksimal 8 layanan'),
  photos: z
    .array(z.object({ image: imagePath, alt: requiredText(150, 'deskripsi foto') }))
    .max(8, 'maksimal 8 foto')
    .default([]),
  notes: z.array(requiredText(160, 'catatan')).max(10, 'maksimal 10 catatan').default([]),
  /** Kosong = nomor WhatsApp cabang di atas */
  whatsappNumber: optionalWa,
  messageTemplate: z
    .string()
    .trim()
    .max(500, 'maksimal 500 karakter')
    .regex(SHOE_CARE_TEMPLATE_PATTERN, 'placeholder yang boleh dipakai hanya {partner}, {service}, dan {branch}')
    .nullish(),
  })
  .superRefine((s, ctx) => {
    if (s.aboutImage && !s.aboutImageAlt) ctx.addIssue({ code: 'custom', path: ['aboutImageAlt'], message: 'deskripsi foto About Us wajib diisi bila foto dipilih' });
  });

/* ---------- FAQ (Pages CMS → FAQ) ---------- */

/**
 * Tanya-jawab di beranda (+ JSON-LD FAQPage). Item tampil hanya bila aktif DAN berjawaban; item tanpa jawaban boleh
 * disimpan nonaktif sebagai catatan pertanyaan yang belum dijawab. Daftar sengaja tidak wajib (lihat aboutParagraphs).
 */
export const faqSchema = z.object({
  /** false = bagian FAQ & JSON-LD FAQPage tidak ada */
  enabled: z.boolean().default(false),
  kicker: optionalText(40),
  title: requiredText(80, 'judul bagian FAQ'),
  kickerEn: enText(40),
  titleEn: enText(80),
  items: z
    .array(
      z.object({
        question: requiredText(120, 'pertanyaan'),
        /** Kosong = tidak tampil (walau aktif) */
        answer: optionalText(500),
        questionEn: enText(120),
        answerEn: enText(500),
        isActive,
        order,
      }),
    )
    .max(12, 'maksimal 12 pertanyaan')
    .default([]),
});

/* ---------- Video (Pages CMS → Video) ---------- */

/** Link Reel/postingan Instagram (juga tanpa www., m., /reels/); dirapikan ke https://www.instagram.com/reel/<kode>/ */
const instagramPostUrl = z
  .string({ error: 'link Instagram wajib diisi' })
  .trim()
  .min(1, { message: 'link Instagram wajib diisi', abort: true })
  .superRefine((v, ctx) => {
    if (!INSTAGRAM_POST_URL.test(normalizeInstagramUrl(v))) ctx.addIssue({ code: 'custom', message: instagramUrlProblem(v) });
  })
  .transform(normalizeInstagramUrl);

/**
 * Bagian Video beranda: kartu foto sampul (facade); embed Instagram baru dimuat saat kartu diklik. Daftar sengaja tidak
 * wajib (lihat aboutParagraphs); bagian tidak dirender bila mati atau belum ada video aktif.
 */
export const videosSchema = z.object({
  /** false = bagian Video tidak ada (juga di HTML statis) */
  enabled: z.boolean().default(false),
  kicker: optionalText(40),
  title: requiredText(80, 'judul bagian Video'),
  items: z
    .array(
      z.object({
        url: instagramPostUrl,
        /** Foto sampul 9:16 (screenshot frame terbaik) */
        image: imagePath,
        /** Keterangan di bawah kartu + teks alternatif foto sampul */
        caption: optionalText(120),
        isActive,
        order,
      }),
    )
    .max(6, 'maksimal 6 video')
    .default([]),
});

/* ---------- Tips & Trik (src/content/tips/*.md: frontmatter + isi Markdown) ---------- */

const tipDate = z
  .union([z.string(), z.date()])
  // YAML bisa membaca tanggal tanpa tanda kutip sebagai Date
  .transform((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v.trim()))
  .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'format tanggal harus YYYY-MM-DD (mis. 2026-10-29)'));

/**
 * Frontmatter satu artikel. Slug kosong = nama file (dibuat Pages CMS dari judul saat artikel dibuat), jadi URL tidak
 * berubah walau judul diedit. Relasi penulis (Barber) & layanan (kartu Layanan) diperiksa scripts/tips.ts.
 */
export const tipSchema = z
  .object({
    title: requiredText(70, 'judul'),
    slug: z
      .union([
        z.string().trim().max(80, 'maksimal 80 karakter').regex(TIP_SLUG, 'slug hanya huruf kecil, angka, dan strip (mis. cara-merawat-rambut-ikal)'),
        z.literal(''),
      ])
      .nullish(),
    summary: requiredText(160, 'ringkasan'),
    category: z.enum(TIP_CATEGORIES, { error: `kategori harus salah satu: ${TIP_CATEGORIES.join(', ')}` }),
    cover: imageOf('photo', '/uploads/tips/', '/uploads/tips/...'),
    coverAlt: requiredText(150, 'deskripsi foto sampul'),
    author: optionalText(60),
    publishedAt: tipDate,
    updatedAt: z.union([tipDate, z.literal('')]).nullish(),
    status: z.enum(TIP_STATUSES, { error: `status harus ${TIP_STATUSES.join(' atau ')}` }),
    services: z.array(z.string().trim().min(1)).nullish(),
    /** Poin penting (kotak di bawah sampul): kosong, atau 2–5 butir */
    keyPoints: z.array(requiredText(140, 'poin penting')).max(5, 'maksimal 5 poin penting').nullish(),
    /** FAQ artikel (akordeon di akhir artikel + JSON-LD FAQPage) */
    faq: z
      .array(z.object({ question: requiredText(120, 'pertanyaan'), answer: requiredText(400, 'jawaban') }))
      .max(5, 'maksimal 5 pertanyaan')
      .nullish(),
    body: z.string().nullish(),
  })
  .superRefine((t, ctx) => {
    if (t.status === 'Terbit' && !t.body?.trim()) ctx.addIssue({ code: 'custom', path: ['body'], message: 'isi artikel wajib diisi sebelum diterbitkan' });
    if (t.updatedAt && t.updatedAt < t.publishedAt) ctx.addIssue({ code: 'custom', path: ['updatedAt'], message: 'tanggal diperbarui tidak boleh sebelum tanggal terbit' });
    if (t.keyPoints?.length === 1) ctx.addIssue({ code: 'custom', path: ['keyPoints'], message: 'isi minimal 2 poin penting, atau kosongkan' });
    if (t.slug && RESERVED_TIP_SLUGS.includes(t.slug)) ctx.addIssue({ code: 'custom', path: ['slug'], message: `slug "${t.slug}" dipakai halaman daftar, pilih slug lain` });
  });

export type TipEntry = z.output<typeof tipSchema>;

/* ---------- Kabar, Promo & Acara (src/content/kabar/*.md: frontmatter + isi Markdown) ---------- */

/** Tanggal + jam WIB tanpa zona waktu, mis. 2026-12-20T10:00 */
const kabarStamp = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'format harus YYYY-MM-DDTHH:mm (mis. 2026-12-20T10:00)')
  .refine((v) => Number.isFinite(parseWIB(v)), 'tanggal atau jam tidak valid');
const kabarBranch = z.string().trim().regex(KABAR_SLUG, 'slug cabang hanya huruf kecil, angka, dan strip (atau "semua")');
const kabarImage = imageOf('photo', '/uploads/kabar/', '/uploads/kabar/...');

/** Kolom jenis lain tidak divalidasi sama sekali (diabaikan): lihat superRefine & transform di bawah */
const foreign = z.unknown().optional();
/** Nilai kosong (undefined, null, "") = tidak diisi */
const filled = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
/** Terisi: teks tidak kosong, atau tanggal (YAML tanpa tanda kutip dibaca sebagai Date) */
const present = (v: unknown): boolean => v instanceof Date || filled(v);
/** Validasi hanya kolom skema yang terisi; kolom kosong (undefined, null, "") dilewati */
const ownParse = (schema: z.ZodObject, raw: object) => {
  const absent = Object.keys(schema.shape).filter((n) => !present((raw as Record<string, unknown>)[n]));
  return schema.omit(Object.fromEntries(absent.map((n) => [n, true])) as never).safeParse(raw);
};

/** Aturan kolom WAJIB milik tiap jenis (dipakai superRefine & transform) */
const promoFields = z.object({ validFrom: z.union([tipDate, z.literal('')]).nullish(), validUntil: tipDate });
const eventFields = z.object({
  startsAt: kabarStamp,
  endsAt: kabarStamp,
  locationType: z.enum(KABAR_LOCATION_TYPES, { error: `lokasi harus salah satu: ${KABAR_LOCATION_TYPES.join(', ')}` }),
  /** Pengisi acara (opsional): JSON-LD performer & baris di halaman detail */
  performer: optionalText(80),
  linkUrl: optionalHttpsUrl,
});
const venueFields = z.object({ venueName: requiredText(80, 'nama tempat'), venueAddress: requiredText(200, 'alamat tempat') });

/**
 * Frontmatter satu item Kabar / Promo / Acara. Pages CMS menampilkan SEMUA kolom untuk semua jenis dan menyimpan
 * langsung, jadi kolom milik jenis lain DIABAIKAN (tidak divalidasi, dibuang dari hasil), bukan ditolak: menolak
 * berarti build produksi gagal tanpa admin tahu sebabnya. Hanya kolom WAJIB jenis yang dipilih yang diperiksa.
 * Relasi cabang (branches.json) diperiksa scripts/kabar.ts.
 */
export const kabarSchema = z
  .object({
    title: requiredText(80, 'judul'),
    slug: z
      .union([
        z.string().trim().max(80, 'maksimal 80 karakter').regex(KABAR_SLUG, 'slug hanya huruf kecil, angka, dan strip (mis. promo-akhir-tahun)'),
        z.literal(''),
      ])
      .nullish(),
    publishedAt: tipDate,
    kind: z.enum(KABAR_KINDS, { error: `jenis harus salah satu: ${KABAR_KINDS.join(', ')}` }),
    /** "semua" (sendirian) atau satu/lebih slug cabang */
    branches: z.array(kabarBranch).min(1, 'pilih minimal satu cabang, atau "Semua cabang"'),
    summary: requiredText(160, 'ringkasan'),
    image: z.union([kabarImage, z.literal('')]).nullish(),
    imageAlt: optionalText(150),
    waLabel: optionalText(40),
    status: z.enum(KABAR_STATUSES, { error: `status harus ${KABAR_STATUSES.join(' atau ')}` }),
    validFrom: foreign,
    validUntil: foreign,
    startsAt: foreign,
    endsAt: foreign,
    locationType: foreign,
    venueName: foreign,
    venueAddress: foreign,
    performer: foreign,
    linkUrl: foreign,
    body: z.string().nullish(),
  })
  .superRefine((k, ctx) => {
    if (k.status === 'Terbit' && !k.body?.trim()) ctx.addIssue({ code: 'custom', path: ['body'], message: 'isi wajib diisi sebelum diterbitkan' });
    if (filled(k.image) && !k.imageAlt?.trim()) ctx.addIssue({ code: 'custom', path: ['imageAlt'], message: 'deskripsi gambar wajib diisi bila ada gambar' });
    if (k.branches.includes(KABAR_ALL_BRANCHES) && k.branches.length > 1) ctx.addIssue({ code: 'custom', path: ['branches'], message: `"${KABAR_ALL_BRANCHES}" tidak boleh digabung dengan cabang lain` });
    /** Kolom wajib kosong → pesan Indonesia dengan label CMS, HANYA bila Terbit (Draf boleh setengah terisi) */
    const terbit = k.status === 'Terbit';
    const missing = (fields: [name: string, label: string][], untuk: string) => {
      for (const [name, label] of fields) {
        if (terbit && !present((k as Record<string, unknown>)[name])) ctx.addIssue({ code: 'custom', path: [name], message: `${label} wajib diisi untuk ${untuk}` });
      }
    };
    /** Format & batas hanya kolom yang terisi (yang kosong sudah dilaporkan missing bila wajib) */
    const checkFilled = (schema: z.ZodObject) => {
      const r = ownParse(schema, k);
      if (!r.success) for (const i of r.error.issues) ctx.addIssue({ code: 'custom', path: i.path.map(String), message: i.message });
      return r.success ? (r.data as Record<string, string | undefined>) : undefined;
    };
    if (k.kind === 'Promo') {
      missing([['validUntil', 'Berlaku sampai']], 'jenis Promo');
      const p = checkFilled(promoFields);
      if (p?.validFrom && p.validUntil && p.validFrom > p.validUntil) ctx.addIssue({ code: 'custom', path: ['validFrom'], message: 'mulai berlaku tidak boleh sesudah berlaku sampai' });
    }
    if (k.kind === 'Acara') {
      missing([['startsAt', 'Mulai'], ['endsAt', 'Selesai'], ['locationType', 'Lokasi']], 'jenis Acara');
      const e = checkFilled(eventFields);
      if (k.locationType === 'Tempat lain') {
        missing([['venueName', 'Nama tempat'], ['venueAddress', 'Alamat tempat']], 'lokasi Tempat lain');
        checkFilled(venueFields);
      }
      if (e?.startsAt && e.endsAt && parseWIB(e.endsAt) < parseWIB(e.startsAt)) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'selesai tidak boleh sebelum mulai' });
    }
  })
  .transform((k) => {
    // Sudah divalidasi superRefine; hanya kolom milik jenisnya yang dibawa, dalam bentuk hasil parse (sudah di-trim).
    // Draf boleh belum lengkap (tidak pernah diterbitkan), jadi kolom yang kosong tidak dibawa.
    const { validFrom, validUntil, startsAt, endsAt, locationType, venueName, venueAddress, performer, linkUrl, ...common } = k;
    const own = (schema: z.ZodObject, raw: object) => ownParse(schema, raw).data as Record<string, string | undefined>;
    if (k.kind === 'Promo') return { ...common, ...own(promoFields, { validFrom, validUntil }) } as typeof common & { validFrom?: string; validUntil: string };
    if (k.kind === 'Acara') {
      const event = own(eventFields, { startsAt, endsAt, locationType, performer, linkUrl });
      const venue = event.locationType === 'Tempat lain' ? own(venueFields, { venueName, venueAddress }) : undefined;
      return { ...common, ...event, ...venue } as typeof common & {
        startsAt: string;
        endsAt: string;
        locationType: (typeof KABAR_LOCATION_TYPES)[number];
        venueName?: string;
        venueAddress?: string;
        performer?: string;
        linkUrl?: string;
      };
    }
    return common;
  });

export type KabarEntry = z.output<typeof kabarSchema>;

/* ---------- Halaman Layanan (src/content/layanan/*.md: frontmatter + isi tambahan Markdown) ---------- */

/**
 * Frontmatter satu halaman layanan. Slug kosong = nama file (dibuat Pages CMS dari judul saat halaman dibuat). Harga
 * TIDAK diketik di sini: diambil dari item Daftar Harga terkait (pricingItems). Relasi item Daftar Harga & Kartu Layanan,
 * slug unik, dan foto diperiksa scripts/layanan.ts. Draf divalidasi tapi tidak di-build.
 */
export const servicePageSchema = z
  .object({
    title: requiredText(70, 'judul halaman'),
    slug: z
      .union([
        z.string().trim().max(80, 'maksimal 80 karakter').regex(SERVICE_PAGE_SLUG, 'slug hanya huruf kecil, angka, dan strip (mis. potong-rambut-pria)'),
        z.literal(''),
      ])
      .nullish(),
    metaDescription: requiredText(160, 'meta description'),
    /** Nama item Daftar Harga (harga per cabang & "Tersedia di cabang" diambil dari sana) */
    pricingItems: z.array(z.string().trim().min(1)).nullish(),
    /** Catatan harga bila tanpa item Daftar Harga, mis. "Harga menyesuaikan, tanyakan via WhatsApp" */
    priceNote: optionalText(120),
    /** Kartu Layanan di beranda yang diberi link "Selengkapnya" ke halaman ini */
    serviceCard: optionalText(40),
    summary: requiredText(300, 'ringkasan pembuka'),
    /** Cocok untuk: kosong (Draf), atau 2–6 butir */
    suitableFor: z.array(requiredText(140, 'butir cocok untuk')).max(6, 'maksimal 6 butir').nullish(),
    /** Proses / langkah: kosong, atau 2–8 butir */
    steps: z.array(requiredText(160, 'langkah')).max(8, 'maksimal 8 langkah').nullish(),
    duration: optionalText(60),
    photos: z
      .array(z.object({ image: imageOf('photo', '/uploads/layanan/', '/uploads/layanan/...'), alt: requiredText(150, 'deskripsi foto') }))
      .max(6, 'maksimal 6 foto')
      .nullish(),
    faq: z
      .array(z.object({ question: requiredText(120, 'pertanyaan'), answer: requiredText(400, 'jawaban') }))
      .max(5, 'maksimal 5 pertanyaan')
      .nullish(),
    updatedAt: z.union([tipDate, z.literal('')]).nullish(),
    status: z.enum(SERVICE_PAGE_STATUSES, { error: `status harus ${SERVICE_PAGE_STATUSES.join(' atau ')}` }),
    body: z.string().nullish(),
  })
  .superRefine((p, ctx) => {
    const published = p.status === 'Terbit';
    if (published && (p.suitableFor?.length ?? 0) < 2) ctx.addIssue({ code: 'custom', path: ['suitableFor'], message: 'isi minimal 2 butir Cocok untuk sebelum diterbitkan' });
    else if (p.suitableFor?.length === 1) ctx.addIssue({ code: 'custom', path: ['suitableFor'], message: 'isi minimal 2 butir Cocok untuk, atau kosongkan' });
    if (p.steps?.length === 1) ctx.addIssue({ code: 'custom', path: ['steps'], message: 'isi minimal 2 langkah, atau kosongkan' });
  });

export type ServicePageEntry = z.output<typeof servicePageSchema>;

/* ---------- CTA penutup ("Kursimu sudah siap.") ---------- */

export const ctaSchema = z
  .object({
    kicker: requiredText(60, 'kicker'),
    title: requiredText(60, 'judul'),
    description: requiredText(240, 'deskripsi'),
    /** Tombol selalu ke WhatsApp cabang terpilih; hanya labelnya yang bisa diubah */
    ctaLabel: requiredText(40, 'label tombol'),
    /** Kosong = foto cadangan bawaan */
    image: z.union([sectionImage, z.literal('')]).nullish(),
    imageAlt: optionalText(150),
    kickerEn: enText(60),
    titleEn: enText(60),
    descriptionEn: enText(240),
    ctaLabelEn: enText(40),
    imageAltEn: enText(150),
  })
  .superRefine((c, ctx) => {
    if (c.image && !c.imageAlt) ctx.addIssue({ code: 'custom', path: ['imageAlt'], message: 'deskripsi foto wajib diisi bila foto dipilih' });
  });

/* ---------- Template balasan ulasan Google (Pages CMS → Template balasan ulasan) ---------- */

const allowedPlaceholders = REPLY_PLACEHOLDERS.map((p) => `{${p}}`).join(', ');
const replyText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} wajib diisi`)
    .max(max, `maksimal ${max} karakter`)
    .superRefine((v, ctx) => {
      const unknown = findUnknownPlaceholders(v);
      if (unknown.length) ctx.addIssue({ code: 'custom', message: `placeholder ${unknown.map((u) => `{${u}}`).join(', ')} tidak dikenal; yang boleh hanya ${allowedPlaceholders} (huruf kecil)` });
    });
const templateVariants = z.array(replyText(TEMPLATE_MAX_LENGTH, 'variasi balasan')).min(3, 'minimal 3 variasi').max(6, 'maksimal 6 variasi');

export const reviewRepliesSchema = z
  .object({
    templates: z.object({
      bintang5: templateVariants,
      bintang4: templateVariants,
      bintang3: templateVariants,
      bintang12: templateVariants,
      tanpaTeks: templateVariants,
    }),
    keywordRules: z
      .array(z.object({ keyword: z.string().trim().min(1, 'kata kunci wajib diisi').max(40, 'maksimal 40 karakter'), sentence: replyText(SENTENCE_MAX_LENGTH, 'kalimat tambahan') }))
      .max(30, 'maksimal 30 aturan')
      .default([]),
    complaintWords: z.array(z.string().trim().min(1, 'kata keluhan wajib diisi').max(30, 'maksimal 30 karakter')).max(30, 'maksimal 30 kata keluhan').default([]),
  })
  .superRefine((cfg, ctx) => {
    const longest = worstCaseLength(cfg);
    if (longest > REPLY_MAX_LENGTH) {
      ctx.addIssue({ code: 'custom', path: ['templates'], message: `balasan terpanjang setelah placeholder diisi bisa ${longest} karakter, melebihi batas Google ${REPLY_MAX_LENGTH}; pendekkan variasi atau kalimat tambahan` });
    }
  });

export const CONTENT_FILES = {
  'branches.json': z.array(branchSchema).min(1, 'minimal satu cabang'),
  'pricing.json': z.array(pricingItemSchema),
  'barbers.json': z.array(barberSchema),
  'gallery.json': z.array(galleryItemSchema),
  'promos.json': z.array(promoSchema),
  'announcements.json': z.array(announcementSchema),
  'testimonials.json': z.array(testimonialSchema),
  'settings.json': settingsSchema,
  'products.json': z.array(productSchema),
  'hero.json': heroSchema,
  'about.json': aboutSchema,
  'studio.json': studioSchema,
  'cta.json': ctaSchema,
  'partners.json': partnersSchema,
  'shoeCare.json': shoeCareSchema,
  'services.json': z.array(serviceCardSchema),
  'faq.json': faqSchema,
  'videos.json': videosSchema,
  'reviewReplies.json': reviewRepliesSchema,
} as const;

/* ---------- Tipe hasil (dipakai src/lib/content.ts) ---------- */

export type BranchEntry = z.output<typeof branchSchema>;
export type PricingEntry = z.output<typeof pricingItemSchema>;
export type BarberEntry = z.output<typeof barberSchema>;
export type GalleryEntry = z.output<typeof galleryItemSchema>;
export type PromoEntry = z.output<typeof promoSchema>;
export type AnnouncementEntry = z.output<typeof announcementSchema>;
export type TestimonialEntry = z.output<typeof testimonialSchema>;
export type SettingsEntry = z.output<typeof settingsSchema>;
export type OpeningHourEntry = z.output<typeof openingHourSchema>;
export type ProductEntry = z.output<typeof productSchema>;
export type HeroEntry = z.output<typeof heroSchema>;
export type AboutEntry = z.output<typeof aboutSchema>;
export type StudioEntry = z.output<typeof studioSchema>;
export type CtaEntry = z.output<typeof ctaSchema>;
export type PartnersEntry = z.output<typeof partnersSchema>;
export type ShoeCareEntry = z.output<typeof shoeCareSchema>;
export type ServiceCardEntry = z.output<typeof serviceCardSchema>;
export type FaqEntry = z.output<typeof faqSchema>;
export type VideosEntry = z.output<typeof videosSchema>;
export type ReviewRepliesEntry = z.output<typeof reviewRepliesSchema>;

/* ---------- Pemeriksaan lintas file ---------- */

export interface ContentBundle {
  branches: BranchEntry[];
  pricing: PricingEntry[];
  barbers: BarberEntry[];
  gallery: GalleryEntry[];
  promos: PromoEntry[];
  announcements: AnnouncementEntry[];
  testimonials: TestimonialEntry[];
  settings: SettingsEntry;
  products: ProductEntry[];
  hero: HeroEntry;
  about: AboutEntry;
  studio: StudioEntry;
  cta: CtaEntry;
  partners: PartnersEntry;
  shoeCare: ShoeCareEntry;
  services: ServiceCardEntry[];
  faq: FaqEntry;
  videos: VideosEntry;
  reviewReplies: ReviewRepliesEntry;
}

export interface ContentIssue {
  file: string;
  where: string;
  message: string;
}

/** Nomor placeholder yang tidak boleh tayang */
export const PLACEHOLDER_WA = '6281234567890';

const labelOf = (entry: Record<string, unknown>, index: number) => {
  const label = entry.name ?? entry.title ?? entry.message ?? entry.author ?? entry.altText ?? entry.slug;
  return `entri #${index + 1}${label ? ` ("${String(label).slice(0, 40)}")` : ''}`;
};

/** Semua nilai teks di dalam sebuah entri (untuk mencari "contoh", TODO, nomor placeholder) */
function textValues(value: unknown, path: string[] = []): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path: path.join('.'), text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => textValues(v, [...path, String(i + 1)]));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => textValues(v, [...path, k]));
  return [];
}

/**
 * - `errors`: masalah struktural (relasi cabang tidak dikenal, slug ganda). Selalu menggagalkan build.
 * - `launch`: konten tayang yang belum siap (placeholder, "contoh", TODO, cabang aktif tanpa WA/jam buka,
 *   section aktif tanpa isi). Menggagalkan build kecuali CONTENT_CHECK=warn (khusus uji lokal).
 */
export function crossCheck(c: ContentBundle): { errors: ContentIssue[]; launch: ContentIssue[] } {
  const errors: ContentIssue[] = [];
  const launch: ContentIssue[] = [];
  const slugs = c.branches.map((b) => b.slug);
  const known = new Set(slugs);
  const choices = slugs.join(', ');
  const unknown = (slug: string) => `cabang "${slug}" tidak ada di branches.json (pilihan: ${choices})`;

  // Slug unik
  slugs.forEach((slug, i) => {
    if (slugs.indexOf(slug) !== i) errors.push({ file: 'branches.json', where: labelOf(c.branches[i], i), message: `slug "${slug}" dipakai lebih dari satu cabang` });
  });

  // Relasi ke cabang
  c.barbers.forEach((b, i) => {
    if (!known.has(b.branchSlug)) errors.push({ file: 'barbers.json', where: labelOf(b, i), message: unknown(b.branchSlug) });
  });
  c.pricing.forEach((p, i) => {
    (p.branchPrices ?? []).forEach((bp) => {
      if (!known.has(bp.branchSlug)) errors.push({ file: 'pricing.json', where: `${labelOf(p, i)} → harga cabang`, message: unknown(bp.branchSlug) });
    });
    (p.branchSlugs ?? []).forEach((slug) => {
      if (!known.has(slug)) errors.push({ file: 'pricing.json', where: `${labelOf(p, i)} → tersedia di cabang`, message: unknown(slug) });
    });
  });
  // Barber di galeri: harus ada di barbers.json (barber nonaktif tetap diterima, sama dengan penulis Tips & Trik)
  const barberNames = new Set(c.barbers.map((b) => b.name));
  c.gallery.forEach((g, i) => {
    if (g.barber && !barberNames.has(g.barber)) {
      errors.push({ file: 'gallery.json', where: labelOf(g, i), message: `barber "${g.barber}" tidak ada di barbers.json (pilihan: ${[...barberNames].join(', ')})` });
    }
  });
  // Cabang sumber widget halaman /review/ (opsional)
  if (c.settings.reviewWidgetBranch && !known.has(c.settings.reviewWidgetBranch)) {
    errors.push({ file: 'settings.json', where: 'Cabang sumber widget Review', message: unknown(c.settings.reviewWidgetBranch) });
  }
  if (!known.has(c.shoeCare.branchSlug)) errors.push({ file: 'shoeCare.json', where: 'cabang', message: unknown(c.shoeCare.branchSlug) });
  (['promos', 'announcements'] as const).forEach((key) =>
    c[key].forEach((entry, i) =>
      (entry.branchSlugs ?? []).forEach((slug) => {
        if (!known.has(slug)) errors.push({ file: `${key}.json`, where: labelOf(entry, i), message: unknown(slug) });
      }),
    ),
  );

  // ---- Kesiapan launch: hanya konten yang TAYANG ----
  const shown = <T extends { isActive?: boolean | null }>(items: T[]) => items.filter((x) => x.isActive !== false);
  const displayed: { file: string; entries: Record<string, unknown>[] }[] = [
    { file: 'branches.json', entries: c.branches },
    { file: 'pricing.json', entries: shown(c.pricing) },
    { file: 'barbers.json', entries: shown(c.barbers) },
    { file: 'gallery.json', entries: shown(c.gallery) },
    { file: 'promos.json', entries: shown(c.promos) },
    { file: 'announcements.json', entries: shown(c.announcements) },
    { file: 'settings.json', entries: [c.settings as unknown as Record<string, unknown>] },
    ...(c.settings.showTestimonials ? [{ file: 'testimonials.json', entries: shown(c.testimonials) }] : []),
    ...(c.settings.showProducts ? [{ file: 'products.json', entries: shown(c.products) }] : []),
    ...(c.shoeCare.enabled ? [{ file: 'shoeCare.json', entries: [c.shoeCare as unknown as Record<string, unknown>] }] : []),
    ...(c.faq.enabled ? [{ file: 'faq.json', entries: shown(c.faq.items) }] : []),
    ...(c.videos?.enabled ? [{ file: 'videos.json', entries: shown(c.videos.items) }] : []),
  ];

  for (const { file, entries } of displayed) {
    entries.forEach((entry, i) => {
      const where = file === 'settings.json' ? 'pengaturan situs' : labelOf(entry, i);
      for (const { path, text } of textValues(entry)) {
        if (text.includes(PLACEHOLDER_WA)) launch.push({ file, where: `${where} → ${path}`, message: `masih nomor contoh ${PLACEHOLDER_WA}, ganti dengan nomor asli` });
        if (/\bTODO\b/i.test(text)) launch.push({ file, where: `${where} → ${path}`, message: `masih berisi penanda TODO: "${text.slice(0, 60)}"` });
        if (/\bcontoh\b/i.test(text)) launch.push({ file, where: `${where} → ${path}`, message: `masih berisi kata "contoh": "${text.slice(0, 60)}"` });
      }
    });
  }

  c.branches.forEach((b, i) => {
    if (b.status !== 'Aktif') return;
    if (!WA_REGEX.test(b.whatsappNumber)) launch.push({ file: 'branches.json', where: labelOf(b, i), message: 'cabang Aktif wajib punya nomor WhatsApp asli' });
    const openDays = b.openingHours.filter((h) => !h.isClosed && h.openTime && h.closeTime);
    if (openDays.length === 0) launch.push({ file: 'branches.json', where: labelOf(b, i), message: 'cabang Aktif wajib punya jam buka' });
    if (!b.address) launch.push({ file: 'branches.json', where: labelOf(b, i), message: 'cabang Aktif wajib punya alamat' });
    // Harga sama di semua cabang tetap valid; yang ditolak hanya cabang yang kehilangan SEMUA layanan karena "Tersedia di cabang"
    const pricing = shown(c.pricing);
    if (pricing.length > 0 && itemsAt(pricing, b.slug).length === 0) {
      launch.push({ file: 'pricing.json', where: labelOf(b, i), message: `cabang Aktif "${b.name}" tidak punya satu pun layanan di Daftar Harga (cek "Tersedia di cabang")` });
    }
  });

  if (!c.branches.some((b) => b.status === 'Aktif')) {
    launch.push({ file: 'branches.json', where: 'semua cabang', message: 'minimal satu cabang berstatus Aktif agar pengunjung bisa booking' });
  }
  if (c.settings.showTestimonials && shown(c.testimonials).length === 0) {
    launch.push({ file: 'settings.json', where: 'Tampilkan testimoni', message: 'aktif tetapi belum ada ulasan; isi Testimoni dulu atau matikan' });
  }
  if (c.settings.showProducts && shown(c.products).length === 0) {
    launch.push({ file: 'settings.json', where: 'Tampilkan produk', message: 'aktif tetapi belum ada produk; isi Produk dulu atau matikan' });
  }
  if (reviewPageVisible(c.settings) && !reviewWidgetIdOf(c.settings)) {
    launch.push({ file: 'settings.json', where: 'Tampilkan halaman Review', message: 'aktif tetapi ID widget SociableKIT kosong; isi "ID widget Review" atau matikan' });
  }
  // Data demo yang TAYANG: peringatan di staging, menggagalkan build produksi (mode ketat)
  const DEMO = 'data demo masih tayang: hapus atau matikan "Data demo", lalu isi konten asli (lihat panduan admin → Data demo)';
  if (c.faq.enabled) {
    // Nomor = posisi di daftar Tanya-jawab Pages CMS
    c.faq.items.forEach((q, i) => {
      if (q.isActive !== false && !q.answer?.trim()) launch.push({ file: 'faq.json', where: `pertanyaan ${i + 1} "${q.question.slice(0, 50)}"`, message: 'aktif tetapi jawabannya kosong (isi jawaban atau matikan Tampilkan)' });
    });
    if (!shown(c.faq.items).some((q) => q.answer?.trim())) launch.push({ file: 'faq.json', where: 'Tampilkan FAQ', message: 'aktif tetapi belum ada pertanyaan aktif yang berjawaban' });
  }
  if (c.videos?.enabled && shown(c.videos.items).length === 0) {
    launch.push({ file: 'videos.json', where: 'Tampilkan bagian Video', message: 'aktif tetapi belum ada video yang ditampilkan; tambah video atau matikan' });
  }
  if (c.shoeCare.enabled && c.shoeCare.isDemo) launch.push({ file: 'shoeCare.json', where: `Partner Cuci Sepatu "${c.shoeCare.name}"`, message: DEMO });
  if (c.partners.enabled !== false) {
    shown(c.partners.logos ?? []).forEach((l) => {
      if (l.isDemo) launch.push({ file: 'partners.json', where: `logo "${l.name}"`, message: DEMO });
    });
  }
  if (c.shoeCare.enabled) {
    const services = shown(c.shoeCare.services);
    if (services.length === 0) launch.push({ file: 'shoeCare.json', where: 'Tampilkan halaman', message: 'aktif tetapi belum ada layanan yang ditampilkan' });
  }
  const stats = c.settings.stats;
  const missingStat = (show: boolean, value: unknown, label: string) => {
    if (show && (value === null || value === undefined)) launch.push({ file: 'settings.json', where: `statistik ${label}`, message: 'ditampilkan tetapi angkanya kosong' });
  };
  missingStat(stats.showCustomers, stats.customers, 'pelanggan');
  missingStat(stats.showFoundedYear, stats.foundedYear, 'tahun berdiri');
  missingStat(stats.showRating, stats.rating, 'rating');
  missingStat(stats.showReviewCount, stats.reviewCount, 'jumlah ulasan');

  return { errors, launch };
}
