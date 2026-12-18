import type { ReactNode } from 'react';
import { useSite } from '@/lib/SiteContext';

/**
 * Bagian yang tetap berbahasa Indonesia di halaman /en/ (Kabar/Promo, Tips, Galeri, Testimoni, dll.): diberi lang="id"
 * agar pembaca layar & mesin terjemahan tahu. Di halaman Indonesia tidak menambah elemen apa pun.
 */
export function KeepIndonesian({ children }: { children: ReactNode }) {
  const { site } = useSite();
  if (site.lang !== 'en') return <>{children}</>;
  return (
    <div lang="id" style={{ display: 'contents' }}>
      {children}
    </div>
  );
}
