// Wat Kastje alvast invult bij een nieuw kledingstuk, zodat je minder hoeft te typen.
import { colorInfo } from '../outfit/colors';
import { ACCESSORY_TYPES, categoryInfo, type AccessoryType, type Category, type Pattern, type Warmth } from '../types';

/** Verbogen vormen: "zwarte broek", maar "zwart shirt". Kleuren die hier niet staan, veranderen niet. */
const INFLECTED: Record<string, string> = {
  zwart: 'zwarte',
  wit: 'witte',
  grijs: 'grijze',
  bruin: 'bruine',
  blauw: 'blauwe',
  groen: 'groene',
  olijfgroen: 'olijfgroene',
  paars: 'paarse',
  rood: 'rode',
  geel: 'gele',
  felgroen: 'felgroene',
  gestreept: 'gestreepte',
  geruit: 'geruite',
  gestippeld: 'gestippelde',
};

/** Woorden met "het": daar blijft de kleur onverbogen. */
const HET_WORDS = ['shirt', 'sieraad', 'accessoire'];

interface Description {
  category: Category;
  accessoryType?: AccessoryType;
  color: string;
  pattern?: Pattern;
}

/** Een naam zoals je hem zelf zou geven, bijvoorbeeld "Gestreept navy shirt". */
export function suggestName({ category, accessoryType, color, pattern }: Description, taken: string[] = []): string {
  const accessory = accessoryType === 'anders' ? undefined : ACCESSORY_TYPES.find((t) => t.value === accessoryType);
  const noun = (category === 'accessoire' && accessory ? accessory : categoryInfo(category)).label.toLowerCase();
  const inflect = (word: string) => (HET_WORDS.includes(noun) ? word : (INFLECTED[word] ?? word));

  const words: string[] = [];
  if (pattern === 'gestreept' || pattern === 'geruit') words.push(inflect(pattern));
  if (pattern === 'stippen') words.push(inflect('gestippeld'));
  if (category === 'broek' && color === 'denim') {
    words.push('jeans');
  } else {
    words.push(inflect(color === 'olijf' ? 'olijfgroen' : colorInfo(color).label.toLowerCase()), noun);
  }
  if (pattern === 'print') words.push('met print');
  const text = words.join(' ');
  const name = text[0].toUpperCase() + text.slice(1);

  // Heb je er al zo een, dan krijgt deze een nummer.
  const used = new Set(taken.map((t) => t.trim().toLowerCase()));
  let unique = name;
  for (let n = 2; used.has(unique.toLowerCase()); n++) unique = `${name} ${n}`;
  return unique;
}

const CATEGORY_WARMTH: Record<Category, Warmth> = {
  shirt: 2,
  trui: 4,
  jas: 4,
  broek: 3,
  rok: 2,
  jurk: 2,
  schoenen: 3,
  accessoire: 3,
};

/** Hoe warm zo'n stuk meestal is; je kunt het altijd aanpassen. */
export function suggestWarmth(category: Category, accessoryType?: AccessoryType): Warmth {
  if (category === 'accessoire') {
    if (accessoryType === 'sjaal' || accessoryType === 'muts' || accessoryType === 'handschoenen') return 4;
    if (accessoryType === 'zonnebril' || accessoryType === 'pet') return 1;
  }
  return CATEGORY_WARMTH[category];
}
