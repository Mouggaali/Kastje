import { describe, expect, it } from 'vitest';
import type { ClothingItem } from '../types';
import { cleanItems, laundryItems, setInLaundry } from './laundry';

const item = (id: string, inLaundry?: boolean) => ({ id, name: id, category: 'shirt', inLaundry }) as ClothingItem;

describe('wasmand', () => {
  it('scheidt schoon van vuil', () => {
    const items = [item('a'), item('b', true)];
    expect(cleanItems(items).map((i) => i.id)).toEqual(['a']);
    expect(laundryItems(items).map((i) => i.id)).toEqual(['b']);
  });

  it('zet alleen de gekozen stukken om en laat de rest ongemoeid', () => {
    const items = [item('a'), item('b', true), item('c')];
    const dirty = setInLaundry(items, ['a', 'b'], true);
    expect(laundryItems(dirty).map((i) => i.id)).toEqual(['a', 'b']);
    expect(dirty[1]).toBe(items[1]);
    expect(dirty[2]).toBe(items[2]);
    expect(laundryItems(setInLaundry(dirty, ['a', 'b'], false))).toEqual([]);
  });
});
