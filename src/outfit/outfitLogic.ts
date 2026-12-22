/**
 * Outfitlogica van Kastje.
 *
 * Deze module weet niets van React of opslag: je geeft er kleding, weer en
 * draaggeschiedenis in, en je krijgt een outfit met uitleg terug.
 *
 * Werkwijze in het kort:
 * 1. Bepaal het gewenste warmteniveau (1–5) uit de gevoelstemperatuur en de wind.
 * 2. Bepaal of er een jas nodig is (koud, regen of veel wind).
 * 3. Geef elk kandidaat-kledingstuk een strafscore: hoe lager, hoe beter.
 * 4. Kies per onderdeel het stuk met de laagste score dat geen kleurclash geeft.
 */
import {
  OCCASIONS,
  type AccessoryType,
  type Category,
  type ClothingItem,
  type DayWeather,
  type Occasion,
  type OutfitVote,
  type SavedOutfit,
  type WearLogEntry,
} from '../types';
import { colorsClash, itemColors } from './colors';
import { harmonyScore, type Harmony } from './harmony';

// ---------- Instellingen (hier kun je aan draaien) ----------

/** Vanaf deze kans op neerslag (%) rekenen we met regen. */
export const RAIN_THRESHOLD = 40;
/** Vanaf deze windsnelheid (km/u) is het "veel wind". */
export const WIND_THRESHOLD = 30;
/** Onder deze gevoelstemperatuur (°C) hoort er een jas bij. */
export const JACKET_BELOW = 15;
/** Stukken die je in zoveel dagen vóór de gekozen dag droeg, komen achteraan. */
export const RECENT_DAYS = 3;

const PENALTY = {
  /** per warmteniveau verschil met wat het weer vraagt */
  warmthStep: 10,
  /** jas of schoenen niet waterdicht terwijl het regent */
  notWaterproof: 25,
  /**
   * de afgelopen dagen al gedragen: groter dan één stap warmteverschil, zodat iets
   * anders voorgaat, maar kleiner dan "past niet bij het weer" (bijv. geen
   * waterdichte schoenen bij regen)
   */
  wornRecently: 30,
  /** zat in de vorige suggestie (voor "Andere suggestie") */
  inPreviousSuggestion: 8,
  /** maximale willekeurige variatie, zodat suggesties niet altijd gelijk zijn */
  randomness: 6,
  /** niet gelabeld voor de gekozen gelegenheid (bijv. sportschoenen naar je werk) */
  wrongOccasion: 30,
  /** per harmoniepunt onder de 100 */
  perHarmonyPoint: 0.3,
  /** per keer dat twee stukken samen in een 👎-outfit zaten */
  dislikedPair: 12,
  /** per keer dat twee stukken samen in een 👍-outfit zaten (bonus, dus negatief) */
  likedPair: -6,
};

// ---------- Types ----------

export type Slot = 'top' | 'bottom' | 'shoes' | 'jacket';

export interface Outfit extends OutfitPieces {
  needsJacket: boolean;
  /** Onderdelen waarvoor niets in de kast lag, bijv. ["jas"] */
  missing: string[];
  explanation: string;
  harmony: Harmony;
}

export interface SuggestOptions {
  items: ClothingItem[];
  weather: DayWeather;
  wearLog: WearLogEntry[];
  /** De dag waarvoor de outfit is, als "JJJJ-MM-DD" */
  date: string;
  /** De vorige suggestie: die stukken krijgen een kleine straf, zodat je iets anders ziet. */
  avoid?: Outfit | null;
  /** Voor welke gelegenheid (werk, sport, …) */
  occasion?: Occasion | null;
  /** Dit stuk moet erin; de rest wordt eromheen gekozen. */
  anchor?: ClothingItem | null;
  /** Je 👍 en 👎 op eerdere suggesties */
  votes?: OutfitVote[];
  /** Extra strafpunten per stuk, bijv. voor kleding die op reis al vaak genoeg gedragen is */
  extraPenalty?: (item: ClothingItem) => number;
  /** Te vervangen in tests, zodat de uitkomst voorspelbaar is. */
  random?: () => number;
}

