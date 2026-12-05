import { describe, expect, it } from 'vitest';
import { nearestSlide } from '../src/lib/carousel';

describe('nearestSlide', () => {
  it('membulatkan posisi gulir ke slide terdekat', () => {
    expect(nearestSlide(0, 300, 3)).toBe(0);
    expect(nearestSlide(149, 300, 3)).toBe(0);
    expect(nearestSlide(160, 300, 3)).toBe(1);
    expect(nearestSlide(600, 300, 3)).toBe(2);
  });

  it('dijepit ke 0..count-1', () => {
    expect(nearestSlide(900, 300, 3)).toBe(2);
    expect(nearestSlide(-5, 300, 3)).toBe(0);
  });

  it('lebar slide 0 (belum diukur) atau count 0 → 0', () => {
    expect(nearestSlide(10, 0, 3)).toBe(0);
    expect(nearestSlide(10, 300, 0)).toBe(0);
  });
});
