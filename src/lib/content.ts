/**
 * Lapisan data. SATU-SATUNYA pintu komponen untuk mengambil konten.
 *
 * Sumber konten (tanpa server, tanpa API, biaya Rp0):
 *   - src/content/*.json : dikelola admin lewat Pages CMS (cabang, harga, barber, galeri, promo,
 *                          pengumuman, testimoni, produk, pengaturan situs, hero, tentang kami, kartu studio,
 *                          CTA penutup, logo partner, partner cuci sepatu).
 *                          Divalidasi Zod saat build.
 *   - src/content/*.ts   : teks statis (layanan, label UI, dll.).
 *
 * Fungsi menerima `branchSlug` opsional untuk data per cabang.
 *
 * Filter tanggal promo/pengumuman dievaluasi di browser saat dipanggil (WIB), tanpa build ulang.
 */
import * as local0 from '@/content';
import branchesJson from '@/content/branches.json';
import pricingJson from '@/content/pricing.json';
import barbersJson from '@/content/barbers.json';
import galleryJson from '@/content/gallery.json';
import promosJson from '@/content/promos.json';
import announcementsJson from '@/content/announcements.json';
import testimonialsJson from '@/content/testimonials.json';
import settingsJson from '@/content/settings.json';
import productsJson from '@/content/products.json';
import heroJson from '@/content/hero.json';
import aboutJson from '@/content/about.json';
import studioJson from '@/content/studio.json';
import ctaJson from '@/content/cta.json';
import partnersJson from '@/content/partners.json';
import shoeCareJson from '@/content/shoeCare.json';
import servicesJson from '@/content/services.json';
import faqJson from '@/content/faq.json';
import videosJson from '@/content/videos.json';
import { videosCopy } from '@/content/videos';
import copyEnJson from '@/content/copyEn.json';
import { currentLang } from '@/i18n/lang';
import { localizeFile } from '@/i18n/enContent';
import { copyFor } from '@/i18n/sources';
import { getServicePages } from './servicePages';
import type {
  AboutEntry,
  AnnouncementEntry,
  BarberEntry,
  BranchEntry,
  CtaEntry,
  GalleryEntry,
  HeroEntry,
  PartnersEntry,
  FaqEntry,
  VideosEntry,
  ShoeCareEntry,
  ServiceCardEntry,
  PricingEntry,
  ProductEntry,
  PromoEntry,
  SettingsEntry,
  StudioEntry,
  TestimonialEntry,
} from '@/content/schema';
import type {
  AboutContent,
  ShowcaseContent,
  Announcement,
  BarbersContent,
  Branch,
  BranchCopy,
  CtaBannerContent,
  GalleryContent,
  PartnerLogosContent,
  ShoeCareContent,
  FaqContent,
  VideosContent,
  HeroContent,
  LocationsContent,
  PricingContent,
  ProductsContent,
  PromoContent,
  ServicesContent,
  SiteContent,
  SocialLink,
  TestimonialsContent,
} from '@/types';
import {
  buildAbout,
  buildCtaBanner,
  buildHero,
  buildShowcase,
  buildAnnouncements,
  buildBarbers,
  buildBranches,
  buildGallery,
  buildLocations,
  buildPartnerLogos,
  buildShoeCare,
  buildFaq,
  buildVideos,
  buildPricing,
  buildProducts,
  buildPromos,
  buildServices,
  buildSite,
  buildSocials,
  buildTestimonials,
  joinIndonesian,
  operatingCities,
} from './contentTransforms';

/**
 * Pesan fatal bila konfigurasi situs gagal dimuat. Satu-satunya teks yang tidak berasal
 * dari konten, karena label UI sendiri ada di dalam data situs.
 */
export const FATAL_ERROR_MESSAGE = 'Website sedang tidak bisa dimuat. Silakan coba lagi beberapa saat lagi.';

/** Bahasa halaman ini (<html lang>: / = id, /en/ = en). Indonesia = data & salinan apa adanya, tanpa perubahan. */
const lang = currentLang();

