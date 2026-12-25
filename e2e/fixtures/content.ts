/**
 * Data tetap untuk E2E (build `vite build --mode e2e`, lihat .env.e2e), agar perubahan dari Pages CMS
 * (mis. cabang diubah "Segera Dibuka", nomor WhatsApp diganti) tidak membuat tes gagal.
 *
 * Cabang uji ditimpa/ditambahkan ke data asli: dua cabang Aktif di dua kota, buka setiap hari, nomor WhatsApp
 * berbeda. Cabang lain dari CMS dibiarkan apa adanya (relasi barber/harga/promo ke cabang itu tetap valid).
 * Dipakai build (scripts/vite-content-plugin.ts) dan tes (e2e/*.spec.ts) sehingga keduanya membaca data yang sama.
 *
 * Barber diganti seluruhnya dengan dua barber uji di cabang Bogor (satu bernomor WhatsApp sendiri, satu memakai
 * nomor cabang). Fotonya meminjam gambar yang sudah ada di public/uploads (tidak ada file uji yang ikut ter-deploy).
 * Logo Partner diganti 5 partner uji (lihat E2E_PARTNERS). Partner Cuci Sepatu dinyalakan dengan data uji (E2E_SHOE_CARE);
 * file uji yang ikut build E2E (PDF daftar menu, logo hero) ada di e2e/fixtures/public (tidak pernah ke public/).
 * Daftar Harga diganti daftar uji 3 kategori (E2E_PRICING): format "K" & "Start from".
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { EN_FILES, type EnNode } from '../../src/i18n/enContent';
import { copyLeaves } from '../../src/i18n/copy';
import { COPY_OBJECTS } from '../../src/i18n/sources';

type Json = Record<string, unknown>;

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const openEveryDay = DAYS.map((day) => ({ day, openTime: '09:00', closeTime: '21:00', isClosed: false }));

/**
 * Bagian baru halaman cabang (Pages CMS → Cabang): Bogor terisi lengkap, Cibubur sengaja kosong (bagiannya tidak tampil).
 * Ditulis eksplisit agar isian cabang asli di CMS tidak ikut ke build uji.
 */
export const E2E_BRANCH_DETAILS = {
  bogor: {
    description: 'Deskripsi cabang uji Bogor dekat Area Uji Satu.',
    serviceAreas: ['Area Uji Satu', 'Area Uji Dua'],
    directions: 'Patokan uji: seberang taman uji.',
    facilities: ['QRIS', 'Walk-in diterima', 'Parkir motor', 'Tunai'],
    faq: [{ question: 'Pertanyaan cabang uji?', answer: 'Jawaban cabang uji.' }],
  },
  cibubur: { description: '', serviceAreas: [], directions: '', facilities: [], faq: [] },
} as const;

export const E2E_BRANCHES = {
  bogor: {
    slug: 'bogor-bantarjati',
    name: 'Bogor Bantarjati',
    city: 'Bogor',
    province: 'Jawa Barat',
    // Alamat tetap (alamat Acara "Di cabang" & JSON-LD Event di e2e/kabar.spec.ts tidak ikut berubah dari CMS)
    address: 'Jl. Uji Bogor No. 1, Kota Bogor, Jawa Barat 16152',
    whatsappNumber: '6281100000101',
    timezone: 'Asia/Jakarta',
    openingHours: openEveryDay,
    status: 'Aktif',
    order: 10,
    ...E2E_BRANCH_DETAILS.bogor,
  },
  cibubur: {
    slug: 'cibubur',
    name: 'Cibubur',
    city: 'Cibubur',
    province: 'Jawa Barat',
    address: 'Jl. Uji Cibubur No. 2, Kota Depok, Jawa Barat 16454',
    whatsappNumber: '6281100000202',
    timezone: 'Asia/Jakarta',
    openingHours: openEveryDay,
    status: 'Aktif',
    order: 20,
    ...E2E_BRANCH_DETAILS.cibubur,
  },
} as const;

export const E2E_BARBERS = [
  {
    name: 'Barber Uji Satu',
    role: 'Hairstylist',
    branchSlug: 'bogor-bantarjati',
    whatsappNumber: '6281100000303',
    specialty: 'Fade uji, Crop uji',
    bio: 'Bio singkat barber uji satu.',
    experience: '8 tahun uji',
    order: 10,
    isActive: true,
  },
  { name: 'Barber Uji Dua', role: 'Hairstylist', branchSlug: 'bogor-bantarjati', whatsappNumber: '', order: 20, isActive: true },
] as const;

/** Gambar .webp pertama yang ada di public/uploads (utamakan foto barber) */
function existingPhoto(): string {
  const uploads = path.resolve('public', 'uploads');
  for (const dir of ['barbers', 'gallery', 'branches', 'about', 'hero', 'cta']) {
    const abs = path.join(uploads, dir);
    if (!existsSync(abs)) continue;
    const file = readdirSync(abs).find((f) => /\.webp$/i.test(f) && !/-\d+\.webp$/i.test(f));
    if (file) return `/uploads/${dir}/${file}`;
  }
  throw new Error('E2E: tidak ada gambar .webp di public/uploads untuk foto barber uji');
}

/**
 * Pita logo partner: 5 partner uji (nama fiktif). 3 memakai logo situs yang sudah ada (latar transparan),
 * 2 tanpa logo (nama tampil sebagai teks). Satu berlink https.
 */
export const E2E_PARTNERS = [
  { name: 'Partner Uji Satu', withLogo: true, url: 'https://example.com/partner-satu' },
  { name: 'Partner Uji Dua', withLogo: false, url: '' },
  { name: 'Partner Uji Tiga', withLogo: true, url: '' },
  { name: 'Partner Uji Empat', withLogo: false, url: '' },
  { name: 'Partner Uji Lima', withLogo: true, url: '' },
] as const;
export const E2E_PARTNER_LABEL = 'Partner & Kolaborasi';

