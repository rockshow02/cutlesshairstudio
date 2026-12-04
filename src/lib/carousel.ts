/** Indeks slide terdekat dari posisi gulir lintasan carousel (dijepit 0..count-1); lebar belum terukur → 0 */
export const nearestSlide = (scrollLeft: number, slideWidth: number, count: number): number =>
  slideWidth > 0 && count > 0 ? Math.min(count - 1, Math.max(0, Math.round(scrollLeft / slideWidth))) : 0;
