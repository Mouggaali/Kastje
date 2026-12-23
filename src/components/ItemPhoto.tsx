import { useEffect, useState } from 'react';
import { getPhoto } from '../data/photos';
import { isCutout } from '../data/removeBackground';
import type { ClothingItem } from '../types';
import { Garment } from './Garment';

/** Toont de foto van een kledingstuk, of een tekening in de juiste kleur als er geen foto is. */
export function ItemPhoto({ item, small = false }: { item: ClothingItem; small?: boolean }) {
  // Elke versie van de foto heeft een eigen sleutel; zo tonen we nooit een oude foto bij een nieuw stuk.
  const key = `${item.id}:${item.updatedAt}`;
  const [loaded, setLoaded] = useState<{ key: string; url: string; cutout: boolean } | null>(null);

  useEffect(() => {
    if (!item.hasPhoto) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    getPhoto(item.id)
      .then((blob) => {
        if (cancelled || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ key, url: objectUrl, cutout: isCutout(blob) });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.id, item.hasPhoto, key]);

  const photo = item.hasPhoto && loaded?.key === key ? loaded : null;
  const className = small ? 'item-photo item-photo--small' : 'item-photo';
  if (photo) {
    return (
      <img
        className={photo.cutout ? `${className} item-photo--cutout` : className}
        src={photo.url}
        alt={item.name}
        // Een breed kledingstuk krijgt een lagere plek, zodat er geen gat onder valt.
        onLoad={(e) => {
          const { naturalWidth, naturalHeight, style } = e.currentTarget;
          if (photo.cutout) style.setProperty('--shape', String(Math.max(1, naturalWidth / naturalHeight)));
        }}
      />
    );
  }

  return (
    <div className={className} aria-hidden="true">
      <Garment item={item} />
    </div>
  );
}
