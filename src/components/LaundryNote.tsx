import { laundryItems } from '../outfit/laundry';
import type { ClothingItem } from '../types';

/** Melding als er iets uit deze outfit nog in de was zit. */
export function LaundryNote({ items }: { items: ClothingItem[] }) {
  const dirty = laundryItems(items);
  if (dirty.length === 0) return null;
  return <p className="notice">🧺 Nog in de was: {dirty.map((i) => i.name).join(', ')}.</p>;
}
