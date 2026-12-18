import { useSite } from '@/lib/SiteContext';
import { pageUrl } from '@/lib/navigation';
import { alternatePath, LANG_TAG, type Lang } from '@/i18n/lang';
import { Icon } from '@/components/ui/Icon';
import styles from './LanguageSwitcher.module.css';

/** Nama bahasa dalam bahasanya sendiri (nama aksesibel tautan; tidak diterjemahkan) */
const AUTONYM: Record<Lang, string> = { id: 'Bahasa Indonesia', en: 'English' };
const SHORT: Record<Lang, string> = { id: 'ID', en: 'EN' };
const ORDER: Lang[] = ['id', 'en'];

/**
 * Saklar bahasa ID | EN. Tautan sungguhan (bukan tombol JS) ke padanan halaman di bahasa lain; tanpa padanan → beranda bahasa
 * itu. Tidak ada pengalihan otomatis dari bahasa browser/IP: bahasa hanya berpindah lewat tautan ini. Hanya dirender bila
 * Pengaturan Situs → Tampilkan versi bahasa Inggris aktif.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { site } = useSite();
  if (!site.features.english) return null;
  const here = typeof window === 'undefined' ? '/' : window.location.pathname;
  return (
    <nav className={`${styles.switcher}${className ? ` ${className}` : ''}`} aria-label={site.ui.languageSwitcher}>
      <Icon name="globe" size={16} strokeWidth={1.8} />
      <ul>
        {ORDER.map((lang) => {
          const current = lang === site.lang;
          return (
            <li key={lang}>
              <a
                href={current ? here : pageUrl(alternatePath(here, lang))}
                hrefLang={LANG_TAG[lang]}
                lang={LANG_TAG[lang]}
                aria-label={AUTONYM[lang]}
                aria-current={current ? 'true' : undefined}
              >
                {SHORT[lang]}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
