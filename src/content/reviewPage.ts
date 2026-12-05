/**
 * Halaman /review/ (widget Google Reviews dari SociableKIT) mengikuti Pengaturan Situs → Tampilkan halaman Review saat
 * build, sama seperti /produk/: mati → HTML /review/ tidak ikut di-build, /review & /review/* dialihkan 301 ke beranda,
 * dan tidak masuk sitemap/llms.txt/menu/footer. Fungsi murni tanpa Zod & tanpa import runtime: dipakai plugin build,
 * kode browser, dan tes.
 *
 * Ulasan TIDAK disalin ke repo dan TIDAK berasal dari GBP API / Worker /ulasan / D1: widget dimuat dari SociableKIT di
 * halaman ini saja (src/components/pages/ReviewPage.tsx). Hanya domain skrip di bawah yang boleh dimuat; alamat itu
 * konstanta kode, tidak bisa diisi lewat CMS.
 */
export const REVIEW_PAGE_PATH = '/review/';

/** Alamat skrip widget, persis dari kode embed pemilik. Satu-satunya domain pihak ketiga yang dimuat situs ini. */
export const REVIEW_WIDGET_SCRIPT_SRC = 'https://widgets.sociablekit.com/google-reviews/widget.js';
export const REVIEW_WIDGET_HOST = 'widgets.sociablekit.com';
/** Kelas wadah yang dicari skrip widget (kode embed pemilik) */
export const REVIEW_WIDGET_CLASS = 'sk-ww-google-reviews';

/** ID widget = angka (kode embed pemilik: data-embed-id="25733790"). Satu-satunya contoh yang ada berisi 8 digit. */
export const REVIEW_WIDGET_ID_PATTERN = /^\d{5,12}$/;
export const REVIEW_WIDGET_ID_MESSAGE = 'ID widget hanya berisi angka (5–12 digit), mis. 25733790; salin dari data-embed-id di kode embed SociableKIT';

export interface ReviewSettings {
  showReviewPage?: boolean | null;
  reviewWidgetId?: string | null;
  reviewWidgetBranch?: string | null;
}

export const reviewPageVisible = (s: ReviewSettings): boolean => s.showReviewPage === true;

/** ID widget yang valid, atau '' (kosong/tidak valid → halaman hanya menampilkan tautan Google, tanpa skrip) */
export const reviewWidgetIdOf = (s: ReviewSettings): string => {
  const id = (s.reviewWidgetId ?? '').trim();
  return REVIEW_WIDGET_ID_PATTERN.test(id) ? id : '';
};

/** Skrip widget hanya boleh dimuat bila halaman aktif DAN ID valid */
export const reviewWidgetActive = (s: ReviewSettings): boolean => reviewPageVisible(s) && reviewWidgetIdOf(s) !== '';

/** Aturan _redirects (Cloudflare Workers static assets) saat halaman Review mati */
export function reviewPageRedirects(visible: boolean): string[] {
  return visible ? [] : ['/review    /   301', '/review/*  /   301'];
}

/** Nama cabang sumber widget dari slug di Pengaturan Situs; kosong/tidak ditemukan → undefined (halaman tidak menyebut cabang) */
export function reviewBranchName(s: ReviewSettings, branches: { slug: string; name: string }[]): string | undefined {
  const slug = (s.reviewWidgetBranch ?? '').trim();
  return slug ? branches.find((b) => b.slug === slug)?.name : undefined;
}

/** Teks halaman (sama untuk HTML statis & React). Tanpa klaim jumlah/rating: hanya yang berasal dari data yang ada. */
export const reviewCopy = {
  /** Judul & H1: "Ulasan Google Cutless Hair Studio Cibubur" (cabang hanya bila diisi) */
  title: (brand: string, branch?: string) => `Ulasan Google ${brand}${branch ? ` ${branch}` : ''}`,
  /** Judul tab/Open Graph */
  metaTitle: (brand: string, branch?: string) => `${reviewCopy.title(brand, branch)} | ${brand}`,
  /** Paragraf pengantar: jujur soal sumber (Google, lewat widget pihak ketiga) dan cakupan (satu cabang) */
  intro: (brand: string, branch?: string) =>
    branch
      ? `Ulasan pelanggan ${brand} cabang ${branch} yang tercatat di Google, ditampilkan lewat widget SociableKIT (layanan pihak ketiga).`
      : `Ulasan pelanggan ${brand} yang tercatat di Google, ditampilkan lewat widget SociableKIT (layanan pihak ketiga).`,
  /** Hanya bila cabang diisi: pembaca tidak boleh mengira ini mewakili semua cabang */
  scope: (branch: string) => `Ulasan di halaman ini hanya dari cabang ${branch}, bukan dari seluruh cabang.`,
  metaDescription: (brand: string, branch?: string) =>
    clip(
      branch
        ? `Ulasan Google untuk ${brand} cabang ${branch}, ditampilkan lewat widget SociableKIT. Ulasan hanya dari cabang ini.`
        : `Ulasan Google untuk ${brand}, ditampilkan lewat widget SociableKIT.`,
    ),
  linkLabel: 'Lihat semua ulasan di Google',
  /** Dalam <noscript> di wadah widget */
  noscript: 'Aktifkan JavaScript untuk melihat ulasan di halaman ini, atau buka ulasan langsung di Google.',
  /** Skrip widget gagal dimuat / diblokir */
  failed: 'Ulasan belum bisa ditampilkan di sini saat ini. Buka ulasan langsung di Google.',
  /** Label wilayah widget untuk pembaca layar */
  widgetLabel: 'Ulasan Google',
  /** Halaman diaktifkan tanpa ID widget: tidak ada widget, hanya tautan */
  noWidget: 'Ulasan lengkap bisa dibaca langsung di Google.',
} as const;

/** Meta description maksimal 160 karakter */
function clip(text: string, max = 160): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}
