import { REVIEW_WIDGET_SCRIPT_SRC } from '@/content/reviewPage';

/**
 * Memuat skrip widget SociableKIT: hanya dari alamat tetap di src/content/reviewPage.ts, hanya dipanggil dari halaman
 * /review/ (ReviewPage) saat wadah widget mendekati viewport, dan hanya sekali per halaman (Promise dipakai ulang,
 * juga bila efek React dijalankan dua kali). Wadah (.sk-ww-google-reviews) harus sudah ada di DOM sebelum dipanggil.
 * Menolak (reject) bila skrip gagal dimuat/diblokir; pemanggil menampilkan pesan cadangan.
 */
let pending: Promise<void> | undefined;

export function loadReviewWidget(): Promise<void> {
  pending ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = REVIEW_WIDGET_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('skrip widget gagal dimuat'));
    document.body.appendChild(script);
  });
  return pending;
}