/** Logo .webp/.png yang sudah ada di public/uploads/site (logo situs) */
function existingLogo(): string {
  const dir = path.resolve('public', 'uploads', 'site');
  const file = existsSync(dir) ? readdirSync(dir).find((f) => /\.(webp|png)$/i.test(f)) : undefined;
  if (!file) throw new Error('E2E: tidak ada logo di public/uploads/site untuk logo partner uji');
  return `/uploads/site/${file}`;
}

/**
 * Partner Cuci Sepatu uji (nama fiktif) di cabang Bogor, nomor WhatsApp partner sendiri. 5 layanan berharga (termasuk
 * rentang yang ditulis "70-120k" → tampil "70–120K"). Daftar menu: PDF uji (e2e/fixtures/public, hanya disalin ke dist/
 * build E2E) DAN link; PDF harus menang.
 */
export const E2E_SHOE_CARE = {
  name: 'Cuci Sepatu Uji',
  branchSlug: 'bogor-bantarjati',
  whatsappNumber: '6281100000505',
  services: [
    { name: 'Deep Clean Uji', description: 'Pembersihan menyeluruh bagian luar dan dalam.', price: '45K', shownPrice: '45K', estimate: '±2 hari', icon: 'wash' },
    { name: 'Unyellowing Uji', description: 'Mengurangi warna kuning pada sol.', price: '50K', shownPrice: '50K', estimate: '' },
    { name: 'Suede Uji', description: 'Perawatan bahan suede yang kusam agar terlihat seperti baru lagi.', price: '50K', shownPrice: '50K', estimate: '' },
    { name: 'Kids Uji', description: 'Sepatu anak.', price: '30K', shownPrice: '30K', estimate: '' },
    { name: 'Gunung Uji', description: 'Sepatu gunung, harga menyesuaikan ukuran.', price: '70-120k', shownPrice: '70–120K', estimate: '' },
  ],
  menuFile: '/uploads/shoe-care/daftar-menu-uji.pdf',
  heroLogo: '/uploads/shoe-care/logo-hero-uji.svg',
  heroKicker: 'Partner Cuci Sepatu Uji',
  aboutLogo: '/uploads/shoe-care/logo-about-uji.svg',
  menuUrl: 'https://drive.google.com/file/d/uji-daftar-menu/view',
} as const;

/**
 * Halaman Review uji (widget SociableKIT di-stub e2e dengan page.route; tidak pernah ke jaringan asli). Tiga keadaan:
 * build bawaan = toggle MATI; varian "uniform" = aktif + ID widget + cabang sumber; varian "review-kosong" = aktif, ID kosong.
 * ID di sini hanya data uji, bukan ID widget asli.
 */
export const E2E_REVIEW = {
  widgetId: '31415926',
  branchSlug: 'cibubur',
  googleUrl: 'https://www.google.com/maps/place/e2e-ulasan-uji',
  scriptUrl: 'https://widgets.sociablekit.com/google-reviews/widget.js',
};
function reviewPageSettings(variant?: string): Json {
  if (variant === 'uniform' || variant === 'testimoni') return { showReviewPage: true, reviewWidgetId: E2E_REVIEW.widgetId, reviewWidgetBranch: E2E_REVIEW.branchSlug };
  if (variant === 'review-kosong') return { showReviewPage: true, reviewWidgetId: '', reviewWidgetBranch: '' };
  return { showReviewPage: false, reviewWidgetId: '', reviewWidgetBranch: '' };
}

/**
 * Testimoni uji (data uji, BUKAN ulasan asli). Hanya varian "testimoni" (halaman /review/ aktif + ID widget → tombol ke
 * /review/) dan "review-kosong" (ID kosong → tombol ke link Google) menyalakan section Testimoni; varian lain tidak.
 * Urutan di berkas sengaja diacak; yang tampil = 5 aktif pertama menurut Urutan (E2E_TESTIMONIALS.shown).
 */
const testimonial = (author: string, rating: number, order: number, isActive = true) => ({ author, rating, text: `Ulasan uji dari ${author}. Teks ini hanya data uji e2e.`, source: 'Google', order, isActive });
export const E2E_TESTIMONIALS = {
  shown: ['Pengulas Uji Satu', 'Pengulas Uji Dua', 'Pengulas Uji Tiga', 'Pengulas Uji Empat', 'Pengulas Uji Lima'],
  /** Aktif tetapi di luar 5 pertama */
  overflow: ['Pengulas Uji Enam', 'Pengulas Uji Tujuh'],
  /** Urutan terkecil tetapi dimatikan */
  inactive: 'Pengulas Uji Nonaktif',
};
const testimonialsFixture = (): Json[] => [
  testimonial('Pengulas Uji Tujuh', 5, 70),
  testimonial('Pengulas Uji Dua', 4, 20),
  testimonial('Pengulas Uji Satu', 5, 10),
  testimonial('Pengulas Uji Enam', 3, 60),
  testimonial('Pengulas Uji Empat', 5, 40),
  testimonial('Pengulas Uji Nonaktif', 5, 5, false),
  testimonial('Pengulas Uji Tiga', 3, 30),
  testimonial('Pengulas Uji Lima', 4, 50),
];
const showsTestimonials = (variant?: string) => variant === 'testimoni' || variant === 'review-kosong';

