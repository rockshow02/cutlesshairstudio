import { useState } from 'react';
import { useSite } from '@/lib/SiteContext';
import { useBranch } from '@/lib/BranchContext';
import { useBooking } from '@/lib/useBooking';
import { getKabar, kabarImage, useNow } from '@/lib/kabar';
import { pageUrl } from '@/lib/navigation';
import { KABAR_PATH, PROMO_PANEL_MAX, kabarPath, promoPanelItems, type KabarSummary } from '@/content/kabarSeo';
import { kabarCopy, kabarCtaMessage, kabarPeriodLabel, promoPanelWa } from '@/content/kabarCopy';
import { Section } from '@/components/ui/Section';
import { Button } from '@/components/ui/Button';
import { ResponsiveImage } from '@/components/ui/ResponsiveImage';
import { PromoCarouselControls } from './PromoCarouselControls';
import styles from './KabarPromoPanel.module.css';

/**
 * Panel promo beranda (tepat di bawah Hero): Promo yang sedang berlangsung untuk cabang pilihan pengunjung (belum memilih
 * → semua cabang), maks. PROMO_PANEL_MAX kartu + tautan "Lihat semua promo". 1 promo = satu kartu; ≥ 2 = carousel
 * (satu slide per tampilan, geser CSS scroll-snap, panah + titik di PromoCarouselControls, tanpa autoplay; semua slide
 * selalu ada di DOM dan di HTML statis, kontrol hanya dari React). Dihitung dari jam pengunjung, jadi promo
 * yang berakhir sesudah build tidak tampil (sama dengan saringan pra-paint). Teks kartu mengikuti ringkasan statis
 * promoPanelBody (scripts/kabar.ts), tanpa tanggal terbit. Tidak dirender bila Tampilkan Kabar / Tampilkan panel promo
 * mati, atau tidak ada promo aktif untuk cabang itu.
 */
export function KabarPromoPanel() {
  const { site } = useSite();
  const now = useNow();
  const { effective, branches } = useBranch();
  const book = useBooking();
  const [track, setTrack] = useState<HTMLUListElement | null>(null);
  const enabled = site.features.kabar && site.features.kabarPromoPanel;
  const items = enabled ? promoPanelItems(getKabar(), effective?.slug, now).slice(0, PROMO_PANEL_MAX) : [];
  if (!items.length) return null;
  const carousel = items.length > 1;

  return (
    <Section id="promo-panel" tone="dark" labelledBy="promo-panel-title" className={styles.section}>
      <h2 id="promo-panel-title" className={styles.heading}>
        {kabarCopy.promoPanel.title}
      </h2>
      {carousel ? (
        <div role="region" aria-roledescription="carousel" aria-label={kabarCopy.promoPanel.carouselLabel}>
          {list(items, branches, book, setTrack, true)}
          {/* key = jumlah kartu: ganti cabang mengubah jumlah → kontrol & posisi mulai lagi dari slide pertama */}
          <PromoCarouselControls key={items.length} track={track} count={items.length} />
        </div>
      ) : (
        list(items, branches, book, setTrack, false)
      )}
      <p className={styles.all}>
        <Button href={pageUrl(KABAR_PATH)} variant="ghost" size="sm" iconEnd="arrow">
          {kabarCopy.promoPanel.all}
        </Button>
      </p>
    </Section>
  );
}

function list(
  items: KabarSummary[],
  branches: ReturnType<typeof useBranch>['branches'],
  book: ReturnType<typeof useBooking>,
  ref: (el: HTMLUListElement | null) => void,
  carousel: boolean,
) {
  return (
    <ul ref={ref} className={styles.grid} data-count={items.length} {...(carousel ? { tabIndex: 0, 'aria-label': kabarCopy.promoPanel.slidesLabel } : {})}>
      {items.map((k, i) => (
        <PromoCard key={k.slug} item={k} wa={promoPanelWa(k, branches)} book={book} slide={carousel ? { n: i + 1, total: items.length } : undefined} />
      ))}
    </ul>
  );
}

function PromoCard({ item, wa, book, slide }: { item: KabarSummary; wa: ReturnType<typeof promoPanelWa>; book: ReturnType<typeof useBooking>; slide?: { n: number; total: number } }) {
  const image = kabarImage(item, '(min-width: 768px) 24rem, 100vw');
  const period = kabarPeriodLabel(item);
  const target = wa && book({ message: kabarCtaMessage(item.title), ...wa, source: 'promo' });

  return (
    <li
      className={styles.card}
      data-has-image={image ? true : undefined}
      {...(slide ? { 'aria-roledescription': 'slide', 'aria-label': kabarCopy.promoPanel.slideLabel(slide.n, slide.total) } : {})}
    >
      {image && (
        // Gambar biasa (bukan tautan tersembunyi): teks alt poster tetap terbaca pembaca layar; tautan ke detail ada di judul & tombol
        <div className={styles.media}>
          {/* Latar buram dari file yang sama (src/srcSet/sizes identik → satu unduhan), dekoratif: tersembunyi dari pembaca layar */}
          <div className={styles.backdrop} aria-hidden="true">
            <ResponsiveImage image={image} alt="" />
          </div>
          <ResponsiveImage className={styles.poster} image={image} />
        </div>
      )}
      <div className={styles.body}>
        <p className={styles.kind}>{item.kind}</p>
        <h3 className={styles.title}>
          <a href={pageUrl(kabarPath(item.slug))}>{item.title}</a>
        </h3>
        <p className={styles.summary}>{item.summary}</p>
        {period && <p className={styles.period}>{period}</p>}
        <div className={styles.actions}>
          <Button href={pageUrl(kabarPath(item.slug))} variant="ghost" size="sm" iconEnd="arrow">
            {kabarCopy.labels.readMore}
          </Button>
          {target && (
            <Button href={target.href} external={target.external} onClick={target.onClick} variant="light" size="sm" icon="whatsapp">
              {item.waLabel || kabarCopy.cta.button}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
