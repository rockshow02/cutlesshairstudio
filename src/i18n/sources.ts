/**
 * Objek salinan yang punya padanan Inggris (tahap 1) dan cara memakainya. Impor relatif (bukan "@/") agar dapat dipakai
 * plugin Vite & tes. Sumber lain (Galeri, Tips, Kabar, Testimoni, Produk, Video, Cuci Sepatu, Barber) tetap Indonesia.
 */
import { site } from '../content/site';
import { heroExtras } from '../content/hero';
import { aboutCopy } from '../content/about';
import { servicesCopy } from '../content/services';
import { pricingCopy } from '../content/pricing';
import { branchesCopy } from '../content/branches';
import { ctaBannerCopy } from '../content/cta';
import { showcaseCopy } from '../content/showcase';
import { localizeCopy, type CopyOverlay, type CopySources } from './copy';
import type { Lang } from './lang';

/** Salinan Indonesia apa adanya */
export const COPY_OBJECTS = {
  site,
  hero: heroExtras,
  about: aboutCopy,
  services: servicesCopy,
  pricing: pricingCopy,
  branches: branchesCopy,
  cta: ctaBannerCopy,
  showcase: showcaseCopy,
} satisfies CopySources;

/** Salinan di bahasa `lang` (Indonesia = objek yang sama, tanpa salinan) */
export function copyFor(lang: Lang, overlay: CopyOverlay): typeof COPY_OBJECTS {
  if (lang === 'id') return COPY_OBJECTS;
  const out = {} as Record<string, unknown>;
  for (const [name, value] of Object.entries(COPY_OBJECTS)) out[name] = localizeCopy(name as keyof CopySources, value, overlay, lang);
  return out as typeof COPY_OBJECTS;
}