/** Cuci Sepatu uji. variant "uniform": tanpa Logo hero (judul hero = nama partner sebagai teks) */
function shoeCareFixture(variant?: string): Json {
  const photo = existingPhoto();
  return {
    enabled: true,
    showTeaser: true,
    branchSlug: E2E_SHOE_CARE.branchSlug,
    name: E2E_SHOE_CARE.name,
    // Teks kecil hero: kustom (bawaan) / dikosongkan (uniform → kicker tidak tampil)
    heroKicker: variant === 'uniform' ? '' : E2E_SHOE_CARE.heroKicker,
    // Logo kecil: folder media shoe-care (sama dengan form CMS) → logo uji SVG putih di e2e/fixtures/public
    logo: E2E_SHOE_CARE.heroLogo,
    // Logo hero uji (SVG putih 1200 × 240) di e2e/fixtures/public: hanya disalin ke dist/ build E2E
    heroLogo: variant === 'uniform' ? '' : E2E_SHOE_CARE.heroLogo,
    tagline: 'Tagline uji cuci sepatu.',
    description: 'Deskripsi uji layanan cuci sepatu partner.',
    heroImage: '',
    aboutTitle: 'Tentang partner uji',
    aboutParagraphs: ['Paragraf About Us uji pertama.', 'Paragraf About Us uji kedua.'],
    // About Us: foto berbingkai (bawaan) / logo SVG transparan tanpa bingkai (uniform)
    aboutImage: variant === 'uniform' ? E2E_SHOE_CARE.aboutLogo : photo,
    aboutImageAlt: variant === 'uniform' ? 'Logo About Us uji' : 'Foto About Us uji',
    aboutImagePlain: variant === 'uniform',
    menuFile: E2E_SHOE_CARE.menuFile,
    menuUrl: E2E_SHOE_CARE.menuUrl,
    advantages: [
      { title: 'Keunggulan uji satu', description: 'Deskripsi keunggulan satu.', icon: 'check' },
      { title: 'Keunggulan uji dua', description: 'Deskripsi keunggulan dua.', icon: 'clock' },
      { title: 'Keunggulan uji tiga', description: 'Deskripsi keunggulan tiga.', icon: 'wash' },
    ],
    services: E2E_SHOE_CARE.services.map(({ shownPrice: _shown, ...s }, i) => ({ ...s, isActive: true, order: (i + 1) * 10 })),
    photos: [
      { image: photo, alt: 'Foto hasil uji satu' },
      { image: photo, alt: 'Foto hasil uji dua' },
    ],
    notes: ['Catatan uji pertama.', 'Catatan uji kedua.'],
    whatsappNumber: E2E_SHOE_CARE.whatsappNumber,
    messageTemplate: 'Halo {partner}, saya mau pesan {service} di Cutless Hair Studio cabang {branch}. (via website Cutless)',
  };
}

/**
 * Daftar Harga uji: 3 kategori aktif (urutan tampil), item lama nonaktif. Harga per cabang (build E2E bawaan):
 * Black Grooming Uji berharga lain di Cibubur, Hanya Bogor Uji hanya tersedia di Bogor → pemilih cabang tampil.
 * Varian "uniform" (E2E_VARIANT=uniform, .env.e2e-uniform): daftar yang sama tanpa harga per cabang & "Tersedia di
 * cabang" → semua cabang sama, pemilih tersembunyi. Varian ini juga: Cuci Sepatu tanpa Logo hero (judul = teks), teks
 * kecil hero dikosongkan, dan About Us berisi logo SVG tanpa bingkai.
 */
export const E2E_CIBUBUR_PRICE = { name: 'Black Grooming Uji', price: 185000, shown: '185K', base: '175K' } as const;
export const E2E_BOGOR_ONLY = 'Hanya Bogor Uji';
export const E2E_PRICING = [
  { name: 'White Grooming Uji', category: 'Haircut', description: 'Haircut + Hair Wash', price: 100000, priceFrom: false },
  { name: 'Black Grooming Uji', category: 'Haircut', price: 175000, priceFrom: false, branchPrices: [{ branchSlug: 'cibubur', price: E2E_CIBUBUR_PRICE.price }] },
  { name: E2E_BOGOR_ONLY, category: 'Haircut', price: 120000, priceFrom: false, branchSlugs: ['bogor-bantarjati'] },
  { name: 'Coloring Fashion Uji', category: 'Special Treatment', description: 'Fashion / trend hair coloring', price: 400000, priceFrom: true },
  { name: 'Dreadlock Uji', category: 'Special Treatment', price: 1500000, priceFrom: true },
  { name: 'Woman Haircut Uji', category: 'Woman Haircut & Treatment', description: 'Haircut + Hair Wash', price: 150000, priceFrom: false },
  { name: 'Item Lama Uji', category: 'Coloring', price: 450000, priceFrom: false, isActive: false },
] as const;

/** branches.json asli → cabang uji menimpa cabang dengan slug sama (field lain, mis. alamat & foto, tetap), sisanya utuh */
function fixtureBranches(real: unknown): Json[] {
  // Hanya cabang uji: cabang yang ditambah admin di CMS tidak ikut. Field tampilan lain (alamat, foto, peta) boleh
  // dari cabang asli dengan slug sama; tes tidak memeriksa isinya.
  const list = Array.isArray(real) ? (real as Json[]) : [];
  return (Object.values(E2E_BRANCHES) as unknown as Json[]).map((f) => ({ ...(list.find((b) => b.slug === f.slug) ?? {}), ...f }));
}

/**
 * Produk uji (katalog /produk/, pesan lewat WhatsApp). Tampilkan Produk: mati di build bawaan (/produk → 301 ke beranda,
 * tidak di sitemap), aktif di varian uniform (/produk/ tampil & masuk sitemap).
 */
export const E2E_PRODUCTS = [
  { name: 'Pomade Uji', category: 'Pomade', price: 85000, size: '100 gr', description: 'Pomade uji untuk tes.' },
  { name: 'Hair Clay Uji', category: 'Hair Clay', price: 95000, size: '80 gr', description: 'Hair clay uji untuk tes.' },
] as const;

/**
 * FAQ uji: aktif di build bawaan (2 item tampil; 1 nonaktif & 1 aktif tanpa jawaban harus tersembunyi), mati di varian
 * uniform (bagian & JSON-LD FAQPage tidak ada).
 */
export const E2E_FAQ = {
  title: 'FAQ Uji',
  shown: [
    { question: 'Pertanyaan uji satu?', answer: 'Jawaban uji satu.' },
    { question: 'Pertanyaan uji dua?', answer: 'Jawaban uji dua.' },
  ],
  hidden: ['Pertanyaan nonaktif uji?', 'Pertanyaan tanpa jawaban uji?'],
} as const;

