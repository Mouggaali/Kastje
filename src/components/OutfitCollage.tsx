import type { OutfitPieces } from '../outfit/outfitLogic';
import { mainItems } from '../outfit/outfitLogic';
import type { ClothingItem } from '../types';
import { Icon } from './Icon';
import { ItemPhoto } from './ItemPhoto';

interface Props {
  pieces: OutfitPieces;
  /** Als dit er is, kun je op een foto tikken (bijv. om dat stuk vast te zetten). */
  onTileClick?: (item: ClothingItem) => void;
  /** Het vastgezette stuk krijgt een speld */
  pinnedId?: string;
  /** Kleinere variant op één rij, bijv. in de weekplanner */
  compact?: boolean;
}

const present = (list: (ClothingItem | undefined)[]) => list.filter((i): i is ClothingItem => i !== undefined);

/**
 * Een outfit aan de stang. Links wat je draagt (boven- en onderstuk onder elkaar, zoals aan je lijf),
 * rechts de jas, de laag eronder en op de vloer je schoenen.
 */
export function OutfitCollage({ pieces, onTileClick, pinnedId, compact = false }: Props) {
  const accessories = pieces.accessories ?? [];
  const columns = compact
    ? [mainItems(pieces)]
    : [present([pieces.top, pieces.bottom]), present([pieces.jacket, pieces.layer, pieces.shoes])].filter(
        (column) => column.length > 0,
      );
  if (mainItems(pieces).length === 0 && accessories.length === 0) return null;

  function renderPiece(item: ClothingItem, index: number) {
    const pinned = item.id === pinnedId;
    const content = (
      <>
        <ItemPhoto item={item} />
        {pinned && (
          <span className="pin" role="img" aria-label="Vastgezet">
            <Icon name="speld" />
          </span>
        )}
        {!compact && <span className="item-name">{item.name}</span>}
      </>
    );
    const classes = ['piece'];
    // Schoenen staan op de vloer; de rest hangt, als het bovenaan zit.
    if (item.category === 'schoenen') classes.push('piece--floor');
    else if (index === 0 || compact) classes.push('piece--hangs');
    // Het shirt ónder de trui is niet los vast te zetten: dan zou het de trui vervangen.
    const pinnable = onTileClick && item.id !== pieces.layer?.id;
    return (
      <li key={item.id} className={classes.join(' ')}>
        {pinnable ? (
          <button
            type="button"
            className="piece-button"
            onClick={() => onTileClick(item)}
            aria-pressed={pinned}
            title={pinned ? 'Losmaken' : 'Vastzetten en de rest eromheen kiezen'}
          >
            {content}
          </button>
        ) : (
          content
        )}
      </li>
    );
  }

  return (
    <>
      {columns.some((column) => column.length > 0) && (
        <div className={compact ? 'closet closet--compact' : `closet closet--${columns.length}`}>
          {columns.map((column, i) => (
            <ul key={i} className="closet-column">
              {column.map(renderPiece)}
            </ul>
          ))}
        </div>
      )}
      {accessories.length > 0 && (
        <ul className={compact ? 'accessory-row accessory-row--compact' : 'accessory-row'} aria-label="Accessoires">
          {accessories.map((item) => (
            <li key={item.id} title={item.name}>
              <ItemPhoto item={item} small />
              {!compact && <span className="accessory-name">{item.name}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
