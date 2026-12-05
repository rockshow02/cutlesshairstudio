import { useEffect, useRef, useState } from 'react';
import { useSite } from '@/lib/SiteContext';
import { loadReviewWidget } from '@/lib/reviewWidget';
import { REVIEW_WIDGET_CLASS, reviewCopy } from '@/content/reviewPage';
import { Button } from '@/components/ui/Button';
import { Section } from '@/components/ui/Section';
import styles from './ReviewPage.module.css';

/** Muat skrip bila wadah sudah sejauh ini dari viewport (px): cukup awal agar widget siap saat digulir sampai */
const PRELOAD_MARGIN = '200px 0px';

/**
 * Wadah widget Google Reviews (SociableKIT). Skrip TIDAK dimuat saat halaman dibuka, tetapi sekali saja ketika wadah
 * mendekati viewport (IntersectionObserver), supaya pengunjung yang tidak menggulir tidak memakai kuota tayangan
 * widget. Tinggi minimum dipesan di CSS agar widget yang tiba tidak menggeser halaman. Skrip gagal/diblokir → pesan
 * singkat + tautan Google. Isi widget milik SociableKIT dan tidak diubah dari sini.
 */
function ReviewWidget({ widgetId, googleUrl }: { widgetId: string; googleUrl?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = () => loadReviewWidget().catch(() => setFailed(true));
    if (typeof IntersectionObserver === 'undefined') {
      void start();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void start();
      },
      { rootMargin: PRELOAD_MARGIN },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={styles.widget} data-state={failed ? 'failed' : 'idle'} role="region" aria-label={reviewCopy.widgetLabel}>
      <div className={`${styles.embed} ${REVIEW_WIDGET_CLASS}`} data-embed-id={widgetId} />
      {/* Hilang sendiri begitu widget mengisi wadah di atas (:empty) */}
      {!failed && (
        <p className={styles.hint} aria-hidden="true">
          Ulasan dimuat saat Anda menggulir ke sini
        </p>
      )}
      <noscript>
        <p className={styles.note}>{reviewCopy.noscript}</p>
        {googleUrl && (
          <a className={styles.plainLink} href={googleUrl} target="_blank" rel="noopener noreferrer">
            {reviewCopy.linkLabel}
          </a>
        )}
      </noscript>
      {failed && (
        <div className={styles.fallback} role="status">
          <p>{reviewCopy.failed}</p>
          {googleUrl && (
            <Button href={googleUrl} external variant="ghost" icon="google">
              {reviewCopy.linkLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Halaman /review/: judul & pengantar (cabang dari CMS), tautan ke Google, lalu widget bila ID widget terisi */
export function ReviewPage() {
  const { site } = useSite();
  const { widgetId, branchName, googleUrl } = site.review;
  return (
    <Section id="review" tone="dark" labelledBy="review-judul" className={styles.page}>
      <article className={styles.article}>
        <h1 id="review-judul" className={styles.title}>
          {reviewCopy.title(site.brandName, branchName)}
        </h1>
        <p className={styles.lead}>{reviewCopy.intro(site.brandName, branchName)}</p>
        {branchName && <p className={styles.lead}>{reviewCopy.scope(branchName)}</p>}
        {googleUrl && (
          <div className={styles.cta}>
            <Button href={googleUrl} external variant="ghost" icon="google">
              {reviewCopy.linkLabel}
            </Button>
          </div>
        )}
      </article>
      {widgetId ? <ReviewWidget widgetId={widgetId} googleUrl={googleUrl} /> : <p className={styles.lead}>{reviewCopy.noWidget}</p>}
    </Section>
  );
}