/**
 * Video uji: aktif di build bawaan (2 tampil, urut "Urutan"; link m./tanpa www./reels/?igsh=... dirapikan; 1 nonaktif
 * tersembunyi), mati di varian uniform (bagian tidak ada).
 */
export const E2E_VIDEOS = {
  title: 'Video Uji',
  shown: [
    { url: 'https://www.instagram.com/reel/UjiReelSatu/', caption: 'Video uji satu' },
    { url: 'https://www.instagram.com/p/UjiPostDua/', caption: 'Video uji dua' },
  ],
  hidden: 'Video nonaktif uji',
} as const;

/** Nama usaha (Pages CMS → Pengaturan Situs → Nama usaha) */
export const E2E_SITE_NAME = 'Cutless Hair Studio';

/** Kartu Layanan uji (kategori sama dengan Daftar Harga uji → tombol "Lihat harga") */
const E2E_SERVICES = [
  { name: 'Haircut', description: 'Potong rambut uji.', icon: 'scissors', pricingCategory: 'Haircut' },
  { name: 'Coloring', description: 'Pewarnaan rambut uji.', icon: 'color', pricingCategory: 'Special Treatment' },
  { name: 'Woman Haircut', description: 'Potong rambut wanita uji.', icon: 'scissors', pricingCategory: 'Woman Haircut & Treatment' },
];

/**
 * Foto galeri uji (alt "Foto galeri uji N" menurut urutan): 1 nama gaya + barber; 2 nama gaya saja; 3 nama gaya sangat panjang
 * + barber (uji ellipsis); 4 tanpa nama gaya (label = gaya rambut "Fade") & tanpa barber. Nama barber = E2E_BARBERS.
 */
export const E2E_GALLERY = [
  { caption: 'Mullet Uji', barber: 'Barber Uji Satu', styleCategory: 'Crop' },
  { caption: 'Fade Uji', styleCategory: 'Fade' },
  { caption: 'Nama gaya uji yang sengaja dibuat sangat panjang sekali agar harus dipotong dengan ellipsis oleh kartu', barber: 'Barber Uji Dua', styleCategory: 'Lainnya' },
  { styleCategory: 'Fade' },
] as const;

/**
 * Foto galeri uji dengan showLabel: false (tulisan gaya/barber dianggap sudah ada di gambar), ditambahkan SESUDAH
 * E2E_GALLERY: [0] punya nama gaya + barber (nama aksesibel "<gaya> by <barber>"), [1] tanpa keduanya (nama aksesibel =
 * deskripsi foto "Foto galeri uji 6").
 */
export const E2E_GALLERY_NO_LABEL = [
  { caption: 'Tulisan Dalam Gambar Uji', barber: 'Barber Uji Satu', styleCategory: 'Crop' },
  { styleCategory: 'Fade' },
] as const;

/** Pengumuman uji (varian uniform): khusus Cibubur lebih dulu, lalu untuk semua cabang */
export const E2E_ANNOUNCEMENTS = [
  { message: 'Pengumuman uji khusus Cibubur.', type: 'Info', branchSlugs: ['cibubur'] },
  { message: 'Pengumuman uji untuk semua cabang.', type: 'Info' },
] as const;

/** Label tombol utama hero (Pages CMS → Hero bisa mengubahnya kapan saja) */
export const E2E_HERO_CTA = 'Booking Hero Uji';

/** Sampul uji (e2e/fixtures/public, hanya disalin ke dist/ build E2E) */
export const E2E_TIP_COVER = '/uploads/tips/sampul-uji.webp';

/**
 * Artikel Tips & Trik uji (src/content/tips/*.md diganti seluruhnya saat build E2E): 15 artikel Terbit (lebih dari
 * 12 → paginasi /tips/halaman/2/; 13 di kategori Grooming → /tips/kategori/grooming/halaman/2/) + 1 Draf yang tidak
 * boleh tampil (kategori Produk: tanpa artikel Terbit → tanpa halaman kategori). Tampil hanya di varian uniform
 * (Tampilkan Tips & Trik aktif); build bawaan: mati → /tips/ 301 ke beranda.
 * - `withToc`: 3 subjudul H2 (daftar isi), penulis Barber Uji Satu, layanan Haircut, gambar di isi artikel,
 *   Poin penting & FAQ artikel
 * - `noToc`: 2 subjudul (tanpa daftar isi), tanpa penulis, tanpa Poin penting & FAQ
 */
export const E2E_TIPS = {
  withToc: {
    slug: 'cara-uji-merawat-rambut',
    title: 'Cara Uji Merawat Rambut',
    summary: 'Ringkasan uji artikel dengan daftar isi.',
    category: 'Hair Care',
    author: 'Barber Uji Satu',
    headings: ['Langkah uji pertama', 'Langkah uji kedua', 'Langkah uji ketiga'],
    service: 'Haircut',
    keyPoints: ['Poin uji pertama.', 'Poin uji kedua.'],
    faq: [
      { question: 'Pertanyaan artikel uji satu?', answer: 'Jawaban artikel uji satu.' },
      { question: 'Pertanyaan artikel uji dua?', answer: 'Jawaban artikel uji dua.' },
    ],
  },
  noToc: { slug: 'gaya-uji-tanpa-daftar-isi', title: 'Gaya Uji Tanpa Daftar Isi', summary: 'Ringkasan uji artikel tanpa daftar isi.', category: 'Hair Style' },
  draft: { slug: 'draf-uji-tidak-tampil', title: 'Draf Uji Tidak Tampil' },
  /** Artikel Terbit seluruhnya (withToc + noToc + 13 artikel "Grooming") */
  publishedCount: 15,
  groomingCount: 13,
} as const;

