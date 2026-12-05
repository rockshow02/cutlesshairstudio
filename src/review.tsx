import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/global.css';
import { fontsReady } from '@/lib/fontsReady';
import { SiteShell } from '@/components/layout/SiteShell';
import { ReviewPage } from '@/components/pages/ReviewPage';

/** Halaman /review/ (title, meta & ringkasan diprerender saat build dari Pengaturan Situs; widget dimuat lazy oleh ReviewPage) */
void fontsReady().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <SiteShell>
        <ReviewPage />
      </SiteShell>
    </StrictMode>,
  ),
);
