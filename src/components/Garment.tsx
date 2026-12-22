import { useId, type ReactNode } from 'react';
import { colorInfo } from '../outfit/colors';
import type { AccessoryType, Category, ClothingItem, Pattern } from '../types';

/** Omtrek per kledingsoort, op een vel van 100 × 100. */
const SHAPES: Record<Exclude<Category, 'accessoire'>, { body: string; detail?: string }> = {
  shirt: {
    body: 'M30 16 42 12Q50 21 58 12L70 16 91 34 80 49 71 42V88H29V42L20 49 9 34Z',
    detail: 'M42 12Q50 27 58 12',
  },
  trui: {
    body: 'M32 15 42 12Q50 17 58 12L68 15 80 25 93 74 80 78 70 48V86H30V48L20 78 7 74 20 25Z',
    detail: 'M42 12Q50 23 58 12M30 79H70M9 68 21 72M91 68 79 72',
  },
  jas: {
    body: 'M32 13 43 9 50 20 57 9 68 13 81 23 93 76 80 80 71 50 73 95H27L29 50 20 80 7 76 19 23Z',
    detail: 'M50 20V95M43 9 39 24 50 34 61 24 57 9M35 66H43M57 66H65',
  },
  broek: { body: 'M29 8H71L77 94H56L50 38 44 94H23Z', detail: 'M28 16H72M50 16V38' },
  rok: { body: 'M33 14H67L86 84H14Z', detail: 'M32 21H68M42 21 36 84M58 21 64 84' },
  jurk: { body: 'M35 8H40Q50 28 60 8H65L69 30 62 44 85 94H15L38 44 31 30Z', detail: 'M38 44H62' },
  schoenen: {
    body: 'M11 42Q23 51 37 38L58 56Q85 58 91 71V82H9V60Z',
    detail: 'M9 74H91M42 42 37 48M48 47 43 53M54 52 49 58',
  },
};

const ACCESSORIES: Partial<Record<AccessoryType, { body: string; detail?: string }>> = {
  sjaal: { body: 'M28 20Q50 34 72 20L76 34Q66 42 58 42L62 88H42L44 43Q32 42 24 34Z', detail: 'M43 78H61M44 43 58 42' },
  muts: { body: 'M20 62Q20 26 46 25A5 5 0 1 1 54 25Q80 26 80 62V78H20Z', detail: 'M20 62H80' },
  handschoenen: { body: 'M34 88V60L20 46 27 39 36 46V18H44V12H52V16H60V22H68V88Z', detail: 'M34 76H68' },
  pet: { body: 'M22 60Q22 30 50 30 78 30 78 58L95 66Q94 72 84 70L22 66Z', detail: 'M22 60 78 58M50 30V59' },
  zonnebril: { body: 'M8 38H44V44H56V38H92V50Q90 66 75 66 60 66 57 51H43Q40 66 25 66 10 66 8 50Z' },
  paraplu: {
    body: 'M10 54Q12 20 50 18 88 20 90 54 80 46 70 54 60 46 50 54 40 46 30 54 20 46 10 54Z',
    detail: 'M50 54V82Q50 90 42 88',
  },
  tas: { body: 'M20 42H80L86 88H14Z', detail: 'M34 50V34Q34 20 50 20 66 20 66 34V50' },
  riem: { body: 'M6 44H94V58H6Z', detail: 'M12 38H32V64H12ZM22 51H36' },
};
const OTHER_ACCESSORY = { body: 'M50 34 74 58 50 86 26 58Z', detail: 'M26 58H74M50 34Q20 26 26 10M50 34Q80 26 74 10' };

function patternFill(pattern: Pattern, second: string): ReactNode {
  if (pattern === 'gestreept') return <rect width="12" height="4" fill={second} />;
  if (pattern === 'geruit') {
    return (
      <g fill={second} fillOpacity="0.7">
        <rect width="12" height="3" />
        <rect width="3" height="12" />
      </g>
    );
  }
  if (pattern === 'stippen') return <circle cx="6" cy="6" r="2.4" fill={second} />;
  return <path d="M2 9 6 2 10 9Z" fill={second} />;
}

/** Getekend kledingstuk in zijn eigen kleur en patroon, voor stukken zonder foto. */
export function Garment({ item }: { item: ClothingItem }) {
  const id = useId();
  const shape =
    item.category === 'accessoire'
      ? ((item.accessoryType && ACCESSORIES[item.accessoryType]) ?? OTHER_ACCESSORY)
      : SHAPES[item.category];
  const color = colorInfo(item.color).hex;
  const pattern = item.pattern ?? 'effen';
  // Zonder tweede kleur tekenen we het patroon in wit, of in zwart op een licht stuk.
  const light = ['wit', 'beige', 'geel'].includes(item.color);
  const second = item.color2 ? colorInfo(item.color2).hex : light ? '#232323' : '#f8f7f4';
  // Naden en knopen: licht op een donker stuk en andersom, zodat je ze altijd ziet.
  const dark = ['zwart', 'navy', 'bordeaux', 'bruin', 'paars'].includes(item.color);
  return (
    <svg className="garment" viewBox="0 0 100 100" aria-hidden="true">
      <path d={shape.body} fill={color} />
      {pattern !== 'effen' && (
        <>
          <pattern id={id} width="12" height="12" patternUnits="userSpaceOnUse">
            {patternFill(pattern, second)}
          </pattern>
          <path d={shape.body} fill={`url(#${id})`} />
        </>
      )}
      <path className="garment-line" d={shape.body} />
      {shape.detail && <path className={dark ? 'garment-seam garment-seam--light' : 'garment-seam'} d={shape.detail} />}
    </svg>
  );
}
