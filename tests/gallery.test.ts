/** Galeri: foto untuk kolom foto berjalan (section Lokasi): toggle, titik fokus, srcset versi kecil. */
import { describe, expect, it } from 'vitest';
import { galleryAccessibleName, galleryCopy, galleryLabel } from '../src/content/gallery';
import { barberSchema, crossCheck, galleryItemSchema } from '../src/content/schema';
import { contentFixture } from './helpers/contentFixture';
import { buildGallery } from '../src/lib/contentTransforms';
import type { GalleryEntry } from '../src/content/schema';

// Data uji (bukan gallery.json asli: jumlah & isi foto diubah admin kapan saja)
const raw = [1, 2, 3, 4, 5].map((n) =>
  galleryItemSchema.parse({ image: `/uploads/gallery/foto-${n}.webp`, altText: `Foto galeri ${n}`, focalPoint: 'atas', showInMarquee: true, order: n * 10 }),
) as GalleryEntry[];

describe('galeri untuk kolom foto berjalan', () => {
  it('bawaan: ikut berjalan & fokus atas (isian lama tanpa kedua field)', () => {
    const parsed = galleryItemSchema.parse({ image: '/uploads/gallery/a.webp', altText: 'Fade' });
    expect(parsed).toMatchObject({ showInMarquee: true, focalPoint: 'atas' });
  });

  it('toggle & titik fokus diteruskan; item nonaktif tidak ikut; urutan sesuai order', () => {
    const entries = raw.map((g, i) => ({ ...g, showInMarquee: i !== 1, focalPoint: i === 2 ? 'bawah' : g.focalPoint, isActive: i !== 3 })) as GalleryEntry[];
    const items = buildGallery(entries, galleryCopy, false).items;
    expect(items).toHaveLength(raw.length - 1);
    expect(items[1].showInMarquee).toBe(false);
    expect(items[2].focus).toBe('bottom');
    expect(items[0].focus).toBe('top');
    const orders = entries.filter((e) => e.isActive !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((e) => e.altText);
    expect(items.map((i) => i.thumb.alt)).toEqual(orders);
  });

  it('kartu memakai alt text item galeri dan ukuran kecil (sizes) untuk kartu', () => {
    const [first] = buildGallery(raw, galleryCopy, false).items;
    expect(first.thumb.alt).toBe(raw.find((g) => g.isActive !== false)!.altText);
    expect(first.image.srcSet).toBeUndefined(); // section Galeri tetap memakai gambar besar
  });
});

describe('barber & label kartu galeri', () => {
  const base = { image: '/uploads/gallery/a.webp', altText: 'Fade' };
  const barber = (name: string, isActive = true) => barberSchema.parse({ name, photo: '/uploads/barbers/a.webp', branchSlug: 'bogor-bantarjati', isActive });
  const check = (gallery: unknown[], barbers = [barber('Agus')]) =>
    crossCheck({ ...contentFixture(), barbers, gallery: gallery.map((g) => galleryItemSchema.parse(g)) }).errors.filter((e) => e.file === 'gallery.json');

  it('skema: barber opsional (kosong atau tanpa field diterima), dipangkas, maks. 60 karakter', () => {
    expect(galleryItemSchema.parse(base).barber).toBeUndefined();
    expect(galleryItemSchema.parse({ ...base, barber: '' }).barber).toBe('');
    expect(galleryItemSchema.parse({ ...base, barber: '  Agus ' }).barber).toBe('Agus');
    expect(galleryItemSchema.safeParse({ ...base, barber: 'x'.repeat(61) }).success).toBe(false);
  });

  it('crossCheck: barber yang ada di barbers.json diterima; kosong diterima', () => {
    expect(check([{ ...base, barber: 'Agus' }, { ...base, barber: '' }, base])).toEqual([]);
  });

  it('crossCheck: barber tidak dikenal ditolak dengan pesan Indonesia yang menyebut pilihan', () => {
    const [issue, ...rest] = check([{ ...base, barber: 'Budi' }]);
    expect(rest).toEqual([]);
    expect(issue.message).toBe('barber "Budi" tidak ada di barbers.json (pilihan: Agus)');
    expect(issue.where).toContain('entri #1');
  });

  it('crossCheck: nama harus persis sama (huruf besar/kecil dibedakan)', () => {
    expect(check([{ ...base, barber: 'agus' }])).toHaveLength(1);
  });

  it('crossCheck: barber nonaktif tetap diterima (sama dengan penulis Tips & Trik)', () => {
    expect(check([{ ...base, barber: 'Agus' }], [barber('Agus', false)])).toEqual([]);
  });

  it('buildGallery meneruskan barber (kosong → undefined)', () => {
    const entries = [galleryItemSchema.parse({ ...base, barber: 'Agus', order: 10 }), galleryItemSchema.parse({ ...base, barber: '', order: 20 }), galleryItemSchema.parse({ ...base, order: 30 })] as GalleryEntry[];
    expect(buildGallery(entries, galleryCopy, false).items.map((i) => i.barber)).toEqual(['Agus', undefined, undefined]);
  });

  it('galleryLabel: baris 1 = nama gaya (kosong → gaya rambut), baris 2 = "by <barber>" bila ada', () => {
    expect(galleryLabel({ caption: 'Mullet', styleCategory: 'Crop', barber: 'Agus' })).toEqual({ title: 'Mullet', by: 'by Agus' });
    expect(galleryLabel({ caption: 'Mullet', styleCategory: 'Crop' })).toEqual({ title: 'Mullet', by: undefined });
    expect(galleryLabel({ styleCategory: 'Fade' })).toEqual({ title: 'Fade', by: undefined });
  });
});

describe('showLabel (tampilkan label gaya & barber)', () => {
  const base = { image: '/uploads/gallery/foto-1.webp', altText: 'Deskripsi foto' };

  it('default true bila field tidak ada (data lama); false & true diterima', () => {
    expect(galleryItemSchema.parse(base).showLabel).toBe(true);
    expect(galleryItemSchema.parse({ ...base, showLabel: false }).showLabel).toBe(false);
    expect(galleryItemSchema.parse({ ...base, showLabel: true }).showLabel).toBe(true);
  });

  it('tipe salah ditolak', () => {
    for (const bad of ['false', 'ya', 0, 1, null]) expect(galleryItemSchema.safeParse({ ...base, showLabel: bad }).success, String(bad)).toBe(false);
  });

  it('field lain tetap boleh diisi saat showLabel mati; deskripsi foto tetap wajib', () => {
    const ok = galleryItemSchema.parse({ ...base, showLabel: false, caption: 'Mullet', barber: 'Agus', styleCategory: 'Crop' });
    expect(ok).toMatchObject({ caption: 'Mullet', barber: 'Agus', styleCategory: 'Crop', showLabel: false });
    expect(galleryItemSchema.safeParse({ image: base.image, altText: '', showLabel: false }).success).toBe(false);
  });

  it('buildGallery: data lama tanpa field → showLabel true; false dipertahankan; data lain tidak berubah', () => {
    const entries = [
      { ...raw[0], showLabel: undefined },
      { ...raw[1], showLabel: false, caption: 'Mullet', barber: 'Agus' },
    ] as unknown as GalleryEntry[];
    const { items } = buildGallery(entries, galleryCopy, false);
    expect(items.map((i) => i.showLabel)).toEqual([true, false]);
    expect(items[1]).toMatchObject({ caption: 'Mullet', barber: 'Agus', showInMarquee: true });
  });

  it('galleryAccessibleName: gaya + by barber; gaya saja; barber tanpa nama gaya memakai gaya rambut; tanpa keduanya = deskripsi foto', () => {
    const image = { alt: 'Deskripsi foto' };
    expect(galleryAccessibleName({ caption: 'Mullet', barber: 'Agus', styleCategory: 'Crop', image })).toBe('Mullet by Agus');
    expect(galleryAccessibleName({ caption: 'Mullet', styleCategory: 'Crop', image })).toBe('Mullet');
    expect(galleryAccessibleName({ barber: 'Agus', styleCategory: 'Fade', image })).toBe('Fade by Agus');
    expect(galleryAccessibleName({ styleCategory: 'Lainnya', image })).toBe('Deskripsi foto');
    expect(galleryAccessibleName({ caption: 'Mullet', barber: 'Agus', styleCategory: 'Crop', image })).not.toBe('');
  });

  it('Pages CMS: showLabel boolean default menyala dengan label & deskripsi sesuai permintaan', async () => {
    const { readFileSync } = await import('node:fs');
    const { parse } = await import('yaml');
    const cfg = parse(readFileSync('.pages.yml', 'utf8')) as { content: { path: string; fields: { name: string; label?: string; type: string; default?: unknown; description?: string }[] }[] };
    const f = cfg.content.find((c) => c.path === 'src/content/gallery.json')!.fields.find((x) => x.name === 'showLabel')!;
    expect(f).toMatchObject({ type: 'boolean', default: true, label: 'Tampilkan label (gaya & barber)' });
    expect(f.description).toBe('Matikan bila tulisan gaya dan nama barber sudah ada di dalam gambar, supaya tidak dobel. Deskripsi foto tetap wajib diisi.');
  });
});
