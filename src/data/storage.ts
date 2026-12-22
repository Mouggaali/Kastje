// Opslag van gegevens in localStorage (blijft op dit apparaat).
import type {
  ClothingItem,
  DayWeather,
  Occasion,
  OutfitVote,
  Place,
  PlannedDay,
  SavedOutfit,
  Trip,
  WearLogEntry,
} from '../types';
import { sampleItems } from './sampleItems';

const KEYS = {
  items: 'kastje.items',
  wearLog: 'kastje.wearLog',
  place: 'kastje.place',
  outfits: 'kastje.outfits',
  votes: 'kastje.votes',
  plan: 'kastje.plan',
  occasion: 'kastje.occasion',
  weatherCache: 'kastje.weatherCache',
  lastBackup: 'kastje.lastBackup',
  trip: 'kastje.trip',
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// ---------- Mislukt opslaan ----------

/** Wat nog niet bewaard kon worden (bijv. omdat de opslag vol is), per sleutel. */
const unsaved = new Map<string, unknown>();
const saveListeners = new Set<() => void>();

/** Voor `useSyncExternalStore`: seint als opslaan mislukt, of juist weer lukt. */
export function subscribeSaveStatus(listener: () => void): () => void {
  saveListeners.add(listener);
  return () => saveListeners.delete(listener);
}

/** true zolang er een wijziging is die niet bewaard kon worden. */
export function hasUnsavedData(): boolean {
  return unsaved.size > 0;
}

/** Probeert alles wat nog niet bewaard is opnieuw op te slaan. */
export function retryUnsaved(): void {
  for (const [key, value] of [...unsaved]) write(key, value);
}

function write(key: string, value: unknown): void {
  const before = unsaved.size;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    unsaved.delete(key);
  } catch (error) {
    console.warn('Opslaan mislukt', error);
    // Het bewaarde weer is alleen een reservekopie: daar hoef je geen melding van te krijgen.
    if (key !== KEYS.weatherCache) unsaved.set(key, value);
  }
  if (unsaved.size !== before) saveListeners.forEach((listener) => listener());
}

/** Vraagt de browser om de gegevens van Kastje niet op te ruimen als het apparaat vol raakt. */
export async function requestPersistentStorage(): Promise<void> {
  if (await navigator.storage?.persisted?.()) return;
  await navigator.storage?.persist?.();
}

/**
 * Vult ontbrekende velden aan bij kleding die met een oudere versie van Kastje is opgeslagen,
 * zodat oude gegevens blijven werken.
 */
export function normalizeItem(raw: Partial<ClothingItem> & { id: string }): ClothingItem {
  const item: ClothingItem = {
    name: 'Naamloos',
    category: 'shirt',
    color: 'zwart',
    warmth: 3,
    waterproof: false,
    hasPhoto: false,
    updatedAt: 0,
    ...raw,
    occasions: Array.isArray(raw.occasions) && raw.occasions.length > 0 ? raw.occasions : ['casual'],
  };
  // Vroeger waren rok en jurk samen één categorie. De naam verraadt meestal welke van de twee het is.
  if ((item.category as string) === 'rokjurk') item.category = /jurk|dress/i.test(item.name) ? 'jurk' : 'rok';
  return item;
}

/** Bij de allereerste keer staat er nog niets: dan krijg je de voorbeeldstukken. */
export function loadItems(): ClothingItem[] {
  if (localStorage.getItem(KEYS.items) === null) {
    write(KEYS.items, sampleItems);
    return sampleItems;
  }
  return read<ClothingItem[]>(KEYS.items, []).map(normalizeItem);
}

export function saveItems(items: ClothingItem[]): void {
  write(KEYS.items, items);
}

export function loadWearLog(): WearLogEntry[] {
  return read<WearLogEntry[]>(KEYS.wearLog, []);
}

export function saveWearLog(log: WearLogEntry[]): void {
  write(KEYS.wearLog, log);
}

export function loadSavedOutfits(): SavedOutfit[] {
  return read<SavedOutfit[]>(KEYS.outfits, []);
}

export function saveSavedOutfits(outfits: SavedOutfit[]): void {
  write(KEYS.outfits, outfits);
}

export function loadVotes(): OutfitVote[] {
  return read<OutfitVote[]>(KEYS.votes, []);
}

export function saveVotes(votes: OutfitVote[]): void {
  write(KEYS.votes, votes);
}

export function loadPlan(): PlannedDay[] {
  return read<PlannedDay[]>(KEYS.plan, []);
}

export function savePlan(plan: PlannedDay[]): void {
  write(KEYS.plan, plan);
}

export function loadOccasion(): Occasion | null {
  return read<Occasion | null>(KEYS.occasion, null);
}

export function saveOccasion(occasion: Occasion | null): void {
  write(KEYS.occasion, occasion);
}

export function loadTrip(): Trip | null {
  return read<Trip | null>(KEYS.trip, null);
}

export function saveTrip(trip: Trip | null): void {
  if (trip) write(KEYS.trip, trip);
  else localStorage.removeItem(KEYS.trip);
}

/** Wanneer je voor het laatst een back-up maakte (ms), of null. */
export function loadLastBackup(): number | null {
  return read<number | null>(KEYS.lastBackup, null);
}

export function saveLastBackup(time: number): void {
  write(KEYS.lastBackup, time);
}

/** Laatst opgehaalde weersverwachting, zodat de app ook zonder internet iets laat zien. */
export interface WeatherCache {
  placeKey: string;
  fetchedAt: number;
  days: DayWeather[];
}

export function loadWeatherCache(): WeatherCache | null {
  return read<WeatherCache | null>(KEYS.weatherCache, null);
}

export function saveWeatherCache(cache: WeatherCache): void {
  write(KEYS.weatherCache, cache);
}

export function loadPlace(): Place | null {
  return read<Place | null>(KEYS.place, null);
}

export function savePlace(place: Place): void {
  write(KEYS.place, place);
}

/** Eenvoudig uniek id (crypto.randomUUID werkt niet overal op een telefoon via http). */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