const tipFile = (fm: Record<string, unknown>, body: string) => ({
  file: `${fm.slug as string}.md`,
  source: `---\n${Object.entries(fm)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? `\n${v.map((x) => `  - ${JSON.stringify(x)}`).join('\n')}` : JSON.stringify(v)}`)
    .join('\n')}\n---\n${body}`,
});

export function e2eTipFiles(): { file: string; source: string }[] {
  const t = E2E_TIPS;
  const base = { cover: E2E_TIP_COVER, coverAlt: 'Foto sampul uji', status: 'Terbit' };
  const words = (n: number) => Array.from({ length: n }, (_, i) => `kata${i}`).join(' ');
  return [
    tipFile(
      { ...base, slug: t.withToc.slug, title: t.withToc.title, summary: t.withToc.summary, category: t.withToc.category, author: t.withToc.author, publishedAt: '2026-10-20', updatedAt: '2026-10-25', services: [t.withToc.service], keyPoints: [...t.withToc.keyPoints], faq: t.withToc.faq.map((q) => ({ ...q })) },
      // ±600 kata → 3 menit baca
      `Paragraf pembuka uji yang langsung menjawab. ${words(600)}\n\n${t.withToc.headings.map((h) => `## ${h}\n\nIsi ${h.toLowerCase()}.`).join('\n\n')}\n\n![Gambar isi uji](${E2E_TIP_COVER})\n\n<script>window.__tipXss = true</script>\n`,
    ),
    tipFile(
      { ...base, slug: t.noToc.slug, title: t.noToc.title, summary: t.noToc.summary, category: t.noToc.category, publishedAt: '2026-10-21' },
      `Paragraf pembuka uji.\n\n## Subjudul uji satu\n\nIsi satu.\n\n## Subjudul uji dua\n\nIsi dua.\n`,
    ),
    ...Array.from({ length: t.groomingCount }, (_, i) =>
      tipFile(
        { ...base, slug: `grooming-uji-${i + 1}`, title: `Grooming Uji ${i + 1}`, summary: `Ringkasan grooming uji ${i + 1}.`, category: 'Grooming', publishedAt: `2026-09-${String(i + 1).padStart(2, '0')}` },
        `Isi grooming uji ${i + 1}.\n`,
      ),
    ),
    tipFile({ ...base, slug: t.draft.slug, title: t.draft.title, summary: 'Draf uji.', category: 'Produk', publishedAt: '2026-10-28', status: 'Draf' }, 'Belum selesai.\n'),
  ];
}

/** Foto halaman layanan uji (e2e/fixtures/public, hanya disalin ke dist/ build E2E) */
export const E2E_SERVICE_PHOTO = '/uploads/layanan/foto-uji.webp';

/**
 * Halaman Layanan uji (src/content/layanan/*.md diganti seluruhnya saat build E2E). Tampil hanya di varian uniform
 * (Tampilkan halaman layanan aktif); build bawaan: mati → /layanan/ 301 ke beranda.
 * - `haircut`: 2 item Daftar Harga (Haircut), Kartu Layanan "Haircut", lengkap (cocok untuk, proses, durasi, foto, isi,
 *   FAQ, Tanggal diperbarui)
 * - `coloring`: 1 item (Special Treatment), tanpa FAQ & foto
 * - `kids`: tanpa item Daftar Harga, catatan harga → grup "Layanan lainnya", tersedia di semua cabang
 * - `draft`: Draf, tidak boleh tampil
 */
export const E2E_SERVICE_PAGES = {
  haircut: {
    slug: 'haircut-uji',
    title: 'Haircut Uji',
    metaDescription: 'Meta description haircut uji.',
    summary: 'Ringkasan pembuka haircut uji yang langsung menjawab.',
    pricingItems: ['White Grooming Uji', 'Black Grooming Uji'],
    serviceCard: 'Haircut',
    suitableFor: ['Cocok uji satu', 'Cocok uji dua'],
    steps: ['Langkah uji satu', 'Langkah uji dua', 'Langkah uji tiga'],
    duration: '±45 menit uji',
    faq: [
      { question: 'Pertanyaan layanan uji satu?', answer: 'Jawaban layanan uji satu.' },
      { question: 'Pertanyaan layanan uji dua?', answer: 'Jawaban layanan uji dua.' },
    ],
    updatedAt: '2026-10-26',
    heading: 'Subjudul isi uji',
  },
  coloring: { slug: 'coloring-uji', title: 'Coloring Uji', metaDescription: 'Meta coloring uji.', summary: 'Ringkasan coloring uji.', pricingItems: ['Coloring Fashion Uji'] },
  kids: { slug: 'anak-uji', title: 'Potong Anak Uji', metaDescription: 'Meta anak uji.', summary: 'Ringkasan anak uji.', priceNote: 'Harga menyesuaikan uji.' },
  draft: { slug: 'draf-layanan-uji', title: 'Draf Layanan Uji' },
} as const;

export function e2eServicePageFiles(): { file: string; source: string }[] {
  const { haircut, coloring, kids, draft } = E2E_SERVICE_PAGES;
  const twoPoints = ['Butir uji satu', 'Butir uji dua'];
  return [
    tipFile(
      {
        slug: haircut.slug,
        title: haircut.title,
        metaDescription: haircut.metaDescription,
        summary: haircut.summary,
        pricingItems: [...haircut.pricingItems],
        serviceCard: haircut.serviceCard,
        suitableFor: [...haircut.suitableFor],
        steps: [...haircut.steps],
        duration: haircut.duration,
        photos: [{ image: E2E_SERVICE_PHOTO, alt: 'Foto layanan uji' }],
        faq: haircut.faq.map((q) => ({ ...q })),
        updatedAt: haircut.updatedAt,
        status: 'Terbit',
      },
      `## ${haircut.heading}

Isi tambahan uji.

<script>window.__serviceXss = true</script>
`,
    ),
    tipFile({ slug: coloring.slug, title: coloring.title, metaDescription: coloring.metaDescription, summary: coloring.summary, pricingItems: [...coloring.pricingItems], suitableFor: twoPoints, status: 'Terbit' }, ''),
    tipFile({ slug: kids.slug, title: kids.title, metaDescription: kids.metaDescription, summary: kids.summary, priceNote: kids.priceNote, suitableFor: twoPoints, status: 'Terbit' }, ''),
    tipFile({ slug: draft.slug, title: draft.title, metaDescription: 'Meta draf.', summary: 'Draf uji.', pricingItems: ['Woman Haircut Uji'], status: 'Draf' }, ''),
  ];
}

