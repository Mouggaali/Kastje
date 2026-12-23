// Achtergrond weghalen: het rekenwerk. Geen AI, geen dienst; alleen kleuren vergelijken.
//
// Werkwijze:
// 1. De rand van de foto is bijna altijd ondergrond. De tint die daar het meest voorkomt, is de vloerkleur.
// 2. Een pixel met dezelfde tint is vloer, ook als hij donkerder is: een schaduw verandert de tint nauwelijks.
// 3. Van wat overblijft is het grootste vlak in het midden het kledingstuk; spullen aan de rand vallen af.
// 4. Gaten (een wit logo, een label) worden gedicht, behalve als je er echt vloer doorheen ziet.
// 5. De rand loopt zacht over, een fractie naar binnen, zodat er geen vloerkleurig randje blijft.

export interface Cutout {
  /** Doorzichtigheid per pixel: 0 = achtergrond, 255 = kledingstuk */
  alpha: Uint8ClampedArray;
  /** Het kader om het kledingstuk */
  box: { x: number; y: number; width: number; height: number };
}

/** Kleiner dan dit deel van de foto: dan hebben we het kledingstuk niet gevonden. */
const MIN_SHARE = 0.03;
/** Groter dan dit deel: dan is er nauwelijks achtergrond herkend. */
const MAX_SHARE = 0.92;
/** Vanaf dit verschil met de vloer hoort een pixel bij het kledingstuk. */
const MIN_CONTRAST = 4;
/**
 * Zoveel moet het kledingstuk als geheel verschillen. Zit het maar net boven de grens (wit op een lichte vloer),
 * dan valt de helft weg en houden we liever de gewone foto. Echte foto's haalden 14 of meer, zo'n mislukking 4.
 */
const MIN_TYPICAL_CONTRAST = 7;
/** Zoveel van de rand moet op de vloer lijken; anders is de ondergrond te druk. */
const MIN_CALM_EDGE = 0.5;

/** Zoekt het kledingstuk in RGBA-pixels. Geeft null als dat niet betrouwbaar lukt. */
export function findGarment(pixels: ArrayLike<number>, width: number, height: number): Cutout | null {
  const total = width * height;
  const channel = (offset: number) => {
    const values = new Float32Array(total);
    for (let i = 0; i < total; i++) values[i] = pixels[i * 4 + offset];
    return blur(values, width, height); // tegen ruis en houtnerf
  };
  const [red, green, blue] = [channel(0), channel(1), channel(2)];
  // Verhoudingen tussen de kleuren (de tint) los van de helderheid.
  const warm = new Float32Array(total);
  const cool = new Float32Array(total);
  const light = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const g = green[i] + 6;
    warm[i] = Math.log((red[i] + 6) / g);
    cool[i] = Math.log((blue[i] + 6) / g);
    light[i] = Math.log(g);
  }

  const edge = edgePixels(width, height);
  const floor = { warm: median(edge, (i) => warm[i]), cool: median(edge, (i) => cool[i]), light: median(edge, (i) => light[i]) };
  const calm = edge.filter(
    (i) =>
      Math.abs(warm[i] - floor.warm) + Math.abs(cool[i] - floor.cool) < 0.2 && Math.abs(light[i] - floor.light) < 0.7,
  );
  if (calm.length < edge.length * MIN_CALM_EDGE) return null;
  // Hoeveel de vloer zelf varieert, met een ondergrens voor heel egale vloeren.
  const spreadWarm = Math.max(0.018, 1.48 * median(calm, (i) => Math.abs(warm[i] - floor.warm)));
  const spreadCool = Math.max(0.03, 1.48 * median(calm, (i) => Math.abs(cool[i] - floor.cool)));

  const contrast = new Float32Array(total);
  const differs = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const tint = Math.hypot((warm[i] - floor.warm) / spreadWarm, (cool[i] - floor.cool) / spreadCool);
    const brightness = light[i] - floor.light;
    const tooDark = brightness < -0.55 ? (-brightness - 0.55) * 7 : 0;
    const tooLight = brightness > 0.3 ? (brightness - 0.3) * 12 : 0;
    contrast[i] = tint * 0.8 + tooDark + tooLight;
    differs[i] = contrast[i] > MIN_CONTRAST ? 1 : 0;
  }

  const cleaned = removeSpecks(differs, width, height);
  const areas = findAreas(cleaned, width, height, 1);
  let garment = 0;
  let bestScore = 0;
  areas.list.forEach((area, id) => {
    const offCenter = Math.hypot(area.sumX / area.size / width - 0.5, area.sumY / area.size / height - 0.5);
    const score = area.size * (1 - offCenter);
    if (score > bestScore) {
      bestScore = score;
      garment = id;
    }
  });
  if (!bestScore) return null;

  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) mask[i] = areas.labels[i] === garment ? 1 : 0;
  fillHoles(mask, differs, width, height);

  const inside: number[] = [];
  for (let i = 0; i < total; i++) if (mask[i]) inside.push(i);
  if (inside.length < total * MIN_SHARE || inside.length > total * MAX_SHARE) return null;
  if (median(inside, (i) => contrast[i]) < MIN_TYPICAL_CONTRAST) return null;

  const soft = blur(blur(Float32Array.from(mask), width, height), width, height);
  const alpha = new Uint8ClampedArray(total);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let i = 0; i < total; i++) {
    const t = Math.min(1, Math.max(0, (soft[i] - 0.5) / 0.4));
    alpha[i] = 255 * t * t * (3 - 2 * t);
    if (alpha[i] === 0) continue;
    const x = i % width;
    const y = (i - x) / width;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { alpha, box: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 } };
}

