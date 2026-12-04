/**
 * Section Testimoni di beranda: maksimal TESTIMONIALS_MAX (5) testimoni aktif menurut Urutan, dan tujuan tombol
 * "Lihat semua ulasan" (/review/ hanya bila halaman itu benar-benar ada). Data uji, bukan isi CMS.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { REVIEW_PAGE_PATH, reviewWidgetActive } from '../src/content/reviewPage';
import { settingsSchema } from '../src/content/schema';
import { TESTIMONIALS_MAX, testimonialsCopy, testimonialsCta } from '../src/content/testimonials';
import { buildTestimonials } from '../src/lib/contentTransforms';
import type { CmsField } from './helpers/pagesCms';
import { rawFixture } from './helpers/contentFixture';

const settings = settingsSchema.parse({ ...rawFixture.settings, stats: { reviewsUrl: 'https://www.google.com/maps/uji' } });
const entry = (author: string, order: number, extra: Record<string, unknown> = {}) => ({ author, rating: 5, text: `Ulasan uji ${author}`, source: 'Google', order, ...extra });
const build = (entries: ReturnType<typeof entry>[]) => buildTestimonials(entries as never, testimonialsCopy, settings).items.map((i) => i.author);

describe('batas 5 testimoni di beranda', () => {
  it('konstanta = 5', () => expect(TESTIMONIALS_MAX).toBe(5));

  it('7 aktif → 5 pertama menurut Urutan, bukan menurut urutan di berkas', () => {
    const entries = [7, 2, 1, 6, 4, 3, 5].map((n) => entry(`U${n}`, n * 10));
    expect(build(entries)).toEqual(['U1', 'U2', 'U3', 'U4', 'U5']);
  });

  it('yang dinonaktifkan tidak dihitung (Urutan kecil sekalipun); isActive kosong dianggap aktif', () => {
    const entries = [entry('Mati', 0, { isActive: false }), ...[1, 2, 3, 4, 5, 6].map((n) => entry(`U${n}`, n, n === 3 ? {} : { isActive: true }))];
    expect(build(entries)).toEqual(['U1', 'U2', 'U3', 'U4', 'U5']);
  });

  it('Urutan sama → urutan di berkas', () => {
    expect(build(['A', 'B', 'C', 'D', 'E', 'F'].map((n) => entry(n, 0)))).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('kurang dari 5 → semuanya; kosong → kosong; tepat 5 → 5', () => {
    expect(build([entry('A', 2), entry('B', 1)])).toEqual(['B', 'A']);
    expect(build([])).toEqual([]);
    expect(build([1, 2, 3, 4, 5].map((n) => entry(`U${n}`, n)))).toHaveLength(5);
  });

  it('ringkasan rating tidak berubah oleh pemotongan', () => {
    const s = settingsSchema.parse({ ...rawFixture.settings, stats: { rating: '4.9', showRating: true, reviewCount: 300, showReviewCount: true } });
    const out = buildTestimonials([1, 2, 3, 4, 5, 6, 7].map((n) => entry(`U${n}`, n)) as never, testimonialsCopy, s);
    expect(out.items).toHaveLength(5);
    expect(out.summary).toMatchObject({ rating: 4.9, ratingDisplay: '4,9', reviewCountLabel: 'dari 300 ulasan Google' });
  });
});

describe('tujuan tombol "Lihat semua ulasan"', () => {
  const GOOGLE = 'https://www.google.com/maps/uji';

  it('halaman Review aktif + ID widget → /review/ internal (tab sama)', () => {
    expect(testimonialsCta({ reviewPage: true, widgetId: '25733790', googleUrl: GOOGLE })).toEqual({ href: REVIEW_PAGE_PATH, external: false });
    expect(testimonialsCta({ reviewPage: true, widgetId: '25733790' })).toEqual({ href: '/review/', external: false });
  });

  it('halaman mati → link Google eksternal, tidak pernah /review/', () => {
    expect(testimonialsCta({ reviewPage: false, widgetId: '25733790', googleUrl: GOOGLE })).toEqual({ href: GOOGLE, external: true });
  });

  it('halaman aktif tanpa ID widget → link Google (halaman tanpa widget tidak dipromosikan)', () => {
    expect(testimonialsCta({ reviewPage: true, widgetId: '', googleUrl: GOOGLE })).toEqual({ href: GOOGLE, external: true });
  });

  it('tanpa halaman dan tanpa link Google → tanpa tombol', () => {
    expect(testimonialsCta({ reviewPage: false, widgetId: '' })).toBeUndefined();
    expect(testimonialsCta({ reviewPage: true, widgetId: '' })).toBeUndefined();
  });

  it('syarat sama dengan reviewWidgetActive (sumber kebenaran halaman /review/)', () => {
    for (const showReviewPage of [true, false]) {
      for (const reviewWidgetId of ['25733790', '', 'abc']) {
        const s = { showReviewPage, reviewWidgetId };
        const widgetId = reviewWidgetId === 'abc' ? '' : reviewWidgetId;
        expect(testimonialsCta({ reviewPage: showReviewPage, widgetId, googleUrl: 'https://g.test/x' })?.external === false, JSON.stringify(s)).toBe(reviewWidgetActive(s));
      }
    }
  });
});

describe('Pages CMS: deskripsi Testimoni', () => {
  const cfg = parse(readFileSync('.pages.yml', 'utf8')) as { content: { path: string; description?: string; fields: (CmsField & { description?: string })[] }[] };
  it('menyebut batas 5 (menurut Urutan) dan larangan mengarang', () => {
    const t = cfg.content.find((c) => c.path === 'src/content/testimonials.json')!;
    expect(t.description).toMatch(/hanya 5 testimoni pertama/i);
    expect(t.fields.find((f) => f.name === 'order')!.description).toMatch(/5 pertama/);
    expect(t.fields.find((f) => f.name === 'text')!.description).toMatch(/apa adanya.*Jangan mengarang/);
    expect(t.fields.find((f) => f.name === 'text')!.description).toMatch(/campuran bintang/);
  });

  it('showTestimonials tetap default mati', () => {
    const s = cfg.content.find((c) => c.path === 'src/content/settings.json')!;
    expect(s.fields.find((f) => f.name === 'showTestimonials')).toMatchObject({ type: 'boolean', default: false });
  });
});