/** Daftar Harga tanpa harga per cabang & "Tersedia di cabang" (varian uniform) */
const uniformPricing = () => E2E_PRICING.map(({ branchPrices: _bp, branchSlugs: _bs, ...p }: Json) => p);

/**
 * Template balasan ulasan uji (menggantikan src/content/reviewReplies.json di build E2E). Tetap, jadi e2e/review-replies.spec.ts
 * tidak bergantung pada isi CMS: pemilik bebas mengosongkan kata keluhan atau mengubah template. "Contoh Dua" (bintang 5,
 * "Bagus, tapi antrinya lama sekali.") harus masuk antrean karena kata keluhan "antri"/"lama".
 */
export const E2E_REVIEW_REPLIES = {
  templates: {
    bintang5: ['{salam_waktu} kak {nama}, terima kasih di Cutless {cabang}.', 'Uji B5 dua {nama}', 'Uji B5 tiga {nama}'],
    bintang4: ['Uji B4 satu {nama}', 'Uji B4 dua {nama}', 'Uji B4 tiga {nama}'],
    bintang3: ['Uji B3 satu {nama}', 'Uji B3 dua {nama}', 'Uji B3 tiga {nama}'],
    bintang12: ['Uji B12 satu {nama}', 'Uji B12 dua {nama}', 'Uji B12 tiga {nama}'],
    tanpaTeks: ['Uji TT satu {nama}', 'Uji TT dua {nama}', 'Uji TT tiga {nama}'],
  },
  keywordRules: [{ keyword: 'fade', sentence: 'Senang fade-nya cocok.' }],
  complaintWords: ['antri', 'lama', 'kecewa'],
};

/** Terapkan data uji pada isi satu file src/content/<file>. variant "uniform" = Daftar Harga sama di semua cabang */
function applyBaseFixtures(file: string, data: unknown, variant?: string): unknown {
  if (file === 'branches.json') return fixtureBranches(data);
  if (file === 'reviewReplies.json') return structuredClone(E2E_REVIEW_REPLIES);
  if (file === 'barbers.json') return E2E_BARBERS.map((b) => ({ ...b, photo: existingPhoto() }));
  if (file === 'shoeCare.json') return shoeCareFixture(variant);
  if (file === 'faq.json') {
    return {
      enabled: variant !== 'uniform',
      kicker: 'FAQ',
      title: E2E_FAQ.title,
      items: [
        { ...E2E_FAQ.shown[1], isActive: true, order: 20 },
        { ...E2E_FAQ.shown[0], isActive: true, order: 10 },
        { question: E2E_FAQ.hidden[0], answer: 'Tidak boleh tampil.', isActive: false, order: 30 },
        { question: E2E_FAQ.hidden[1], isActive: true, order: 40 },
      ],
    };
  }
  if (file === 'videos.json') {
    return {
      enabled: variant !== 'uniform',
      kicker: 'Video',
      title: E2E_VIDEOS.title,
      items: [
        { url: 'https://m.instagram.com/p/UjiPostDua?igsh=uji123', image: existingPhoto(), caption: E2E_VIDEOS.shown[1].caption, isActive: true, order: 20 },
        { url: 'https://instagram.com/reels/UjiReelSatu/', image: existingPhoto(), caption: E2E_VIDEOS.shown[0].caption, isActive: true, order: 10 },
        { url: 'https://www.instagram.com/reel/UjiNonaktif/', image: existingPhoto(), caption: E2E_VIDEOS.hidden, isActive: false, order: 30 },
      ],
    };
  }
  if (file === 'testimonials.json' && showsTestimonials(variant)) return testimonialsFixture();
  if (file === 'hero.json') return { ...(data as Json), primaryCtaLabel: E2E_HERO_CTA };
  if (file === 'settings.json') {
    // Toggle & nama usaha tetap (tata letak beranda & selector tidak ikut berubah saat admin mengubahnya di CMS)
    return { ...(data as Json), siteName: E2E_SITE_NAME, showProducts: variant === 'uniform', showTips: variant === 'uniform', showServicePages: variant === 'uniform', showKabar: variant === 'uniform', showKabarBanner: variant === 'uniform', showKabarPromoPanel: variant === 'uniform', showTestimonials: showsTestimonials(variant), showEnglish: false, showBeforeAfter: false, enablePreloader: true, preloaderVideo: '', reviewReplyMode: variant === 'uniform' ? 'Mati' : 'Aktif', bookingBot: { enabled: variant !== 'uniform', ...E2E_BOT }, ...reviewPageSettings(variant), stats: { ...((data as Json).stats as Json), reviewsUrl: E2E_REVIEW.googleUrl, ...(showsTestimonials(variant) ? { showRating: false, showReviewCount: false } : {}) } };
  }
  // Promo bertanggal (tampil/tidak tergantung jam) → tidak ada di build uji. Pengumuman tanpa tanggal hanya di varian
  // uniform (e2e/announcement.spec.ts); build bawaan tanpa bar pengumuman.
  if (file === 'promos.json') return [];
  if (file === 'announcements.json') return variant === 'uniform' ? E2E_ANNOUNCEMENTS.map((a) => ({ ...a, isActive: true })) : [];
  if (file === 'gallery.json') return [...E2E_GALLERY.map((g) => ({ ...g, showLabel: true })), ...E2E_GALLERY_NO_LABEL.map((g) => ({ ...g, showLabel: false }))].map((g, i) => ({ image: existingPhoto(), altText: `Foto galeri uji ${i + 1}`, ...g, focalPoint: 'atas', showInMarquee: true, isActive: true, order: (i + 1) * 10 }));
  if (file === 'services.json') return E2E_SERVICES.map((c, i) => ({ ...c, isActive: true, order: (i + 1) * 10 }));
  if (file === 'products.json') return E2E_PRODUCTS.map((p, i) => ({ ...p, image: existingPhoto(), inStock: true, isActive: true, order: (i + 1) * 10 }));
  if (file === 'pricing.json') return (variant === 'uniform' ? uniformPricing() : [...E2E_PRICING]).map((p, i) => ({ isActive: true, ...p, order: (i + 1) * 10 }));
  if (file === 'partners.json') {
    return {
      enabled: true,
      label: E2E_PARTNER_LABEL,
      logos: E2E_PARTNERS.map((p, i) => ({ name: p.name, logo: p.withLogo ? existingLogo() : '', url: p.url, isActive: true, order: (i + 1) * 10 })),
    };
  }
  return data;
}

