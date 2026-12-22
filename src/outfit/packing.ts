/**
 * Paklijst voor een reis: per dag een outfit voor het weer op je bestemming,
 * en daarna één lijst met alles wat mee moet.
 *
 * De keuzes zijn bewust vast (geen toeval): dagen met vergelijkbaar weer krijgen
 * zoveel mogelijk dezelfde stukken, zodat je koffer klein blijft. Kleding die je niet
 * dagen achter elkaar aandoet (shirts, jurken, truien) wisselt wel af.
 */
import { CATEGORIES, type Category, type ClothingItem, type DayWeather, type Occasion } from '../types';
import { outfitItems, suggestOutfit, type Outfit } from './outfitLogic';

/** Zo vaak draag je een stuk op reis voordat er een ander aan de beurt is. De rest mag elke dag. */
const MAX_WEARS: Partial<Record<Category, number>> = { shirt: 2, jurk: 2, trui: 4 };
/** Genoeg om van een vergelijkbaar stuk te verliezen, maar niet van "past niet bij het weer". */
const WORN_ENOUGH_PENALTY = 20;

export interface PackingDay {
  weather: DayWeather;
  outfit: Outfit;
}

export interface PackingEntry {
  item: ClothingItem;
  /** Op welke dagen je het draagt */
  dates: string[];
}

export interface PackingResult {
  days: PackingDay[];
  /** Per categorie, in de vaste volgorde van de kast */
  groups: { category: Category; label: string; entries: PackingEntry[] }[];
  /** Totaal aantal stuks */
  count: number;
}

export function packingList(items: ClothingItem[], days: DayWeather[], occasion?: Occasion | null): PackingResult {
  const planned: PackingDay[] = [];
  const entries = new Map<string, PackingEntry>();

  /** Hoeveel keer het maximum al bereikt is: 0 = nog fris, 1 = één ronde gedragen, enz. */
  const rounds = (item: ClothingItem) =>
    Math.floor((entries.get(item.id)?.dates.length ?? 0) / (MAX_WEARS[item.category] ?? Infinity));
  /** Strafpunten als er iets ongeveer even warms in de kast hangt dat minder vaak gedragen is. */
  const extraPenalty = (item: ClothingItem) => {
    const fresher = items.some(
      (other) =>
        MAX_WEARS[other.category] !== undefined &&
        Math.abs(other.warmth - item.warmth) <= 1 &&
        rounds(other) < rounds(item),
    );
    return fresher ? WORN_ENOUGH_PENALTY : 0;
  };

  for (const weather of days) {
    const outfit = suggestOutfit({
      items,
      weather,
      wearLog: [],
      date: weather.date,
      occasion,
      extraPenalty,
      random: () => 0.5,
    });
    planned.push({ weather, outfit });
    for (const item of outfitItems(outfit)) {
      const entry = entries.get(item.id) ?? { item, dates: [] };
      entry.dates.push(weather.date);
      entries.set(item.id, entry);
    }
  }

  const groups = CATEGORIES.map(({ value, label }) => ({
    category: value,
    label,
    entries: [...entries.values()].filter((e) => e.item.category === value),
  })).filter((group) => group.entries.length > 0);

  return { days: planned, groups, count: entries.size };
}
