import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { detectColors } from '../data/detectColor';
import { getPhoto } from '../data/photos';
import { isCutout, removeBackground, rotatePhoto, softenPhoto } from '../data/removeBackground';
import { useObjectUrl } from '../data/useObjectUrl';
import { resizeImage } from '../data/resizeImage';
import { suggestName, suggestWarmth } from '../data/itemDefaults';
import { newId } from '../data/storage';
import { COLORS, colorInfo } from '../outfit/colors';
import {
  ACCESSORY_TYPES,
  CATEGORIES,
  OCCASIONS,
  PATTERNS,
  WARMTH_LABELS,
  type AccessoryType,
  type Category,
  type ClothingItem,
  type Occasion,
  type Pattern,
  type Warmth,
} from '../types';
import { ItemPhoto } from './ItemPhoto';
import { PhotoEditor } from './PhotoEditor';

export type PhotoChange = { kind: 'keep' } | { kind: 'remove' } | { kind: 'new'; blob: Blob };

/** Keuzes die bij een reeks foto's meegaan naar het volgende stuk. */
export type Carried = Pick<ClothingItem, 'category' | 'accessoryType' | 'occasions'>;

interface Props {
  /** Leeg bij een nieuw kledingstuk */
  item?: ClothingItem;
  /** Foto die net met de camera is gemaakt (al verkleind) */
  initialPhoto?: Blob;
  /** Kleur die uit die foto is herkend */
  initialColor?: string;
  /** Scherpere versie van die foto (tot 1600 px), om uit bij te snijden */
  initialSource?: Blob;
  /** Tweede kleur die in die foto is gezien (alleen een voorstel) */
  initialSecondColor?: string;
  /** Wat je bij het vorige stuk van de reeks koos */
  carried?: Carried;
  /** Namen die al in de kast voorkomen, zodat een voorgestelde naam uniek is */
  takenNames: string[];
  onSave: (item: ClothingItem, photo: PhotoChange) => Promise<void>;
  onDelete?: () => void;
  /** Opruimen zonder te verwijderen */
  onArchive?: () => void;
  /** Naar Vandaag met dit stuk vastgezet */
  onBuildAround?: () => void;
  /** Bij meerdere foto's achter elkaar, bijv. "Foto 2 van 5" */
  progress?: string;
  onSkip?: () => void;
  onCancel: () => void;
}

const WARMTH_LEVELS: Warmth[] = [1, 2, 3, 4, 5];
/** Grootte van de scherpe versie waaruit je bijsnijdt; de opgeslagen foto wordt 800 px. */
const CROP_SOURCE_PX = 1600;

function colorHintText(colorId: string) {
  return `Kleur herkend: ${colorInfo(colorId).label.toLowerCase()}. Klopt het niet? Kies hieronder een andere.`;
}

