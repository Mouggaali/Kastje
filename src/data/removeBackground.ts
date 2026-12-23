import { findGarment } from './cutout';
import { softenShadow } from './shadow';

/** Op deze grootte zoeken we het kledingstuk: scherp genoeg, en snel op een telefoon. */
const WORK_PX = 1000;
/** Langste kant van het losse kledingstuk. */
const RESULT_PX = 800;
/** Safari kan geen WebP maken en geeft PNG, dat veel groter is. Dan slaan we kleiner op. */
const PNG_RESULT_PX = 600;

/** Gewone foto's zijn altijd JPEG. Losse kledingstukken zijn WebP of PNG, want die kunnen doorzichtig zijn. */
export function isCutout(photo: Blob): boolean {
  return photo.type === 'image/webp' || photo.type === 'image/png';
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is niet beschikbaar');
  return { canvas, context };
}

/** Slaat een canvas op en houdt doorzichtigheid als dat nodig is. */
export function canvasToPhoto(canvas: HTMLCanvasElement, transparent: boolean, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Kon de foto niet opslaan'))),
      transparent ? 'image/webp' : 'image/jpeg',
      quality,
    );
  });
}

/**
 * Haalt de achtergrond weg en maakt schaduw op het kledingstuk zachter, helemaal op je eigen apparaat.
 * Geeft null als het kledingstuk niet goed van de ondergrond te onderscheiden is.
 */
export async function removeBackground(photo: Blob): Promise<Blob | null> {
  const bitmap = await createImageBitmap(photo);
  const scale = Math.min(1, WORK_PX / Math.max(bitmap.width, bitmap.height));
  const { canvas, context } = makeCanvas(bitmap.width * scale, bitmap.height * scale);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const found = findGarment(image.data, canvas.width, canvas.height);
  if (!found) return null;
  for (let i = 0; i < found.alpha.length; i++) image.data[i * 4 + 3] = found.alpha[i];
  softenShadow(image.data, canvas.width, canvas.height);
  context.putImageData(image, 0, 0);

  const { box } = found;
  const render = (maxSize: number) => {
    const fit = Math.min(1, maxSize / Math.max(box.width, box.height));
    const result = makeCanvas(box.width * fit, box.height * fit);
    result.context.imageSmoothingQuality = 'high';
    result.context.drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, result.canvas.width, result.canvas.height);
    return canvasToPhoto(result.canvas, true);
  };
  const blob = await render(RESULT_PX);
  return blob.type === 'image/png' ? render(PNG_RESULT_PX) : blob;
}

/** Maakt de schaduw zachter op een los kledingstuk dat al in de kast hangt. */
export async function softenPhoto(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo);
  const { canvas, context } = makeCanvas(bitmap.width, bitmap.height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  softenShadow(image.data, canvas.width, canvas.height);
  context.putImageData(image, 0, 0);
  return canvasToPhoto(canvas, true, 0.9);
}

/** Draait een foto met de klok mee, in kwartslagen. */
export async function rotatePhoto(photo: Blob, quarterTurns = 1): Promise<Blob> {
  const turns = quarterTurns % 4;
  if (turns === 0) return photo;
  const bitmap = await createImageBitmap(photo);
  const { canvas, context } = turns === 2 ? makeCanvas(bitmap.width, bitmap.height) : makeCanvas(bitmap.height, bitmap.width);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turns * Math.PI) / 2);
  context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();
  return canvasToPhoto(canvas, isCutout(photo), 0.9);
}
