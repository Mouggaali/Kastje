/**
 * Wasmand: stukken die in de was zitten, stelt Kastje niet voor.
 * Zelf kiezen (in de outfitbouwer of door vast te zetten) kan nog wel; dan krijg je een melding.
 */
import type { ClothingItem } from '../types';

/** Alles wat schoon is, en dus voorgesteld mag worden. */
export function cleanItems(items: ClothingItem[]): ClothingItem[] {
  return items.filter((item) => !item.inLaundry);
}

/** Alles wat in de wasmand zit. */
export function laundryItems(items: ClothingItem[]): ClothingItem[] {
  return items.filter((item) => item.inLaundry);
}

/** Zet stukken in de wasmand (true) of meldt ze schoon (false). De rest blijft ongewijzigd. */
export function setInLaundry(items: ClothingItem[], ids: string[], inLaundry: boolean): ClothingItem[] {
  return items.map((item) =>
    ids.includes(item.id) && !!item.inLaundry !== inLaundry ? { ...item, inLaundry: inLaundry || undefined } : item,
  );
}