/** JSON sudah divalidasi skema Zod saat build (scripts/vite-content-plugin.ts). */
const rawData = {
  branches: branchesJson as unknown as BranchEntry[],
  pricing: pricingJson as unknown as PricingEntry[],
  barbers: barbersJson as unknown as BarberEntry[],
  gallery: galleryJson as unknown as GalleryEntry[],
  promos: promosJson as unknown as PromoEntry[],
  announcements: announcementsJson as unknown as AnnouncementEntry[],
  testimonials: testimonialsJson as unknown as TestimonialEntry[],
  settings: normalizeSettings(settingsJson as unknown as SettingsEntry),
  products: productsJson as unknown as ProductEntry[],
  hero: heroJson as unknown as HeroEntry,
  about: normalizeAbout(aboutJson as unknown as AboutEntry),
  studio: studioJson as unknown as StudioEntry,
  cta: ctaJson as unknown as CtaEntry,
  partners: partnersJson as unknown as PartnersEntry,
  shoeCare: shoeCareJson as unknown as ShoeCareEntry,
  faq: faqJson as unknown as FaqEntry,
  videos: videosJson as unknown as VideosEntry,
  services: servicesJson as unknown as ServiceCardEntry[],
};

/**
 * Bahasa Inggris: teks Inggris yang terisi menggantikan teks Indonesia (kolom kosong = tetap Indonesia; produksi tidak
 * pernah sampai ke sini karena cek siap tayang strict menolaknya). Pesan WhatsApp default Indonesia tidak ikut ke /en/.
 */
const data: typeof rawData =
  lang === 'id'
    ? rawData
    : {
        ...rawData,
        pricing: localizeFile('pricing.json', rawData.pricing, lang),
        hero: localizeFile('hero.json', rawData.hero, lang),
        about: localizeFile('about.json', rawData.about, lang),
        studio: localizeFile('studio.json', rawData.studio, lang),
        cta: localizeFile('cta.json', rawData.cta, lang),
        faq: localizeFile('faq.json', rawData.faq, lang),
        services: localizeFile('services.json', rawData.services, lang),
        settings: { ...localizeFile('settings.json', rawData.settings, lang), defaultWaMessage: rawData.settings.defaultWaMessageEn?.trim() || undefined },
      };

/** Salinan antarmuka di bahasa halaman ini (hanya sumber yang punya padanan Inggris; sisanya apa adanya) */
const copy = copyFor(lang, copyEnJson as Record<string, string>);
const local = {
  ...(local0 as object),
  site: copy.site,
  heroExtras: copy.hero,
  aboutCopy: copy.about,
  servicesCopy: copy.services,
  pricingCopy: copy.pricing,
  branchesCopy: copy.branches,
  ctaBannerCopy: copy.cta,
  showcaseCopy: copy.showcase,
} as typeof local0;

/** Default Zod (jeda 5 detik, crossfade) juga diterapkan di browser karena Pages CMS bisa tidak menulis field kosong */
function normalizeAbout(a: AboutEntry): AboutEntry {
  return { ...a, slideInterval: a.slideInterval || 5, transition: a.transition || 'crossfade' };
}

/** Nilai default yang diisi Zod saat validasi build (Pages CMS bisa tidak menulis field kosong) */
function normalizeSettings(s: SettingsEntry): SettingsEntry {
  return {
    ...s,
    // Per environment (.env.<mode> → VITE_SITE_URL); produksi: kosong → Pengaturan Situs
    siteUrl: (import.meta.env.VITE_SITE_URL || s.siteUrl || '').replace(/\/+$/, ''),
    stats: {
      ...s.stats,
      rating: s.stats?.rating === undefined || s.stats?.rating === null || (s.stats.rating as unknown) === ''
        ? null
        : Number(String(s.stats.rating).replace(',', '.')),
      showCustomers: Boolean(s.stats?.showCustomers),
      showFoundedYear: Boolean(s.stats?.showFoundedYear),
      showRating: Boolean(s.stats?.showRating),
      showReviewCount: Boolean(s.stats?.showReviewCount),
    },
    showTestimonials: Boolean(s.showTestimonials),
    showEnglish: Boolean(s.showEnglish),
    showProducts: Boolean(s.showProducts),
    showTips: Boolean(s.showTips),
    showKabar: Boolean(s.showKabar),
    showKabarBanner: Boolean(s.showKabarBanner),
    showKabarPromoPanel: Boolean(s.showKabarPromoPanel),
    showReviewPage: Boolean(s.showReviewPage),
    showServicePages: Boolean(s.showServicePages),
    showBeforeAfter: Boolean(s.showBeforeAfter),
    enablePreloader: s.enablePreloader !== false,
  };
}

/** Simulasi latensi untuk menguji state loading: VITE_CONTENT_DELAY=1200 npm run dev */
const SIMULATED_DELAY = Number(import.meta.env.VITE_CONTENT_DELAY ?? 0);

/** Kembalikan salinan (komponen tidak bisa mengubah sumber). */
async function resolve<T>(build: () => T): Promise<T> {
  if (SIMULATED_DELAY > 0) await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return structuredClone(build());
}

const branchList = (): Branch[] => buildBranches(data.branches, data.settings.siteName);