/** De losse stukken van een outfit: de vier vaste onderdelen, eventueel een laag en accessoires. */
export type OutfitPieces = Partial<Record<Slot, ClothingItem>> & {
  /** Shirt onder de trui */
  layer?: ClothingItem;
  accessories?: ClothingItem[];
};

/** Dezelfde outfit, maar met alleen ids (zoals bewaarde en geplande outfits ze opslaan). */
export type OutfitIds = Partial<Record<Slot | 'layer', string>> & { accessories?: string[] };

export const SLOTS: Slot[] = ['top', 'bottom', 'shoes', 'jacket'];

/** Een jurk telt als onderstuk, maar er hoort geen bovenstuk bij (zie `suggestOutfit`). */
export const SLOT_CATEGORIES: Record<Slot, Category[]> = {
  top: ['shirt', 'trui'],
  bottom: ['broek', 'rok', 'jurk'],
  shoes: ['schoenen'],
  jacket: ['jas'],
};

export const SLOT_NAMES: Record<Slot, string> = {
  top: 'bovenstuk',
  bottom: 'onderstuk',
  shoes: 'schoenen',
  jacket: 'jas',
};

// ---------- Weerregels ----------

/** Gevoelstemperatuur → warmteniveau 1 (heel licht) t/m 5 (heel warm). Wind maakt het een niveau warmer. */
export function targetWarmth(feelsLike: number, windSpeed: number): number {
  let level: number;
  if (feelsLike > 22) level = 1;
  else if (feelsLike >= 17) level = 2;
  else if (feelsLike >= 11) level = 3;
  else if (feelsLike >= 5) level = 4;
  else level = 5;
  if (windSpeed >= WIND_THRESHOLD) level += 1;
  return Math.min(5, level);
}

export function weatherConditions(weather: DayWeather) {
  const rainy = weather.rainChance >= RAIN_THRESHOLD;
  const windy = weather.windSpeed >= WIND_THRESHOLD;
  const cold = weather.feelsLike < JACKET_BELOW;
  return { rainy, windy, cold, needsJacket: rainy || windy || cold };
}

// ---------- Datums en draaggeschiedenis ----------

export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

/** Gedragen in de RECENT_DAYS dagen vóór `date` (de dag zelf telt niet mee). */
export function wornRecently(itemId: string, wearLog: WearLogEntry[], date: string): boolean {
  const from = addDays(date, -RECENT_DAYS);
  return wearLog.some((entry) => entry.date >= from && entry.date < date && entry.itemIds.includes(itemId));
}

// ---------- Leren van 👍 en 👎 ----------

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Hoe goed passen twee stukken volgens jouw eerdere 👍 en 👎?
 * Geeft per paar strafpunten (positief = vaker afgekeurd, negatief = vaker goedgekeurd).
 */
export function pairAffinity(votes: OutfitVote[]): Map<string, number> {
  const affinity = new Map<string, number>();
  for (const vote of votes) {
    const points = vote.vote === 1 ? PENALTY.likedPair : PENALTY.dislikedPair;
    for (let i = 0; i < vote.itemIds.length; i++) {
      for (let j = i + 1; j < vote.itemIds.length; j++) {
        const key = pairKey(vote.itemIds[i], vote.itemIds[j]);
        affinity.set(key, (affinity.get(key) ?? 0) + points);
      }
    }
  }
  return affinity;
}

/** In welk onderdeel hoort een kledingstuk? (Accessoires horen nergens bij.) */
export function slotOf(item: Pick<ClothingItem, 'category'>): Slot | undefined {
  return SLOTS.find((slot) => SLOT_CATEGORIES[slot].includes(item.category));
}

// ---------- Kiezen ----------

interface ScoreContext {
  target: number;
  rainy: boolean;
  wearLog: WearLogEntry[];
  date: string;
  avoidIds: Set<string>;
  occasion?: Occasion | null;
  affinity: Map<string, number>;
  extraPenalty?: (item: ClothingItem) => number;
  random: () => number;
}