/** Gambar kabar uji (e2e/fixtures/public, hanya disalin ke dist/ build E2E) */
export const E2E_KABAR_IMAGE = '/uploads/kabar/gambar-uji.webp';
/** Poster tegak 4:5 (800 × 1000): pita magenta di tepi atas, cyan di tepi bawah (terlihat hanya bila gambar tidak dipotong) */
export const E2E_KABAR_POSTER = '/uploads/kabar/poster-tegak-uji.webp';

/**
 * Kabar, Promo & Acara uji (src/content/kabar/*.md diganti seluruhnya saat build E2E). Tampil hanya di varian uniform
 * (Tampilkan Kabar & Tampilkan banner aktif); build bawaan: mati → /kabar/ 301 ke beranda. Tanggal tetap:
 * 2020 = sudah berakhir, 2099 = aktif / akan datang (tidak pernah relatif terhadap hari ini).
 * - `promoCibubur`: berlangsung, hanya Cibubur (satu tombol WhatsApp ke nomor Cibubur)
 * - `promoCibubur`: dengan poster TEGAK 4:5 (E2E_KABAR_POSTER); `promoCibubur2`: foto MENDATAR 16:9 (E2E_KABAR_IMAGE); `promoDua`: berlangsung, Bogor + Cibubur (dua tombol)
 * - `promoCibubur2` (sampai 2099-02-28, hanya Cibubur) & `promoSemua` (sampai 2099-03-31, semua cabang, teks tombol "Klaim Promo Uji"):
 *   berlangsung; bersama promoDua & promoCibubur ada 5 promo berlangsung dengan promoLima (panel beranda memuat maks. 5 slide; HTML statis memuat 5 pertama,
 *   termasuk kartu khusus Cibubur untuk menguji saringan pra-paint). Jam browser 1 April 2099 → sisa 3 (Dua, AkanDatang yang baru
 *   mulai, Cibubur); 1 Juli 2099 → 2 (AkanDatang, Cibubur)
 * - `promoLima`: semua cabang, sampai 2099-01-15 (sudah lewat di jam uji April/Juli 2099, jadi jumlah di tes jam itu tidak berubah).
 *   Ia membuat tanpa cabang & Cibubur tepat 5 slide (batas panel = carousel 5 slide); Bogor 3 slide. Kasus > 5 diuji di unit.
 * - `promoAkanDatang`: semua cabang, mulai 2099-01-01 ("Mulai …")
 * - `acaraCabang`: Di cabang Bogor, 20 Desember 2099 (acara terdekat → urutan pertama & banner beranda)
 * - `acaraTempatLain`: Tempat lain, semua cabang (pemilih cabang), pengisi acara (performer), tautan pendaftaran https
 * - `promoLewat` (semua cabang) & `acaraLewat` (Bogor): berakhir 2020
 * - `kabar` (tanpa gambar) & `kabarGambar` (gambar + alt): jenis Kabar, semua cabang
 * - `draf`: Draf, tidak boleh tampil di mana pun
 */
export const E2E_KABAR = {
  kabar: { slug: 'kabar-uji-biasa', title: 'Kabar Uji Biasa', summary: 'Ringkasan kabar uji biasa.', kind: 'Kabar', branches: ['semua'], publishedAt: '2026-10-01' },
  kabarGambar: { slug: 'kabar-uji-bergambar', title: 'Kabar Uji Bergambar', summary: 'Ringkasan kabar uji bergambar.', kind: 'Kabar', branches: ['semua'], publishedAt: '2026-10-02', image: E2E_KABAR_IMAGE, imageAlt: 'Foto kabar uji' },
  promoCibubur: { slug: 'promo-uji-cibubur', title: 'Promo Uji Cibubur', summary: 'Ringkasan promo uji khusus Cibubur.', kind: 'Promo', branches: ['cibubur'], publishedAt: '2026-10-03', validUntil: '2099-12-31', image: E2E_KABAR_POSTER, imageAlt: 'Poster promo uji (tegak)' },
  promoDua: { slug: 'promo-uji-dua-cabang', title: 'Promo Uji Dua Cabang', summary: 'Ringkasan promo uji dua cabang.', kind: 'Promo', branches: ['bogor-bantarjati', 'cibubur'], publishedAt: '2026-10-04', validFrom: '2026-10-01', validUntil: '2099-06-30' },
  promoCibubur2: { slug: 'promo-uji-khusus-cibubur-dua', title: 'Promo Uji Khusus Cibubur Dua', summary: 'Ringkasan promo uji khusus Cibubur dua.', kind: 'Promo', branches: ['cibubur'], publishedAt: '2026-10-10', validUntil: '2099-02-28', image: E2E_KABAR_IMAGE, imageAlt: 'Foto promo uji (mendatar)' },
  promoSemua: { slug: 'promo-uji-semua-cabang', title: 'Promo Uji Semua Cabang', summary: 'Ringkasan promo uji semua cabang.', kind: 'Promo', branches: ['semua'], publishedAt: '2026-10-09', validUntil: '2099-03-31', waLabel: 'Klaim Promo Uji' },
  promoLima: { slug: 'promo-uji-lima', title: 'Promo Uji Lima', summary: 'Ringkasan promo uji lima.', kind: 'Promo', branches: ['semua'], publishedAt: '2026-10-11', validUntil: '2099-01-15' },
  promoAkanDatang: { slug: 'promo-uji-akan-datang', title: 'Promo Uji Akan Datang', summary: 'Ringkasan promo uji akan datang.', kind: 'Promo', branches: ['semua'], publishedAt: '2026-10-05', validFrom: '2099-01-01', validUntil: '2099-12-31' },
  promoLewat: { slug: 'promo-uji-lewat', title: 'Promo Uji Lewat', summary: 'Ringkasan promo uji yang sudah lewat.', kind: 'Promo', branches: ['semua'], publishedAt: '2019-12-01', validUntil: '2020-01-01' },
  acaraCabang: { slug: 'acara-uji-di-cabang', title: 'Acara Uji Di Cabang', summary: 'Ringkasan acara uji di cabang Bogor.', kind: 'Acara', branches: ['bogor-bantarjati'], publishedAt: '2026-10-06', startsAt: '2099-12-20T10:00', endsAt: '2099-12-20T15:00', locationType: 'Di cabang' },
  acaraTempatLain: {
    slug: 'acara-uji-tempat-lain',
    title: 'Acara Uji Tempat Lain',
    summary: 'Ringkasan acara uji di tempat lain.',
    kind: 'Acara',
    branches: ['semua'],
    publishedAt: '2026-10-07',
    startsAt: '2099-12-27T09:00',
    endsAt: '2099-12-27T12:00',
    locationType: 'Tempat lain',
    venueName: 'Gedung Uji',
    venueAddress: 'Jl. Uji Raya No. 5, Kota Uji',
    performer: 'Band Uji',
    linkUrl: 'https://example.com/daftar-acara-uji',
  },
  acaraLewat: { slug: 'acara-uji-lewat', title: 'Acara Uji Lewat', summary: 'Ringkasan acara uji yang sudah selesai.', kind: 'Acara', branches: ['bogor-bantarjati'], publishedAt: '2020-12-01', startsAt: '2020-12-20T10:00', endsAt: '2020-12-20T15:00', locationType: 'Di cabang' },
  draf: { slug: 'draf-kabar-uji', title: 'Draf Kabar Uji', summary: 'Draf kabar uji.', kind: 'Promo', branches: ['cibubur'], publishedAt: '2026-10-08', validUntil: '2099-12-31', status: 'Draf' },
} as const;