/* ---------- Cabang ---------- */

export const getBranches = (): Promise<Branch[]> => resolve(branchList);
export const getBranchBySlug = (slug: string): Promise<Branch | undefined> =>
  resolve(() => branchList().find((b) => b.slug === slug));
export const getBranchCopy = (): Promise<BranchCopy> => resolve(() => local.branchesCopy);
export const getLocations = (): Promise<LocationsContent> => resolve(() => buildLocations(branchList(), local.branchesCopy));
/** Ringkasan kota cabang, mis. "Bogor & Cibubur" */
export const getCitiesLabel = (): Promise<string> => resolve(() => joinIndonesian(operatingCities(branchList())));

/* ---------- Data merek ---------- */

const shoeCare = () =>
  buildShoeCare(data.shoeCare, branchList(), local.shoeCareCopy, buildCtaBanner(data.cta, local.ctaBannerCopy).backgroundImage);
export const getSite = (): Promise<SiteContent> =>
  resolve(() => buildSite(data.settings, local.site, branchList(), { shoeCare: shoeCare() !== null, servicePages: getServicePages().length > 0, lang }));
export const getSocials = (): Promise<SocialLink[]> => resolve(() => buildSocials(data.settings, local.socials));

/* ---------- Per cabang (branchSlug opsional) ---------- */

export const getPricing = (branchSlug?: string): Promise<PricingContent> =>
  resolve(() => buildPricing(data.pricing, local.pricingCopy, branchList(), branchSlug));
export const getServices = (branchSlug?: string): Promise<ServicesContent> =>
  resolve(() => buildServices(data.services, local.servicesCopy, data.pricing, branchSlug));
export const getBarbers = (branchSlug?: string): Promise<BarbersContent> =>
  resolve(() => buildBarbers(data.barbers, local.barbersCopy, branchList(), branchSlug));
/** Promo aktif (tanggal dievaluasi saat dipanggil). branchSlug → hanya promo yang berlaku di cabang itu. */
export const getPromos = (branchSlug?: string): Promise<PromoContent> =>
  resolve(() => buildPromos(data.promos, local.promoCopy, branchList(), branchSlug));
export const getAnnouncements = (branchSlug?: string): Promise<Announcement[]> =>
  resolve(() => buildAnnouncements(data.announcements, branchList(), branchSlug));

/* ---------- Lainnya ---------- */

export const getAbout = (): Promise<AboutContent> =>
  resolve(() => buildAbout(data.about, local.aboutCopy, data.settings, branchList(), data.barbers));
export const getGallery = (): Promise<GalleryContent> =>
  resolve(() => buildGallery(data.gallery, local.galleryCopy, data.settings.showBeforeAfter));
export const getTestimonials = (): Promise<TestimonialsContent> =>
  resolve(() => buildTestimonials(data.testimonials, local.testimonialsCopy, data.settings));
export const getProducts = (): Promise<ProductsContent> => resolve(() => buildProducts(data.products, local.productsCopy));
export const getHero = (): Promise<HeroContent> => resolve(() => buildHero(data.hero, local.heroExtras));
export const getCtaBanner = (): Promise<CtaBannerContent> => resolve(() => buildCtaBanner(data.cta, local.ctaBannerCopy));
/** Foto studio dari Pages CMS (Kartu Studio); kosong → foto cabang pertama; cadangan showcaseCopy */
export const getShowcase = (): Promise<ShowcaseContent> =>
  resolve(() => buildShowcase(data.studio, local.showcaseCopy, branchList().find((b) => b.photo)?.photo));
/** Pita logo partner di beranda (Pages CMS → Logo Partner). null = dimatikan / belum ada logo aktif → tidak dirender */
export const getPartnerLogos = (): Promise<PartnerLogosContent | null> =>
  resolve(() => buildPartnerLogos(data.partners, data.settings.siteName));
/** Bagian FAQ beranda (Pages CMS → FAQ). null = Tampilkan FAQ mati / belum ada item aktif berjawaban → tidak dirender */
export const getFaq = (): Promise<FaqContent | null> => resolve(() => buildFaq(data.faq));

/** Bagian Video beranda (Pages CMS → Video). null = Tampilkan bagian Video mati / belum ada video aktif → tidak dirender */
export const getVideos = (): Promise<VideosContent | null> => resolve(() => buildVideos(data.videos, videosCopy));
/** Section Cuci Sepatu (Pages CMS → Partner Cuci Sepatu). null = dimatikan / belum ada layanan → tidak dirender */
export const getShoeCare = (): Promise<ShoeCareContent | null> => resolve(shoeCare);
