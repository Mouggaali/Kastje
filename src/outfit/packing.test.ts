import { describe, expect, it } from 'vitest';
import type { ClothingItem, DayWeather } from '../types';
import { packingList, type PackingResult } from './packing';

function item(id: string, category: ClothingItem['category'], warmth: ClothingItem['warmth'], extra: Partial<ClothingItem> = {}): ClothingItem {
  return { id, name: id, category, warmth, color: 'zwart', occasions: ['casual'], waterproof: false, hasPhoto: false, updatedAt: 0, ...extra };
}

function day(date: string, feelsLike: number, rainChance = 0): DayWeather {
  return { date, feelsLike, feelsLikeMin: feelsLike, feelsLikeMax: feelsLike, rainChance, windSpeed: 10, weatherCode: 3 };
}

const closet = [
  item('t-shirt', 'shirt', 1),
  item('linnen hemd', 'shirt', 2),
  item('trui', 'trui', 4),
  item('short', 'broek', 1),
  item('jeans', 'broek', 3),
  item('sneakers', 'schoenen', 2),
  item('regenjas', 'jas', 3, { waterproof: true }),
  item('sjaal', 'accessoire', 3, { accessoryType: 'sjaal' }),
];

const week = (feelsLike: number) => [1, 2, 3, 4, 5, 6, 7].map((d) => day(`2026-12-0${d}`, feelsLike));

/** Hoe vaak elk stuk gedragen wordt */
const wears = (result: PackingResult) =>
  Object.fromEntries(result.groups.flatMap((g) => g.entries.map((e) => [e.item.id, e.dates.length])));

describe('packingList', () => {
  it('herhaalt broek en schoenen, maar wisselt een shirt na twee keer dragen', () => {
    const result = packingList(closet, [day('2026-12-01', 25), day('2026-12-02', 26), day('2026-12-03', 24)]);
    expect(result.count).toBe(4); // t-shirt, linnen hemd, short, sneakers
    expect(wears(result)).toMatchObject({ 't-shirt': 2, 'linnen hemd': 1, short: 3, sneakers: 3 });
  });

  it('verdeelt een week eerlijk over de shirts, en kiest nooit een trui in de hitte', () => {
    const result = packingList(closet, week(25));
    expect(wears(result)).toEqual({ 't-shirt': 4, 'linnen hemd': 3, short: 7, sneakers: 7 });
  });

  it('draagt niet de hele week dezelfde jurk als er shirts zijn', () => {
    const result = packingList([...closet, item('zomerjurk', 'jurk', 1)], week(25));
    expect(wears(result).zomerjurk).toBeLessThan(5);
    expect(wears(result)['t-shirt']).toBeGreaterThan(0);
  });

  it('herhaalt gewoon als er maar één shirt is', () => {
    const one = closet.filter((i) => i.id !== 'linnen hemd');
    expect(wears(packingList(one, week(25)))['t-shirt']).toBe(7);
  });

  it('voegt warme kleding en accessoires toe voor een koude dag', () => {
    const result = packingList(closet, [day('2026-12-01', 25), day('2026-12-02', 3, 70)]);
    const ids = result.groups.flatMap((g) => g.entries.map((e) => e.item.id));
    expect(ids).toEqual(expect.arrayContaining(['t-shirt', 'trui', 'jeans', 'regenjas', 'sjaal']));
    expect(result.days[1].outfit.jacket?.id).toBe('regenjas');
  });

  it('groepeert in de vaste volgorde van de kast', () => {
    const result = packingList(closet, [day('2026-12-02', 3, 70)]);
    expect(result.groups.map((g) => g.category)).toEqual(['shirt', 'trui', 'jas', 'broek', 'schoenen', 'accessoire']);
  });
});