export function e2eKabarFiles(): { file: string; source: string }[] {
  return Object.values(E2E_KABAR).map((k) =>
    tipFile({ status: 'Terbit', ...k, branches: [...k.branches] }, `Isi uji ${k.title.toLowerCase()}.\n\n<script>window.__kabarXss = true</script>\n`),
  );
}

/* ---------- Varian "en": versi bahasa Inggris aktif (npm run e2e:server:en, :8791) ---------- */

/** Penanda teks uji bahasa Inggris: setiap teks Inggris uji = "EN " + teks Indonesianya (bukan teks produksi) */
/** Bot booking WhatsApp (Worker e2e): aktif di semua build kecuali varian "uniform" (build itu = saklar mati, e2e/bot-booking.spec.ts) */
export const E2E_BOT = { greetingMessage: 'Halo dari bot uji!', receivedMessage: 'Catatan uji: toleransi keterlambatan berlaku.', confirmedMessage: 'Sampai jumpa (uji).', rejectedMessage: 'Mohon maaf (uji).', retensiHari: 90 };

export const E2E_EN_MARK = 'EN ';
const enMark = (text: string, max = Infinity) => `${E2E_EN_MARK}${text}`.slice(0, max);

/** Isi semua kolom <nama>En (Hero, Tentang Kami, Kartu Layanan, FAQ, ...) dengan teks uji; kolom Indonesia tidak diubah */
export function fillEnglishNode(node: EnNode, value: Json): Json {
  const out: Json = { ...value };
  for (const t of node.texts ?? []) {
    const id = value[t.id];
    if (t.list && Array.isArray(id)) out[t.en] = id.map((v) => (typeof v === 'string' && v.trim() ? enMark(v, t.max) : ''));
    else if (typeof id === 'string' && id.trim()) out[t.en] = enMark(id, t.max);
  }
  for (const it of node.items ?? []) {
    const list = value[it.key];
    if (Array.isArray(list)) out[it.key] = list.map((row) => fillEnglishNode(it.node, row as Json));
  }
  return out;
}

/** Padanan Inggris uji untuk teks antarmuka: kunci "<sumber>.<jalur>" → "EN " + teks Indonesia (placeholder {x} tetap) */
export function e2eCopyOverlay(): Record<string, string> {
  const overlay = Object.fromEntries(copyLeaves(COPY_OBJECTS).map(([key, id]) => [key, enMark(id)]));
  // Meta halaman Inggris punya batas (title ≤ 70, description ≤ 160 setelah {brand}/{cities} terisi): teks uji dipendekkan
  overlay['site.seo.title'] = `${E2E_EN_MARK}{brand} | Barbershop in {cities}`;
  overlay['site.seo.description'] = `${E2E_EN_MARK}{brand}, hair studio in {cities}: haircut, shaving, coloring. Book via WhatsApp.`;
  return overlay;
}

/**
 * Data uji E2E per file. Varian "en" = build bawaan + versi Inggris aktif (showEnglish) dengan semua teks Inggris terisi
 * ("EN …"), sehingga tampilan /en/ dan cek siap tayang strict bisa diuji tanpa bergantung pada isi CMS.
 */
export function applyE2EFixtures(file: string, data: unknown, variant?: string): unknown {
  const base = applyBaseFixtures(file, data, variant);
  if (variant !== 'en') return base;
  if (file === 'copyEn.json') return e2eCopyOverlay();
  if (file === 'settings.json') return { ...fillEnglishNode(EN_FILES['settings.json'].node, base as Json), showEnglish: true };
  const spec = EN_FILES[file];
  if (!spec) return base;
  return spec.root === 'array' ? (base as Json[]).map((row) => fillEnglishNode(spec.node, row)) : fillEnglishNode(spec.node, base as Json);
}