/** Strafscore voor één stuk, gegeven wat al gekozen is: hoe lager, hoe beter het past. */
function score(item: ClothingItem, slot: Slot, ctx: ScoreContext, chosen: ClothingItem[]): number {
  let points = Math.abs(item.warmth - ctx.target) * PENALTY.warmthStep;
  const needsWaterproof = ctx.rainy && (slot === 'jacket' || slot === 'shoes');
  if (needsWaterproof && !item.waterproof) points += PENALTY.notWaterproof;
  if (wornRecently(item.id, ctx.wearLog, ctx.date)) points += PENALTY.wornRecently;
  if (ctx.avoidIds.has(item.id)) points += PENALTY.inPreviousSuggestion;
  if (ctx.occasion && !item.occasions?.includes(ctx.occasion)) points += PENALTY.wrongOccasion;
  points += (100 - harmonyScore([...chosen, item]).score) * PENALTY.perHarmonyPoint;
  for (const other of chosen) points += ctx.affinity.get(pairKey(item.id, other.id)) ?? 0;
  points += ctx.extraPenalty?.(item) ?? 0;
  points += ctx.random() * PENALTY.randomness;
  return points;
}

interface Ranked {
  item: ClothingItem;
  points: number;
}

/** Beste stuk voor een onderdeel, gegeven wat al gekozen is. */
function pickForSlot(
  items: ClothingItem[],
  slot: Slot,
  ctx: ScoreContext,
  chosen: ClothingItem[],
): Ranked | undefined {
  const ranked = items
    .filter((item) => SLOT_CATEGORIES[slot].includes(item.category))
    .map((item) => ({ item, points: score(item, slot, ctx, chosen) }))
    .sort((a, b) => a.points - b.points);
  // Harde regel: liefst geen twee felle kleuren; lukt dat niet, dan toch het beste stuk.
  const colors = chosen.flatMap(itemColors);
  return ranked.find(({ item }) => !colorsClash([...colors, ...itemColors(item)])) ?? ranked[0];
}

/**
 * Boven- en onderstuk kiezen, of een jurk die allebei vervangt.
 * Wat al gekozen (vastgezet) is, blijft staan. De jurk wint als hij beter scoort dan
 * boven- en onderstuk gemiddeld, of als je geen compleet setje hebt.
 */
function pickBody(items: ClothingItem[], ctx: ScoreContext, chosen: OutfitPieces): Pick<OutfitPieces, 'top' | 'bottom'> {
  if (chosen.bottom?.category === 'jurk') return {};
  const already = outfitItems(chosen);
  const separates = items.filter((i) => i.category !== 'jurk');
  const top = chosen.top ? undefined : pickForSlot(separates, 'top', ctx, already);
  const bottom = chosen.bottom ? undefined : pickForSlot(separates, 'bottom', ctx, top ? [...already, top.item] : already);

  if (!chosen.top && !chosen.bottom) {
    const dress = pickForSlot(items.filter((i) => i.category === 'jurk'), 'bottom', ctx, already);
    if (dress && (!top || !bottom || dress.points < (top.points + bottom.points) / 2)) return { bottom: dress.item };
  }
  return { ...(top && { top: top.item }), ...(bottom && { bottom: bottom.item }) };
}

/** De hoofdstukken (zonder accessoires) in vaste volgorde: boven, laag, onder, schoenen, jas. */
export function mainItems(outfit: OutfitPieces | null | undefined): ClothingItem[] {
  if (!outfit) return [];
  return [outfit.top, outfit.layer, outfit.bottom, outfit.shoes, outfit.jacket].filter(
    (item): item is ClothingItem => item !== undefined,
  );
}

/** Alle stukken van een outfit, inclusief accessoires. */
export function outfitItems(outfit: OutfitPieces | null | undefined): ClothingItem[] {
  if (!outfit) return [];
  return [...mainItems(outfit), ...(outfit.accessories ?? [])];
}

/** Stukken → ids, om te bewaren of te vergelijken. */
export function piecesToIds(pieces: OutfitPieces | null | undefined): OutfitIds {
  const ids: OutfitIds = {};
  if (!pieces) return ids;
  for (const slot of [...SLOTS, 'layer'] as const) if (pieces[slot]) ids[slot] = pieces[slot]!.id;
  if (pieces.accessories?.length) ids.accessories = pieces.accessories.map((i) => i.id);
  return ids;
}