/** De pixels in een smalle strook langs de rand van de foto. */
function edgePixels(width: number, height: number): number[] {
  const strip = Math.max(1, Math.round(Math.min(width, height) * 0.04));
  const result: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < strip || y < strip || x >= width - strip || y >= height - strip) result.push(y * width + x);
    }
  }
  return result;
}

function median(indices: number[], value: (index: number) => number): number {
  const values = Float32Array.from(indices, value).sort();
  return values[values.length >> 1] ?? 0;
}

/** Gemiddelde met de directe buren (3×3). */
function blur(values: Float32Array, width: number, height: number): Float32Array {
  const rows = new Float32Array(values.length);
  const result = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const before = x > 0 ? x - 1 : 0;
      const after = x < width - 1 ? x + 1 : x;
      rows[row + x] = (values[row + before] + values[row + x] + values[row + after]) / 3;
    }
  }
  for (let y = 0; y < height; y++) {
    const above = (y > 0 ? y - 1 : 0) * width;
    const below = (y < height - 1 ? y + 1 : y) * width;
    for (let x = 0; x < width; x++) result[y * width + x] = (rows[above + x] + rows[y * width + x] + rows[below + x]) / 3;
  }
  return result;
}

/** Twee pixels krimpen en weer groeien: losse stipjes en dunne sprietjes verdwijnen. */
function removeSpecks(mask: Uint8Array, width: number, height: number): Uint8Array {
  const twice = (values: Float32Array) => blur(blur(values, width, height), width, height);
  const shrunk = twice(Float32Array.from(mask)).map((v) => (v > 0.999 ? 1 : 0));
  return Uint8Array.from(twice(shrunk), (v) => (v > 0.001 ? 1 : 0));
}

interface Area {
  size: number;
  sumX: number;
  sumY: number;
  touchesEdge: boolean;
}

/** Aaneengesloten vlakken met de gegeven waarde. Nummer 0 betekent "hoort nergens bij". */
function findAreas(mask: Uint8Array, width: number, height: number, value: 0 | 1) {
  const labels = new Int32Array(mask.length);
  const list = new Map<number, Area>();
  const todo: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== value || labels[start]) continue;
    const id = list.size + 1;
    const area: Area = { size: 0, sumX: 0, sumY: 0, touchesEdge: false };
    list.set(id, area);
    const visit = (i: number) => {
      if (mask[i] !== value || labels[i]) return;
      labels[i] = id;
      todo.push(i);
    };
    visit(start);
    while (todo.length > 0) {
      const i = todo.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      area.size++;
      area.sumX += x;
      area.sumY += y;
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) area.touchesEdge = true;
    }
  }
  return { labels, list };
}

/** Dicht de gaten in het kledingstuk, behalve grotere gaten waar je vloer doorheen ziet (tussen mouw en lijf). */
function fillHoles(mask: Uint8Array, differs: Uint8Array, width: number, height: number): void {
  const { labels, list } = findAreas(mask, width, height, 0);
  const floorPixels = new Uint32Array(list.size + 1);
  for (let i = 0; i < mask.length; i++) if (!differs[i]) floorPixels[labels[i]]++;
  for (let i = 0; i < mask.length; i++) {
    const hole = list.get(labels[i]);
    if (!hole || hole.touchesEdge) continue;
    const showsFloor = hole.size > mask.length * 0.002 && floorPixels[labels[i]] / hole.size > 0.7;
    if (!showsFloor) mask[i] = 1;
  }
}
