// Herkent de hoofdkleur van een kledingstuk op een foto – helemaal op je eigen apparaat.
//
// Werkwijze:
// 1. Neem het midden van de foto (daar zit meestal het kledingstuk, niet de achtergrond).
// 2. Verklein dat tot 40×40 pixels.
// 3. Deel de pixels in grove kleurgroepen in en neem de grootste groep.
// 4. Zoek in onze kleurenlijst de kleur die daar het dichtst bij ligt.
import { colorInfo, COLORS, type ColorOption } from '../outfit/colors';

export type Rgb = [number, number, number];

/** Deel van de foto (in het midden) dat we bekijken. */
const CENTER_PART = 0.6;
const SAMPLE_SIZE = 40;

/**
 * Bepaalt de meest voorkomende kleur in een lijst RGBA-pixels
 * (zoals canvas.getImageData die geeft: r, g, b, a, r, g, b, a, …).
 */
export function pickDominant(pixels: ArrayLike<number>): Rgb {
  const groups = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue; // doorzichtige pixels overslaan
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    // 8 niveaus per kleurkanaal → 512 grove groepen
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const group = groups.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    group.count += 1;
    group.r += r;
    group.g += g;
    group.b += b;
    groups.set(key, group);
  }
  let biggest: { count: number; r: number; g: number; b: number } | undefined;
  for (const group of groups.values()) {
    if (!biggest || group.count > biggest.count) biggest = group;
  }
  if (!biggest) return [128, 128, 128];
  return [biggest.r / biggest.count, biggest.g / biggest.count, biggest.b / biggest.count].map(Math.round) as Rgb;
}

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Afstand tussen twee kleuren, zoals het oog die ongeveer ervaart
 * ("redmean"-formule: eenvoudig, maar beter dan gewone RGB-afstand).
 */
export function colorDistance([r1, g1, b1]: Rgb, [r2, g2, b2]: Rgb): number {
  const meanRed = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + meanRed / 256) * dr * dr + 4 * dg * dg + (2 + (255 - meanRed) / 256) * db * db);
}

/** Vanaf deze verhouding tussen blauw en de rest is iets donkers navy. Gemeten op foto's: zwart 1,3 en navy 1,6. */
const NAVY_RATIO = 1.42;
/** En zoveel moet blauw er minstens bovenuit steken; in bijna-zwart is een klein verschil alleen ruis. */
const NAVY_EXTRA = 9;

/**
 * Is deze donkere kleur eigenlijk navy? Op een foto zijn navy en zwart bijna even donker,
 * dus de gewone kleurafstand ziet het verschil niet. De verhouding tussen de kleuren wel.
 */
function isDarkNavy([r, g, b]: Rgb): boolean {
  const rest = (r + g) / 2;
  // Meer rood dan groen is eerder donkerpaars dan navy.
  return b - rest >= NAVY_EXTRA && (b + 4) / (rest + 4) >= NAVY_RATIO && r <= g + 4;
}

/** De kleur uit onze lijst die het dichtst bij `rgb` ligt. */
export function nearestColor(rgb: Rgb): ColorOption {
  let best = COLORS[0];
  let bestDistance = Infinity;
  for (const color of COLORS) {
    const distance = colorDistance(rgb, hexToRgb(color.hex));
    if (distance < bestDistance) {
      best = color;
      bestDistance = distance;
    }
  }
  return best.id === 'zwart' && isDarkNavy(rgb) ? colorInfo('navy') : best;
}

/** Navy en zwart lopen op een foto in elkaar over (plooien, schaduw); samen zijn ze geen echte tweede kleur. */
function looksAlike(a: string, b: string): boolean {
  return (a === 'navy' && b === 'zwart') || (a === 'zwart' && b === 'navy');
}

/** Een tweede kleur telt pas mee als die minstens zo'n groot deel van het midden van de foto beslaat. */
const SECOND_COLOR_SHARE = 0.2;

/**
 * De twee meest voorkomende kleuren uit onze lijst.
 * Elke pixel telt voor de dichtstbijzijnde kleur uit de lijst; zo tellen tinten van
 * hetzelfde wit (in licht en schaduw) samen als "wit".
 */
export function pickTopColorIds(pixels: ArrayLike<number>): { primary: string; secondary?: string } {
  const ranked = rankColorIds(pixels);
  if (ranked.length === 0) return { primary: nearestColor([128, 128, 128]).id };
  const [primary] = ranked[0];
  const second = ranked.slice(1).find(([id]) => !looksAlike(id, primary));
  return second && second[1] >= SECOND_COLOR_SHARE ? { primary, secondary: second[0] } : { primary };
}

/** Alle kleuren uit onze lijst met hun aandeel (0–1), van groot naar klein. */
function rankColorIds(pixels: ArrayLike<number>): [string, number][] {
  const counts = new Map<string, number>();
  let total = 0;
  // Per groep van gelijke kleuren eenmaal de dichtstbijzijnde kleur opzoeken (sneller dan per pixel).
  const cache = new Map<number, string>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const key = ((pixels[i] >> 3) << 10) | ((pixels[i + 1] >> 3) << 5) | (pixels[i + 2] >> 3);
    let id = cache.get(key);
    if (!id) {
      id = nearestColor([pixels[i], pixels[i + 1], pixels[i + 2]]).id;
      cache.set(key, id);
    }
    counts.set(id, (counts.get(id) ?? 0) + 1);
    total++;
  }
  return [...counts.entries()].map(([id, n]): [string, number] => [id, n / total]).sort((a, b) => b[1] - a[1]);
}

/** Pixels uit het midden van de foto (40×40), waar meestal het kledingstuk zit. */
async function centerPixels(photo: Blob): Promise<Uint8ClampedArray> {
  const bitmap = await createImageBitmap(photo);
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is niet beschikbaar');
  // Niet vervagen bij het verkleinen: dan houden dunne strepen hun echte kleuren.
  context.imageSmoothingEnabled = false;
  const margin = (1 - CENTER_PART) / 2;
  context.drawImage(
    bitmap,
    bitmap.width * margin,
    bitmap.height * margin,
    bitmap.width * CENTER_PART,
    bitmap.height * CENTER_PART,
    0,
    0,
    SAMPLE_SIZE,
    SAMPLE_SIZE,
  );
  bitmap.close();
  return context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
}

/** Herkent de hoofdkleur en, als die er duidelijk is, een tweede kleur (bijv. bij strepen). */
export async function detectColors(photo: Blob): Promise<{ primary: ColorOption; secondary?: ColorOption }> {
  const pixels = await centerPixels(photo);
  const primary = nearestColor(pickDominant(pixels));
  // De tweede kleur: de grootste kleur die níét de hoofdkleur is (met dezelfde telling, zodat ze niet botsen).
  const second = rankColorIds(pixels).find(
    ([id, share]) => id !== primary.id && !looksAlike(id, primary.id) && share >= SECOND_COLOR_SHARE,
  );
  return { primary, secondary: second ? colorInfo(second[0]) : undefined };
}

/** Herkent de hoofdkleur van een foto en geeft de dichtstbijzijnde kleur uit de lijst. */
export async function detectColor(photo: Blob): Promise<ColorOption> {
  return nearestColor(pickDominant(await centerPixels(photo)));
}
