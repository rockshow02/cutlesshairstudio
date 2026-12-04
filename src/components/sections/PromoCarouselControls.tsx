import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { nearestSlide } from '@/lib/carousel';
import { REDUCED_MOTION_QUERY, matches } from '@/lib/useMediaQuery';
import styles from './PromoCarouselControls.module.css';

/** Jarak antar slide (lebar slide + celah); lintasan dengan satu slide → lebarnya */
const pitchOf = (track: HTMLElement): number =>
  track.children.length > 1 ? (track.children[1] as HTMLElement).offsetLeft - (track.children[0] as HTMLElement).offsetLeft : track.clientWidth;

/**
 * Kontrol carousel panel promo: panah sebelumnya/berikutnya (disembunyikan di layar sentuh lewat CSS) dan titik penunjuk.
 * Lintasan = <ul> geser CSS scroll-snap milik KabarPromoPanel; posisi aktif dibaca dari scroll-nya, jadi geser jari,
 * panah, titik, keyboard, dan fokus Tab ke tautan di slide lain selalu sinkron. Tanpa autoplay. Dipasang dengan
 * key={count}: jumlah kartu berubah (ganti cabang) → mulai lagi dari slide pertama.
 */
export function PromoCarouselControls({ track, count }: { track: HTMLUListElement | null; count: number }) {
  const [active, setActive] = useState(0);

  const go = useCallback(
    (index: number) => {
      if (!track) return;
      const i = Math.min(count - 1, Math.max(0, index));
      track.scrollTo({ left: i * pitchOf(track), behavior: matches(REDUCED_MOTION_QUERY) ? 'auto' : 'smooth' });
    },
    [track, count],
  );

  useEffect(() => {
    if (!track) return;
    track.scrollLeft = 0;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setActive(nearestSlide(track.scrollLeft, pitchOf(track), count)));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      go(nearestSlide(track.scrollLeft, pitchOf(track), count) + (e.key === 'ArrowRight' ? 1 : -1));
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('keydown', onKey);
    };
  }, [track, count, go]);

  return (
    <div className={styles.controls}>
      <button type="button" className={`${styles.arrow} ${styles.prev}`} aria-label="Promo sebelumnya" disabled={active === 0} onClick={() => go(active - 1)}>
        <Icon name="arrow" size={18} />
      </button>
      <div className={styles.dots}>
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            className={styles.dot}
            aria-label={`Ke promo ${i + 1} dari ${count}`}
            aria-current={i === active ? 'true' : undefined}
            onClick={() => go(i)}
          />
        ))}
      </div>
      <button type="button" className={styles.arrow} aria-label="Promo berikutnya" disabled={active === count - 1} onClick={() => go(active + 1)}>
        <Icon name="arrow" size={18} />
      </button>
    </div>
  );
}
