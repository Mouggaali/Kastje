// Schaduw op een los kledingstuk zachter maken: het rekenwerk.
//
// Een schaduw (van jou of je telefoon) is een groot, vaag donker vlak. Strepen, naden en logo's zijn juist klein.
// Daarom kijken we per blokje naar de gemiddelde helderheid van de omgeving. Is een groot gebied donkerder dan
// de rest, dan maken we het lichter. Alle details daarbinnen gaan evenveel mee, dus die blijven staan.

/** Aantal blokjes langs de langste kant. */
const GRID = 48;
/** Hoeveel van het verschil we wegwerken: 1 = helemaal vlak, maar dat oogt onnatuurlijk. */
const STRENGTH = 0.75;
/** Meer dan dit maken we nooit lichter (als factor); anders wordt ruis in zwart zichtbaar. */
const MAX_GAIN = 2.2;
/** Grotere verschillen (als factor) komen van de stof zelf, zoals een zwart-wit vlak, en niet van schaduw. */
const MAX_SHADOW = 4;

/** Zoveel mag een pixel boven de normale helderheid van het stuk uitkomen (als logaritme). */
const HEADROOM = 0.2;

/** Helderheid van een pixel, als logaritme: een schaduw is dan overal ongeveer hetzelfde verschil. */
function brightness(pixels: Uint8ClampedArray, i: number): number {
  return Math.log(0.3 * pixels[i] + 0.59 * pixels[i + 1] + 0.11 * pixels[i + 2] + 4);
}

/** Maakt donkere vlekken op het kledingstuk lichter. Past de RGBA-pixels aan; doorzichtige pixels tellen niet mee. */
export function softenShadow(pixels: Uint8ClampedArray, width: number, height: number): void {
  const cell = Math.max(1, Math.max(width, height) / GRID);
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  let sum = new Float32Array(columns * rows);
  let weight = new Float32Array(columns * rows);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (pixels[i + 3] < 200) continue;
      const at = Math.floor(y / cell) * columns + Math.floor(x / cell);
      sum[at] += brightness(pixels, i);
      weight[at]++;
    }
  }
  const covered = weight.slice();
  // Uitsmeren over de buren, zodat het verloop vloeiend is. Het gewicht gaat mee: buiten het stuk telt niets.
  for (let round = 0; round < 3; round++) {
    sum = spread(sum, columns, rows);
    weight = spread(weight, columns, rows);
  }
  const local = sum.map((value, i) => (weight[i] > 0 ? value / weight[i] : 0));

  const inside = [...local.keys()].filter((i) => covered[i] > 0).sort((a, b) => local[a] - local[b]);
  if (inside.length === 0) return;
  const at = (part: number) => local[inside[Math.floor((inside.length - 1) * part)]];
  const lit = at(0.8);
  if (lit - at(0.03) > Math.log(MAX_SHADOW)) return;

  const lift = local.map((value, i) =>
    weight[i] > 0 ? Math.min(Math.log(MAX_GAIN), Math.max(0, lit - value) * STRENGTH) : 0,
  );
  for (let y = 0; y < height; y++) {
    const gy = Math.min(rows - 1, Math.max(0, (y + 0.5) / cell - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(rows - 1, y0 + 1);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (pixels[i + 3] === 0) continue;
      const gx = Math.min(columns - 1, Math.max(0, (x + 0.5) / cell - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(columns - 1, x0 + 1);
      const top = lift[y0 * columns + x0] * (1 - gx + x0) + lift[y0 * columns + x1] * (gx - x0);
      const bottom = lift[y1 * columns + x0] * (1 - gx + x0) + lift[y1 * columns + x1] * (gx - x0);
      // Wat zelf al licht is (een bies, een logo), hoeft niet nog lichter.
      const room = Math.max(0, lit + HEADROOM - brightness(pixels, i));
      const gain = Math.exp(Math.min(room, top * (1 - gy + y0) + bottom * (gy - y0)));
      for (let c = 0; c < 3; c++) pixels[i + c] *= gain;
    }
  }
}

/** Som van elk blokje met zijn directe buren. */
function spread(values: Float32Array, columns: number, rows: number): Float32Array<ArrayBuffer> {
  const result = new Float32Array(values.length);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      let total = 0;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(rows - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(columns - 1, x + 1); nx++) total += values[ny * columns + nx];
      }
      result[y * columns + x] = total;
    }
  }
  return result;
}
