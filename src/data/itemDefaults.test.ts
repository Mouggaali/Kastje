import { describe, expect, it } from 'vitest';
import { suggestName, suggestWarmth } from './itemDefaults';

describe('suggestName', () => {
  it('verbuigt de kleur zoals in gewoon Nederlands', () => {
    expect(suggestName({ category: 'broek', color: 'zwart' })).toBe('Zwarte broek');
    expect(suggestName({ category: 'shirt', color: 'wit' })).toBe('Wit shirt');
    expect(suggestName({ category: 'trui', color: 'navy' })).toBe('Navy trui');
    expect(suggestName({ category: 'schoenen', color: 'olijf' })).toBe('Olijfgroene schoenen');
    expect(suggestName({ category: 'broek', color: 'denim' })).toBe('Jeans');
  });

  it('noemt het patroon en de soort accessoire', () => {
    expect(suggestName({ category: 'shirt', color: 'navy', pattern: 'gestreept' })).toBe('Gestreept navy shirt');
    expect(suggestName({ category: 'rok', color: 'rood', pattern: 'geruit' })).toBe('Geruite rode rok');
    expect(suggestName({ category: 'jurk', color: 'geel', pattern: 'print' })).toBe('Gele jurk met print');
    expect(suggestName({ category: 'accessoire', accessoryType: 'muts', color: 'grijs' })).toBe('Grijze muts');
    expect(suggestName({ category: 'accessoire', accessoryType: 'anders', color: 'rood' })).toBe('Rood accessoire');
  });

  it('geeft een nummer als de naam al bestaat', () => {
    const navy = { category: 'trui', color: 'navy' } as const;
    expect(suggestName(navy, ['navy trui '])).toBe('Navy trui 2');
    expect(suggestName(navy, ['Navy trui', 'Navy trui 2'])).toBe('Navy trui 3');
  });
});

describe('suggestWarmth', () => {
  it('past bij de soort', () => {
    expect(suggestWarmth('shirt')).toBe(2);
    expect(suggestWarmth('jas')).toBe(4);
    expect(suggestWarmth('accessoire', 'muts')).toBe(4);
    expect(suggestWarmth('accessoire', 'zonnebril')).toBe(1);
  });
});