/** Zijn twee outfits (als ids) precies hetzelfde? De volgorde van accessoires telt niet. */
export function sameOutfit(a: OutfitIds, b: OutfitIds): boolean {
  const sameSlots = ([...SLOTS, 'layer'] as const).every((slot) => a[slot] === b[slot]);
  const accA = [...(a.accessories ?? [])].sort().join();
  const accB = [...(b.accessories ?? [])].sort().join();
  return sameSlots && accA === accB;
}

/** Bewaarde of geplande outfit (met ids) → de echte kledingstukken. Verwijderde stukken vallen weg. */
export function resolveSavedOutfit(saved: OutfitIds, items: ClothingItem[]): OutfitPieces {
  const find = (id?: string) => (id ? items.find((i) => i.id === id) : undefined);
  const pieces: OutfitPieces = {};
  for (const slot of [...SLOTS, 'layer'] as const) {
    const item = find(saved[slot]);
    if (item) pieces[slot] = item;
  }
  const accessories = (saved.accessories ?? []).map(find).filter((i): i is ClothingItem => i !== undefined);
  if (accessories.length > 0) pieces.accessories = accessories;
  return pieces;
}

/** Een vooraf gekozen outfit (bewaard of gepland) als volledige Outfit, met uitleg en harmonie. */
export function outfitFromPieces(pieces: OutfitPieces, weather: DayWeather): Outfit {
  return {
    ...pieces,
    needsJacket: weatherConditions(weather).needsJacket,
    missing: [],
    explanation: explain(weather, pieces),
    harmony: harmonyScore(outfitItems(pieces)),
  };
}

/** Hoeveel stukken van een bewaarde outfit niet meer in de kast zitten. */
export function missingFromSaved(saved: SavedOutfit, items: ClothingItem[]): number {
  const ids = [...([...SLOTS, 'layer'] as const).map((slot) => saved[slot]), ...(saved.accessories ?? [])];
  return ids.filter((id) => id && !items.some((i) => i.id === id)).length;
}

// ---------- Laagjes en accessoires ----------

/** Onder deze gevoelstemperatuur gaat er een shirt onder de trui. */
export const LAYER_BELOW = 8;
/** Bij zoveel graden verschil tussen ochtend en middag: laagjes die je uit kunt doen. */
export const LAYER_SWING = 8;

/** Welke accessoires het weer vraagt, met de reden erbij. */
export function wantedAccessories(weather: DayWeather, jacket?: ClothingItem): { type: AccessoryType; reason: string }[] {
  const wanted: { type: AccessoryType; reason: string }[] = [];
  const sunny = weather.weatherCode <= 1;
  if (weather.feelsLike < 5) {
    wanted.push({ type: 'sjaal', reason: 'tegen de kou' }, { type: 'muts', reason: 'tegen de kou' });
  }
  if (weather.feelsLike < 2) wanted.push({ type: 'handschoenen', reason: 'tegen de kou' });
  if (sunny && weather.feelsLike > 15) wanted.push({ type: 'zonnebril', reason: 'tegen de zon' });
  if (sunny && weather.feelsLike > 22) wanted.push({ type: 'pet', reason: 'tegen de zon' });
  if (weatherConditions(weather).rainy && !jacket?.waterproof) wanted.push({ type: 'paraplu', reason: 'voor de regen' });
  return wanted;
}

/** Kiest per gewenst type het accessoire dat qua kleur het best bij de outfit past. */
function pickAccessories(
  items: ClothingItem[],
  wanted: { type: AccessoryType }[],
  outfit: ClothingItem[],
  random: () => number,
): ClothingItem[] {
  const picked: ClothingItem[] = [];
  for (const { type } of wanted) {
    const best = items
      .filter((i) => i.category === 'accessoire' && i.accessoryType === type)
      .map((item) => ({ item, points: -harmonyScore([...outfit, ...picked, item]).score + random() * 3 }))
      .sort((a, b) => a.points - b.points)[0];
    if (best) picked.push(best.item);
  }
  return picked;
}

