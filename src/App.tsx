import { lazy, Suspense } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { Hero } from '@/components/sections/Hero';
import { Promo } from '@/components/sections/Promo';
import { KabarPromoPanel } from '@/components/sections/KabarPromoPanel';
import { KabarBanner } from '@/components/sections/KabarBanner';
import { About } from '@/components/sections/About';
import { Showcase } from '@/components/sections/Showcase';
import { Services } from '@/components/sections/Services';
import { Pricing } from '@/components/sections/Pricing';
import { ShoeCareTeaser } from '@/components/sections/ShoeCareTeaser';
import { Barbers } from '@/components/sections/Barbers';
import { Gallery } from '@/components/sections/Gallery';
import { Videos } from '@/components/sections/Videos';
import { Products } from '@/components/sections/Products';
import { TipsLatest } from '@/components/sections/TipsLatest';
import { Faq } from '@/components/sections/Faq';
import { Location } from '@/components/sections/Location';
import { PartnerLogos } from '@/components/sections/PartnerLogos';
import { CtaBanner } from '@/components/sections/CtaBanner';
import { useSite } from '@/lib/SiteContext';
import { Deferred } from '@/components/ui/Deferred';
import { KeepIndonesian } from '@/components/ui/KeepIndonesian';

// Testimoni memakai Swiper (±60 KB): dimuat terpisah & hanya bila section-nya aktif di Pengaturan Situs
const Testimonials = lazy(() => import('@/components/sections/Testimonials').then((mod) => ({ default: mod.Testimonials })));

function LazyTestimonials() {
  const { site } = useSite();
  if (!site.features.testimonials) return null;
  return (
    <Suspense fallback={null}>
      <Testimonials />
    </Suspense>
  );
}

/** Halaman utama (/) */
export default function App() {
  return (
    <SiteShell>
      <Hero />
      {/* Section di bawah layar dirender setelah hero tampil (tidak memblokir tampilan pertama) */}
      <Deferred>
        {/* Panel promo: Promo berlangsung untuk cabang pilihan, tepat di bawah Hero; tidak dirender bila toggle mati / tidak ada promo */}
        <KeepIndonesian><KabarPromoPanel /></KeepIndonesian>
        {/* Banner Kabar: promo/acara aktif pertama; tidak dirender bila Kabar/banner mati atau tidak ada yang aktif */}
        <KeepIndonesian><KabarBanner /></KeepIndonesian>
        <KeepIndonesian><Promo /></KeepIndonesian>
        <About />
        <Showcase />
        <Services />
        <Pricing />
        {/* Teaser Cuci Sepatu → /cuci-sepatu/ (tidak dirender bila halaman / teaser dimatikan) */}
        <KeepIndonesian><ShoeCareTeaser /></KeepIndonesian>
        <KeepIndonesian><Barbers /></KeepIndonesian>
        <KeepIndonesian><Gallery /></KeepIndonesian>
        {/* Video Instagram (facade): tidak dirender bila dimatikan / belum ada video aktif */}
        <KeepIndonesian><Videos /></KeepIndonesian>
        <KeepIndonesian><Products variant="teaser" /></KeepIndonesian>
        {/* Tips Terbaru (3 artikel): tidak dirender bila Tips & Trik dimatikan / belum ada artikel terbit */}
        <KeepIndonesian><TipsLatest /></KeepIndonesian>
        <KeepIndonesian><LazyTestimonials /></KeepIndonesian>
        <Faq />
        <Location />
        {/* Pita logo partner: tidak dirender bila dimatikan / belum ada logo aktif */}
        <KeepIndonesian><PartnerLogos /></KeepIndonesian>
        <CtaBanner />
      </Deferred>
    </SiteShell>
  );
}
