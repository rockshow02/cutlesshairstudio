import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { contentPlugin } from './scripts/vite-content-plugin';

export default defineConfig({
  // contentPlugin: validasi konten Pages CMS (Zod) saat build + ukuran gambar untuk frontend
  plugins: [react(), contentPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Satu file CSS untuk semua halaman (lebih sedikit request yang memblokir render)
    cssCodeSplit: false,
    // Multi-halaman statis: / (beranda), /produk/, /cuci-sepatu/, /cabang/ (+ /cabang/<slug>/ hasil prerender), /tips/, /layanan/, /kabar/
    rollupOptions: {
      output: {
        // Library dipisah dari kode situs: chunk sendiri, bisa di-cache lama & tidak menumpuk di chunk section
        // (Lenis & Swiper tetap dimuat dinamis hanya saat dibutuhkan, tidak dimasukkan ke sini)
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return 'vendor-motion';
          return undefined;
        },
      },
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        produk: fileURLToPath(new URL('./produk/index.html', import.meta.url)),
        // Halaman Cuci Sepatu (dihapus & dialihkan ke beranda saat build bila halaman dimatikan di CMS)
        cuciSepatu: fileURLToPath(new URL('./cuci-sepatu/index.html', import.meta.url)),
        // Template halaman cabang: diprerender per cabang ke /cabang/<slug>/ oleh contentPlugin
        cabang: fileURLToPath(new URL('./cabang/index.html', import.meta.url)),
        // Template Tips & Trik: diprerender ke /tips/, /tips/halaman/<n>/, /tips/<slug>/ (dihapus bila dimatikan di CMS), /kebijakan-privasi/
        tips: fileURLToPath(new URL('./tips/index.html', import.meta.url)),
        // Template halaman layanan: diprerender ke /layanan/ & /layanan/<slug>/ (dihapus bila dimatikan di CMS)
        layanan: fileURLToPath(new URL('./layanan/index.html', import.meta.url)),
        // Template Kabar, Promo & Acara: diprerender ke /kabar/ & /kabar/<slug>/ (dihapus bila dimatikan di CMS)
        kabar: fileURLToPath(new URL('./kabar/index.html', import.meta.url)),
        // Versi bahasa Inggris beranda (/en/): dihapus & dialihkan 301 ke beranda saat "Tampilkan versi bahasa Inggris" mati
        en: fileURLToPath(new URL('./en/index.html', import.meta.url)),
        // Halaman Review (widget Google Reviews SociableKIT): hanya ringkasan statis + ReviewPage; dihapus & dialihkan 301 bila dimatikan di CMS
        review: fileURLToPath(new URL('./review/index.html', import.meta.url)),
        // Kebijakan Privasi (wajib untuk Google OAuth consent screen): selalu tampil, tanpa toggle
        kebijakanPrivasi: fileURLToPath(new URL('./kebijakan-privasi/index.html', import.meta.url)),
      },
    },
  },
});
