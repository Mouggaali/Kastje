import { describe, expect, it } from 'vitest';
import { findGarment } from './cutout';

type Color = [number, number, number];
const FLOOR: Color = [205, 180, 150];
const NAVY: Color = [35, 45, 80];
const W = 120;
const H = 160;

/** Een nagemaakte foto: een ondergrond met rechthoeken erop. */
function photo(floor: (x: number, y: number) => Color, ...rects: [number, number, number, number, Color][]) {
  const pixels = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let color = floor(x, y);
      for (const [left, top, right, bottom, c] of rects) if (x >= left && x < right && y >= top && y < bottom) color = c;
      pixels.set([...color, 255], (y * W + x) * 4);
    }
  }
  return pixels;
}
const plain = () => FLOOR;
const shirt: [number, number, number, number, Color] = [30, 40, 90, 120, NAVY];
const alphaAt = (result: ReturnType<typeof findGarment>, x: number, y: number) => result?.alpha[y * W + x];

describe('findGarment', () => {
  it('houdt het kledingstuk over en maakt de vloer doorzichtig', () => {
    const result = findGarment(photo(plain, shirt), W, H);
    expect(alphaAt(result, 60, 80)).toBe(255);
    expect(alphaAt(result, 10, 10)).toBe(0);
    expect(alphaAt(result, 100, 80)).toBe(0);
    // Het kader sluit aan op het stuk, op een paar pixels na.
    expect(Math.abs(result!.box.x - 30)).toBeLessThanOrEqual(2);
    expect(Math.abs(result!.box.width - 60)).toBeLessThanOrEqual(4);
    expect(Math.abs(result!.box.height - 80)).toBeLessThanOrEqual(4);
  });

  it('ziet een schaduw op de vloer als vloer', () => {
    const shaded = (x: number): Color => (x > 95 ? [123, 108, 90] : FLOOR);
    expect(alphaAt(findGarment(photo(shaded, shirt), W, H), 108, 80)).toBe(0);
  });

  it('laat spullen aan de rand weg', () => {
    const result = findGarment(photo(plain, shirt, [0, 0, 18, 25, [40, 40, 40]]), W, H);
    expect(alphaAt(result, 6, 8)).toBe(0);
    expect(alphaAt(result, 60, 80)).toBe(255);
  });

  it('dicht een klein logo, maar laat een groot gat met vloer open', () => {
    const logo = findGarment(photo(plain, shirt, [57, 60, 62, 65, FLOOR]), W, H);
    expect(alphaAt(logo, 59, 62)).toBe(255);
    const gap = findGarment(photo(plain, shirt, [50, 70, 75, 100, FLOOR]), W, H);
    expect(alphaAt(gap, 62, 85)).toBe(0);
  });

  it('geeft null als er niets te vinden is of de ondergrond te druk is', () => {
    expect(findGarment(photo(plain), W, H)).toBeNull();
    // Bijna dezelfde kleur als de vloer
    expect(findGarment(photo(plain, [30, 40, 90, 120, [215, 190, 160]]), W, H)).toBeNull();
    // Net genoeg anders om stukjes te vinden, maar niet genoeg om op te vertrouwen
    expect(findGarment(photo(plain, [30, 40, 90, 120, [205, 180, 172]]), W, H)).toBeNull();
    const palette: Color[] = [[200, 40, 40], [40, 160, 60], [50, 70, 200], [240, 220, 60]];
    const busy = (x: number, y: number) => palette[(Math.floor(x / 10) + Math.floor(y / 10)) % 4];
    expect(findGarment(photo(busy, shirt), W, H)).toBeNull();
  });
});
