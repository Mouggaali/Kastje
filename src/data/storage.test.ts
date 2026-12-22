import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasUnsavedData, normalizeItem, retryUnsaved, saveVotes, subscribeSaveStatus } from './storage';

describe('normalizeItem', () => {
  it('laat kleding uit een oudere versie gewoon werken', () => {
    const old = {
      id: 'oud',
      name: 'Oude trui',
      category: 'trui' as const,
      color: 'grijs',
      warmth: 4 as const,
      waterproof: false,
      hasPhoto: true,
      updatedAt: 1,
    };
    const item = normalizeItem(old as never);
    expect(item.occasions).toEqual(['casual']);
    expect(item.name).toBe('Oude trui');
    expect(item.hasPhoto).toBe(true);
    expect(item.archived).toBeUndefined();
  });

  it('splitst de oude categorie rok/jurk op basis van de naam', () => {
    const category = (name: string) => normalizeItem({ id: 'x', name, category: 'rokjurk' as never }).category;
    expect(category('Rode Zomerjurk')).toBe('jurk');
    expect(category('Plooirok')).toBe('rok');
  });

  it('houdt gekozen gelegenheden en prijs', () => {
    const item = normalizeItem({ id: 'x', occasions: ['werk', 'feest'], price: 49.95 });
    expect(item.occasions).toEqual(['werk', 'feest']);
    expect(item.price).toBe(49.95);
  });
});

describe('mislukt opslaan', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('seint bij een volle opslag, en bewaart alsnog bij opnieuw proberen', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let full = true;
    const stored: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      setItem: (key: string, value: string) => {
        if (full) throw new Error('QuotaExceededError');
        stored[key] = value;
      },
    });
    const listener = vi.fn();
    const unsubscribe = subscribeSaveStatus(listener);
    const votes = [{ itemIds: ['a'], vote: 1 as const, date: '2026-12-22' }];

    saveVotes(votes);
    expect(hasUnsavedData()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    retryUnsaved();
    expect(hasUnsavedData()).toBe(true);

    full = false;
    retryUnsaved();
    expect(hasUnsavedData()).toBe(false);
    expect(JSON.parse(stored['kastje.votes'])).toEqual(votes);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });
});
