import type { TestimonialsCopy } from '@/types';
import { REVIEW_PAGE_PATH } from './reviewPage';

/**
 * Teks section Testimoni. Ulasan dikelola lewat Pages CMS → src/content/testimonials.json,
 * rating & jumlah ulasan dari Pengaturan Situs. Section tampil hanya bila "Tampilkan testimoni" aktif.
 */
/** Maksimal testimoni di carousel beranda (yang aktif, urut menurut Urutan); selebihnya lewat tombol "Lihat semua ulasan" */
export const TESTIMONIALS_MAX = 5;

/**
 * Tujuan tombol di bawah carousel. Halaman /review/ benar-benar ada (Tampilkan halaman Review aktif DAN ID widget valid,
 * sama dengan reviewWidgetActive) → tautan internal, tab yang sama. Selain itu → link Google di Pengaturan Situs, tab baru;
 * tanpa link itu → tanpa tombol. Tidak pernah menaut ke /review/ saat halaman itu mati (akan 301 ke beranda).
 */
export function testimonialsCta(o: { reviewPage: boolean; widgetId: string; googleUrl?: string }): { href: string; external: boolean } | undefined {
  if (o.reviewPage && o.widgetId) return { href: REVIEW_PAGE_PATH, external: false };
  return o.googleUrl ? { href: o.googleUrl, external: true } : undefined;
}

export const testimonialsCopy: TestimonialsCopy = {
  heading: { kicker: 'Testimoni', title: 'Kata mereka yang udah duduk di kursi kami.' },
  ctaLabel: 'Lihat semua ulasan',
  reviewCountLabel: 'dari {count} ulasan Google',
};