export function ItemForm(props: Props) {
  const { item, initialPhoto, initialColor, initialSource, initialSecondColor } = props;
  const { carried, takenNames } = props;
  const { onSave, onDelete, onArchive, onBuildAround, progress, onSkip, onCancel } = props;
  // Naam en warmte: null zolang je ze niet zelf hebt gekozen; dan vult Kastje ze in.
  const [typedName, setTypedName] = useState<string | null>(item?.name ?? null);
  const [category, setCategory] = useState<Category>(item?.category ?? carried?.category ?? 'shirt');
  const [accessoryType, setAccessoryType] = useState<AccessoryType>(
    item?.accessoryType ?? carried?.accessoryType ?? 'anders',
  );
  const [occasions, setOccasions] = useState<Occasion[]>(item?.occasions ?? carried?.occasions ?? ['casual']);
  const [price, setPrice] = useState(item?.price !== undefined ? String(item.price) : '');
  const [color, setColor] = useState(item?.color ?? initialColor ?? 'zwart');
  // Bij een bestaand stuk heb je de kleur al gekozen; dan veranderen we hem niet automatisch.
  const [colorChosen, setColorChosen] = useState(!!item);
  const [colorHint, setColorHint] = useState(initialColor ? colorHintText(initialColor) : '');
  const [pattern, setPattern] = useState<Pattern>(item?.pattern ?? 'effen');
  const [color2, setColor2] = useState<string | null>(item?.color2 ?? null);
  // Een tweede kleur die we in de foto zagen; pas na jouw bevestiging wordt het de tweede kleur.
  const [secondSuggestion, setSecondSuggestion] = useState<string | null>(item?.color2 ? null : (initialSecondColor ?? null));
  const [chosenWarmth, setChosenWarmth] = useState<Warmth | null>(item?.warmth ?? null);
  const warmth = chosenWarmth ?? suggestWarmth(category, accessoryType);
  const suggestedName = suggestName({ category, accessoryType, color, pattern }, takenNames);
  const [waterproof, setWaterproof] = useState(item?.waterproof ?? false);
  const [inLaundry, setInLaundry] = useState(item?.inLaundry ?? false);
  const [photo, setPhoto] = useState<PhotoChange>(initialPhoto ? { kind: 'new', blob: initialPhoto } : { kind: 'keep' });
  const preview = useObjectUrl(photo.kind === 'new' ? photo.blob : null);
  // Scherpere versie van een nieuwe foto, om uit bij te snijden.
  const [source, setSource] = useState<Blob | null>(initialSource ?? null);
  // Kwartslagen die de scherpe versie nog moet draaien; dat doen we pas bij het bijsnijden, want het is traag.
  const [sourceTurns, setSourceTurns] = useState(0);
  // De nieuwe foto in twee versies: gewoon en zonder achtergrond. `photo` is de versie die je kiest.
  const [plain, setPlain] = useState<Blob | null>(initialPhoto ?? null);
  const [cutout, setCutout] = useState<Blob | null>(null);
  const [cutoutStatus, setCutoutStatus] = useState<'idle' | 'busy' | 'failed'>(initialPhoto ? 'busy' : 'idle');
  // Telt mee met elke nieuwe foto, zodat een trage uitkomst van een vorige foto niet meer telt.
  const photoVersion = useRef(0);
  // Wat voor foto er al bij dit stuk hoort: met of zonder achtergrond.
  const [storedKind, setStoredKind] = useState<'plain' | 'cutout' | null>(null);
  // De foto die nu in de bijsnijd-editor open staat.
  const [cropping, setCropping] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /** Kleur uit de foto voorstellen, zolang je de kleur nog niet zelf koos. */
  async function suggestColor(blob: Blob) {
    const detected = await detectColors(blob).catch(() => null);
    if (!detected) return;
    if (!colorChosen) {
      setColor(detected.primary.id);
      setColorHint(colorHintText(detected.primary.id));
    }
    if (!color2) setSecondSuggestion(detected.secondary?.id ?? null);
  }

  /** Zoekt het kledingstuk in de foto; lukt dat, dan kiezen we de versie zonder achtergrond. */
  async function tryCutout(from: Blob): Promise<Blob | null> {
    const version = ++photoVersion.current;
    setCutout(null);
    setCutoutStatus('busy');
    // Eerst het scherm laten bijwerken; het rekenen zelf duurt even.
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (version !== photoVersion.current) return null;
    const result = await removeBackground(from).catch(() => null);
    if (version !== photoVersion.current) return null;
    setCutout(result);
    setCutoutStatus(result ? 'idle' : 'failed');
    if (result) {
      setPhoto({ kind: 'new', blob: result });
      // Zonder vloer eromheen is de kleur nauwkeuriger te herkennen.
      await suggestColor(result);
    }
    return result;
  }

  // Een foto die net gemaakt is, meteen van de achtergrond ontdoen.
  useEffect(() => {
    const from = initialSource ?? initialPhoto;
    if (!from) return;
    const timer = setTimeout(() => void tryCutout(from));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- alleen bij het openen van het formulier
  }, []);

  // Bij een bestaand stuk: kijken of de foto nog een achtergrond heeft.
  useEffect(() => {
    if (!item?.hasPhoto) return;
    let cancelled = false;
    getPhoto(item.id)
      .then((stored) => !cancelled && stored && setStoredKind(isCutout(stored) ? 'cutout' : 'plain'))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.hasPhoto]);

  /** Een nieuwe of aangepaste foto gebruiken: eerst gewoon, daarna zonder achtergrond als dat lukt. */
  async function applyPhoto(blob: Blob, large: Blob | null) {
    setSource(large);
    setSourceTurns(0);
    setPhoto({ kind: 'new', blob });
    if (isCutout(blob)) {
      photoVersion.current++;
      setPlain(null);
      setCutout(null);
      setCutoutStatus('idle');
      await suggestColor(blob);
      return;
    }
    setPlain(blob);
    if (!(await tryCutout(large ?? blob))) await suggestColor(blob);
  }

  /** De foto van een bestaand stuk alsnog van de achtergrond ontdoen. */
  async function cutStoredPhoto() {
    const stored = item && (await getPhoto(item.id).catch(() => undefined));
    if (!stored) return setError('De foto kon niet worden geladen.');
    setPlain(stored);
    setPhoto({ kind: 'new', blob: stored });
    await tryCutout(stored);
  }

  /** Schaduw verzachten op een foto die al eerder van de achtergrond is ontdaan. */
  async function softenStoredPhoto() {
    setBusy(true);
    setError('');
    try {
      const stored = item && (await getPhoto(item.id));
      if (!stored) throw new Error('Geen foto');
      setPhoto({ kind: 'new', blob: await softenPhoto(stored) });
    } catch {
      setError('De schaduw verzachten is niet gelukt.');
    } finally {
      setBusy(false);
    }
  }

  async function rotate() {
    setBusy(true);
    setError('');
    try {
      if (photo.kind === 'keep' && item) {
        const stored = await getPhoto(item.id);
        if (!stored) throw new Error('Geen foto');
        const turned = await rotatePhoto(stored);
        setPhoto({ kind: 'new', blob: turned });
        if (!isCutout(turned)) setPlain(turned);
      } else if (photo.kind === 'new') {
        const turn = (blob: Blob | null) => (blob ? rotatePhoto(blob) : null);
        const [newPlain, newCutout] = await Promise.all([turn(plain), turn(cutout)]);
        setPlain(newPlain);
        setCutout(newCutout);
        setSourceTurns((turns) => turns + 1);
        const chosen = photo.blob === cutout ? newCutout : photo.blob === plain ? newPlain : await rotatePhoto(photo.blob);
        if (chosen) setPhoto({ kind: 'new', blob: chosen });
      }
    } catch {
      setError('Draaien is niet gelukt.');
    } finally {
      setBusy(false);
    }
  }

  function removePhoto() {
    photoVersion.current++;
    setPlain(null);
    setCutout(null);
    setSource(null);
    setCutoutStatus('idle');
    setPhoto({ kind: 'remove' });
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const large = await resizeImage(file, CROP_SOURCE_PX);
      const blob = await resizeImage(large);
      await applyPhoto(blob, large);
    } catch {
      setError('Deze foto kon niet worden gelezen. Probeer een JPG- of PNG-bestand.');
    } finally {
      setBusy(false);
      input.value = '';
    }
  }

  /** Bijsnijd-editor openen met de beste versie van de foto die we hebben. */
  async function openCrop() {
    if (photo.kind === 'new') {
      const from = source && (await rotatePhoto(source, sourceTurns).catch(() => null));
      setCropping(from ?? plain ?? photo.blob);
    } else if (item?.hasPhoto) {
      const stored = await getPhoto(item.id).catch(() => undefined);
      if (stored) setCropping(stored);
      else setError('De foto kon niet worden geladen.');
    }
  }

  async function handleCropped(cropped: Blob) {
    setCropping(null);
    await applyPhoto(cropped, null);
  }

  function chooseColor(id: string) {
    setColor(id);
    setColorChosen(true);
    setColorHint('');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (occasions.length === 0) {
      setError('Kies minstens één gelegenheid.');
      return;
    }
    const parsedPrice = price.trim() === '' ? undefined : Number(price.replace(',', '.'));
    if (parsedPrice !== undefined && (Number.isNaN(parsedPrice) || parsedPrice < 0)) {
      setError('Vul een geldige prijs in, bijvoorbeeld 39,95.');
      return;
    }
    const hasPhoto =
      photo.kind === 'new' ? true : photo.kind === 'remove' ? false : (item?.hasPhoto ?? false);
    setBusy(true);
    try {
      await onSave(
        {
          ...item,
          id: item?.id ?? newId(),
          name: typedName?.trim() || suggestedName,
          category,
          accessoryType: category === 'accessoire' ? accessoryType : undefined,
          pattern: pattern === 'effen' ? undefined : pattern,
          color2: color2 && color2 !== color ? color2 : undefined,
          occasions,
          price: parsedPrice,
          createdAt: item?.createdAt ?? Date.now(),
          color,
          warmth,
          waterproof,
          inLaundry: inLaundry || undefined,
          hasPhoto,
          updatedAt: Date.now(),
        },
        photo,
      );
    } catch {
      setError('Opslaan is niet gelukt. Probeer het nog eens.');
      setBusy(false);
    }
  }

  const showExistingPhoto = photo.kind === 'keep' && item?.hasPhoto;
  const previewClass =
    photo.kind === 'new' && isCutout(photo.blob) ? 'photo-preview photo-preview--cutout' : 'photo-preview';
  const hasAnyPhoto = !!preview || !!showExistingPhoto;

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form className="sheet" onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()}>
        <div className="card-title-row">
          <h2>{item ? 'Kledingstuk bewerken' : 'Kledingstuk toevoegen'}</h2>
          {progress && <span className="badge">{progress}</span>}
        </div>

        {onBuildAround && (
          <button type="button" className="button button--secondary" onClick={onBuildAround}>
            Outfit rond dit stuk
          </button>
        )}

        <div className="photo-block">
          {preview && <img className={previewClass} src={preview} alt="Foto van het kledingstuk" />}
          {showExistingPhoto && item && (
            <div className="photo-preview">
              <ItemPhoto item={item} />
            </div>
          )}
          {!hasAnyPhoto && <div className="photo-preview photo-preview--empty">Nog geen foto</div>}
          <div className="photo-actions">
            <label className="button button--secondary">
              {hasAnyPhoto ? 'Opnieuw' : 'Foto maken'}
              <input type="file" accept="image/*" capture="environment" onChange={handleFile} hidden />
            </label>
            <label className="button button--ghost">
              Uit galerij
              <input type="file" accept="image/*" onChange={handleFile} hidden />
            </label>
            {hasAnyPhoto && (
              <button type="button" className="button button--ghost" onClick={openCrop}>
                Bijsnijden
              </button>
            )}
            {hasAnyPhoto && (
              <button
                type="button"
                className="button button--ghost"
                onClick={rotate}
                disabled={busy || cutoutStatus === 'busy'}
              >
                Draaien
              </button>
            )}
            {hasAnyPhoto && (
              <button type="button" className="link-button" onClick={removePhoto}>
                Foto verwijderen
              </button>
            )}
          </div>
        </div>

        {hasAnyPhoto && (
          <div className="cutout" aria-live="polite">
            {cutoutStatus === 'busy' && <p className="hint">Achtergrond weghalen…</p>}
            {cutoutStatus === 'failed' && (
              <p className="hint">
                Ik kan het kledingstuk niet goed van de ondergrond onderscheiden, dus ik houd de gewone foto. Leg het op een
                effen ondergrond in een andere kleur, bijvoorbeeld iets wits op iets donkers.
              </p>
            )}
            {plain && cutout && (
              <div className="segmented" role="radiogroup" aria-label="Welke foto">
                {[
                  { label: 'Zonder achtergrond', blob: cutout },
                  { label: 'Gewone foto', blob: plain },
                ].map((version) => (
                  <label key={version.label}>
                    <input
                      type="radio"
                      name="photo-version"
                      checked={photo.kind === 'new' && photo.blob === version.blob}
                      onChange={() => setPhoto({ kind: 'new', blob: version.blob })}
                    />
                    <span>{version.label}</span>
                  </label>
                ))}
              </div>
            )}
            {showExistingPhoto && storedKind === 'plain' && cutoutStatus === 'idle' && (
              <button type="button" className="button button--secondary" onClick={cutStoredPhoto}>
                Achtergrond weghalen
              </button>
            )}
            {showExistingPhoto && storedKind === 'cutout' && (
              <button type="button" className="button button--secondary" onClick={softenStoredPhoto} disabled={busy}>
                Schaduw verzachten
              </button>
            )}
          </div>
        )}

        <label className="field">
          <span>Categorie</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        {category === 'accessoire' && (
          <label className="field">
            <span>Soort accessoire</span>
            <select value={accessoryType} onChange={(e) => setAccessoryType(e.target.value as AccessoryType)}>
              {ACCESSORY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                  {t.hint ? ` (${t.hint})` : ''}
                </option>
              ))}
            </select>
            <small className="hint">Kastje stelt sjaal, muts, zonnebril, pet en paraplu vanzelf voor bij het juiste weer.</small>
          </label>
        )}

        <label className="field">
          <span>Naam</span>
          <input
            value={typedName ?? suggestedName}
            onChange={(e) => setTypedName(e.target.value)}
            // Tik je op de voorgestelde naam, dan typ je er zo een andere overheen.
            onFocus={(e) => typedName === null && e.target.select()}
            placeholder={suggestedName}
          />
        </label>

        <fieldset className="field">
          <legend>Kleur: {colorInfo(color).label.toLowerCase()}</legend>
          {colorHint && <small className="hint hint--accent">{colorHint}</small>}
          <div className="swatches">
            {COLORS.map((c) => (
              <label key={c.id} className="swatch" title={c.label}>
                <input
                  type="radio"
                  name="color"
                  value={c.id}
                  checked={color === c.id}
                  onChange={() => chooseColor(c.id)}
                />
                <span className="swatch-dot" style={{ background: c.hex }} />
                <span className="swatch-label">{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Patroon</legend>
          <div className="chip-row">
            {PATTERNS.map((p) => (
              <button
                type="button"
                key={p.value}
                className={pattern === p.value ? 'chip chip--active' : 'chip'}
                aria-pressed={pattern === p.value}
                onClick={() => setPattern(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Tweede kleur: {color2 ? colorInfo(color2).label.toLowerCase() : 'geen'}</legend>
          {secondSuggestion && !color2 && (
            <p className="hint hint--accent second-hint">
              Ik zie ook {colorInfo(secondSuggestion).label.toLowerCase()} in de foto. Is dat een tweede kleur, bijvoorbeeld
              bij strepen?{' '}
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setColor2(secondSuggestion);
                  setSecondSuggestion(null);
                }}
              >
                Ja, toevoegen
              </button>
            </p>
          )}
          <div className="swatches">
            <button
              type="button"
              className={color2 ? 'chip' : 'chip chip--active'}
              aria-pressed={!color2}
              onClick={() => setColor2(null)}
            >
              Geen
            </button>
            {COLORS.filter((c) => c.id !== color).map((c) => (
              <label key={c.id} className="swatch" title={c.label}>
                <input type="radio" name="color2" checked={color2 === c.id} onChange={() => setColor2(c.id)} />
                <span className="swatch-dot" style={{ background: c.hex }} />
                <span className="swatch-label">{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Warmte: {WARMTH_LABELS[warmth].toLowerCase()}</legend>
          <div className="segmented">
            {WARMTH_LEVELS.map((level) => (
              <label key={level}>
                <input
                  type="radio"
                  name="warmth"
                  checked={warmth === level}
                  onChange={() => setChosenWarmth(level)}
                />
                <span>{level}</span>
              </label>
            ))}
          </div>
          <small className="hint">1 = heel licht (zomer), 5 = heel warm (winter)</small>
        </fieldset>

        <label className="check">
          <input type="checkbox" checked={waterproof} onChange={(e) => setWaterproof(e.target.checked)} />
          <span>Waterdicht</span>
        </label>

        {item && (
          <label className="check">
            <input type="checkbox" checked={inLaundry} onChange={(e) => setInLaundry(e.target.checked)} />
            <span>In de was</span>
          </label>
        )}

        <fieldset className="field">
          <legend>Gelegenheid</legend>
          <div className="chip-row">
            {OCCASIONS.map((o) => {
              const active = occasions.includes(o.value);
              return (
                <button
                  type="button"
                  key={o.value}
                  className={active ? 'chip chip--active' : 'chip'}
                  aria-pressed={active}
                  onClick={() =>
                    setOccasions((current) =>
                      active ? current.filter((x) => x !== o.value) : [...current, o.value],
                    )
                  }
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="field">
          <span>Prijs (optioneel)</span>
          <input
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Bijv. 39,95"
          />
          <small className="hint">Voor "prijs per keer dragen" bij Inzicht.</small>
        </label>

        {error && <p className="error">{error}</p>}

        <div className="sheet-actions">
          {onSkip && (
            <button type="button" className="button button--ghost" onClick={onSkip}>
              Overslaan
            </button>
          )}
          {onArchive && (
            <button type="button" className="button button--ghost" onClick={onArchive}>
              Archiveren
            </button>
          )}
          {onDelete && (
            <button type="button" className="button button--danger" onClick={onDelete}>
              Verwijderen
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="button button--ghost" onClick={onCancel}>
            Annuleren
          </button>
          <button type="submit" className="button" disabled={busy || cutoutStatus === 'busy'}>
            {busy ? 'Bezig…' : 'Opslaan'}
          </button>
        </div>
      </form>
      {cropping && <PhotoEditor photo={cropping} onDone={handleCropped} onCancel={() => setCropping(null)} />}
    </div>
  );
}