/** Stelt een complete outfit samen voor het opgegeven weer. */
export function suggestOutfit(options: SuggestOptions): Outfit {
  const { items, weather, wearLog, date, avoid, occasion, anchor, votes = [], extraPenalty, random = Math.random } = options;
  const conditions = weatherConditions(weather);
  const ctx: ScoreContext = {
    target: targetWarmth(weather.feelsLike, weather.windSpeed),
    rainy: conditions.rainy,
    wearLog,
    date,
    avoidIds: new Set(outfitItems(avoid).map((item) => item.id)),
    occasion,
    affinity: pairAffinity(votes),
    extraPenalty,
    random,
  };

  const chosen: OutfitPieces = {};
  const missing: string[] = [];

  // Een vastgezet stuk gaat er altijd in; de rest wordt eromheen gekozen (ook qua kleur).
  // Een accessoire hoort bij geen vast onderdeel, dus dat gaat bij de accessoires.
  const anchorSlot = anchor ? slotOf(anchor) : undefined;
  const anchorAccessory = anchor?.category === 'accessoire' ? anchor : undefined;
  if (anchor && anchorSlot) chosen[anchorSlot] = anchor;
  if (anchorAccessory) chosen.accessories = [anchorAccessory];

  // De jas eerst: die is bij slecht weer het belangrijkst, de rest past zich qua kleur aan.
  const fill = (slot: Slot) => {
    if (!chosen[slot]) chosen[slot] = pickForSlot(items, slot, ctx, outfitItems(chosen))?.item;
    if (!chosen[slot]) missing.push(SLOT_NAMES[slot]);
  };
  if (conditions.needsJacket) fill('jacket');
  Object.assign(chosen, pickBody(items, ctx, chosen));
  if (!chosen.top && chosen.bottom?.category !== 'jurk') missing.push(SLOT_NAMES.top);
  if (!chosen.bottom) missing.push(SLOT_NAMES.bottom);
  fill('shoes');

  // Laag: een licht shirt onder de trui als het koud is, of als het tussen ochtend en middag flink scheelt.
  const swing = weather.feelsLikeMax - weather.feelsLikeMin;
  if (chosen.top?.category === 'trui' && (weather.feelsLike < LAYER_BELOW || swing >= LAYER_SWING)) {
    const shirts = items.filter((i) => i.category === 'shirt');
    const layer = pickForSlot(shirts, 'top', { ...ctx, target: 2 }, outfitItems(chosen));
    if (layer) chosen.layer = layer.item;
  }

  // Accessoires die het weer vraagt (sjaal, muts, zonnebril, paraplu, …), als je ze hebt.
  // (Een vastgezet accessoire vervangt de automatische keuze van hetzelfde soort.)
  const wanted = wantedAccessories(weather, chosen.jacket).filter((w) => w.type !== anchorAccessory?.accessoryType);
  const accessories = [
    ...(anchorAccessory ? [anchorAccessory] : []),
    ...pickAccessories(items, wanted, outfitItems(chosen), random),
  ];
  if (accessories.length > 0) chosen.accessories = accessories;

  let explanation = explain(weather, chosen);
  if (anchor) explanation += ` Rond je ${anchor.name.toLowerCase()} gebouwd.`;
  if (occasion) {
    const label = OCCASIONS.find((o) => o.value === occasion)?.label.toLowerCase();
    const notLabelled = outfitItems(chosen).filter((i) => !i.occasions?.includes(occasion));
    explanation +=
      notLabelled.length > 0
        ? ` Let op: ${joinDutch(notLabelled.map((i) => i.name.toLowerCase()))} ${notLabelled.length === 1 ? 'is' : 'zijn'} niet gelabeld voor ${label}.`
        : ` Gekozen voor ${label}.`;
  }

  return {
    ...chosen,
    needsJacket: conditions.needsJacket,
    missing,
    explanation,
    harmony: harmonyScore(outfitItems(chosen)),
  };
}

// ---------- Uitleg in gewone taal ----------

type Gender = 'de' | 'het' | 'meervoud';

