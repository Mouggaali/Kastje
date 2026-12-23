import { describe, expect, it } from 'vitest';
import { softenShadow } from './shadow';

const SIZE = 200;

/** Een vierkant kledingstuk met een doorzichtige rand; `shade` geeft per pixel de grijswaarde. */
function garment(shade: (x: number, y: number) => number) {
  const pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const inside = x >= 20 && x < 180 && y >= 20 && y < 180;
      const v = shade(x, y);
      pixels.set([v, v, v, inside ? 255 : 0], (y * SIZE + x) * 4);
    }
  }
  return pixels;
}
const valueAt = (pixels: Uint8ClampedArray, x: number, y: number) => pixels[(y * SIZE + x) * 4];
const soften = (pixels: Uint8ClampedArray) => {
  softenShadow(pixels, SIZE, SIZE);
  return pixels;
};

describe('softenShadow', () => {
  it('maakt een groot donker vlak lichter en laat de rest zoals hij is', () => {
    const result = soften(garment((x) => (x > 120 ? 60 : 120)));
    expect(valueAt(result, 160, 100)).toBeGreaterThan(90);
    expect(valueAt(result, 160, 100)).toBeLessThanOrEqual(120);
    expect(Math.abs(valueAt(result, 50, 100) - 120)).toBeLessThanOrEqual(3);
  });

  it('laat smalle strepen staan', () => {
    const result = soften(garment((_, y) => (y % 8 < 4 ? 50 : 150)));
    expect(valueAt(result, 100, 104) / valueAt(result, 100, 100)).toBeLessThan(0.45);
  });

  it('laat een kledingstuk met een echt zwart en wit vlak met rust', () => {
    const before = garment((x) => (x > 100 ? 25 : 235));
    expect(soften(before.slice())).toEqual(before);
  });

  it('verandert de doorzichtigheid niet en kan tegen een lege foto', () => {
    const result = soften(garment((x) => (x > 120 ? 60 : 120)));
    expect(result[3]).toBe(0);
    expect(result[(100 * SIZE + 100) * 4 + 3]).toBe(255);
    expect(() => softenShadow(new Uint8ClampedArray(16), 2, 2)).not.toThrow();
  });
});
