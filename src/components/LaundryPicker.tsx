import type { ClothingItem } from '../types';

interface Props {
  /** De stukken die je vandaag draagt */
  items: ClothingItem[];
  onChange: (item: ClothingItem, inLaundry: boolean) => void;
}

/** Na "Dit draag ik vandaag": aantikken wat er in de was gaat. */
export function LaundryPicker({ items, onChange }: Props) {
  return (
    <div className="laundry-picker" role="group" aria-label="Wat gaat er in de was?">
      <strong>🧺 Wat gaat er in de was?</strong>
      <div className="chip-row">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.inLaundry ? 'chip chip--active' : 'chip'}
            aria-pressed={!!item.inLaundry}
            onClick={() => onChange(item, !item.inLaundry)}
          >
            {item.inLaundry && '✓ '}
            {item.name}
          </button>
        ))}
      </div>
      <p className="hint">Wat in de was zit, stel ik niet voor tot je het in Kast weer schoon meldt.</p>
    </div>
  );
}