const NOUNS: Record<Category, { noun: string; gender: Gender }> = {
  shirt: { noun: 'shirt', gender: 'het' },
  trui: { noun: 'trui', gender: 'de' },
  jas: { noun: 'jas', gender: 'de' },
  broek: { noun: 'broek', gender: 'de' },
  rok: { noun: 'rok', gender: 'de' },
  jurk: { noun: 'jurk', gender: 'de' },
  schoenen: { noun: 'schoenen', gender: 'meervoud' },
  accessoire: { noun: 'accessoire', gender: 'het' },
};

const WARMTH_ADJECTIVES: Record<number, string> = {
  1: 'luchtig',
  2: 'licht',
  3: '',
  4: 'warm',
  5: 'heel warm',
};

/** "een warme trui", "een warm shirt", "waterdichte schoenen" */
function describeItem(item: ClothingItem, adjectives: string[]): string {
  const { noun, gender } = NOUNS[item.category];
  // Bij "een" + het-woord blijft het bijvoeglijk naamwoord kaal ("een warm shirt").
  const words = adjectives.filter(Boolean).map((adj) => (gender === 'het' ? adj : `${adj}e`));
  const phrase = [words.join(', '), noun].filter(Boolean).join(' ');
  return gender === 'meervoud' ? phrase : `een ${phrase}`;
}

/** "a", "a en b", "a, b en c" */
function joinDutch(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}`;
}

const ACCESSORY_NOUNS: Partial<Record<AccessoryType, string>> = {
  sjaal: 'een sjaal',
  muts: 'een muts',
  handschoenen: 'handschoenen',
  pet: 'een pet',
  zonnebril: 'een zonnebril',
  paraplu: 'een paraplu',
};

export function explain(weather: DayWeather, chosen: OutfitPieces): string {
  const { rainy, windy } = weatherConditions(weather);

  const circumstances: string[] = [];
  if (rainy) circumstances.push(`${weather.rainChance}% kans op regen`);
  if (windy) circumstances.push('veel wind');
  const weatherText =
    circumstances.length > 0
      ? `Het is ${weather.feelsLike} °C met ${joinDutch(circumstances)}`
      : `Het is ${weather.feelsLike} °C en droog`;

  const reasons: string[] = [];
  if (chosen.top) {
    const top = describeItem(chosen.top, [WARMTH_ADJECTIVES[chosen.top.warmth]]);
    reasons.push(chosen.layer ? `${top} met een shirt eronder` : top);
  }
  if (chosen.bottom?.category === 'jurk') {
    reasons.push(describeItem(chosen.bottom, [WARMTH_ADJECTIVES[chosen.bottom.warmth]]));
  }
  if (chosen.jacket) {
    const adjective = rainy && chosen.jacket.waterproof ? 'waterdicht' : WARMTH_ADJECTIVES[chosen.jacket.warmth];
    reasons.push(describeItem(chosen.jacket, [adjective]));
  }
  if (rainy && chosen.shoes?.waterproof) reasons.push(describeItem(chosen.shoes, ['waterdicht']));

  let text = reasons.length > 0 ? `${weatherText}, daarom ${joinDutch(reasons)}.` : `${weatherText}.`;

  // Accessoires, gegroepeerd per reden: "Pak ook een sjaal en een muts tegen de kou."
  const byReason = new Map<string, string[]>();
  for (const { type, reason } of wantedAccessories(weather, chosen.jacket)) {
    if (!chosen.accessories?.some((a) => a.accessoryType === type)) continue;
    byReason.set(reason, [...(byReason.get(reason) ?? []), ACCESSORY_NOUNS[type] ?? type]);
  }
  for (const [reason, nouns] of byReason) text += ` Pak ook ${joinDutch(nouns)} ${reason}.`;

  const hasUmbrella = chosen.accessories?.some((a) => a.accessoryType === 'paraplu');
  if (rainy && chosen.jacket && !chosen.jacket.waterproof && !hasUmbrella) text += ' Let op: je jas is niet waterdicht.';
  if (rainy && !chosen.jacket && !hasUmbrella) text += ' Neem een paraplu mee.';
  return text;
}
