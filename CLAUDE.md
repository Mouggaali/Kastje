# Kastje

Digitale kledingkast die een outfit voorstelt bij het weer. Online: https://mouggaali.github.io/Kastje/. De map heet
`Kledingkast`, de repository `Kastje`. Gesprekken en alle teksten in de app zijn **Nederlands**.
Hoe elk scherm werkt, staat in [README.md](README.md).

**De repository is openbaar.** Zet er geen eigen kledingfoto's, back-ups of locaties in. Een push naar `main` publiceert
de app als alle controles slagen. Push alleen als de gebruiker erom vraagt.

## Commando's
```bash
npm run dev      # http://localhost:5173
npm run lint
npm test         # rekenregels en schermen (Vitest)
npm run build    # typecontrole en productieversie
```
GitHub draait lint, test en build in deze volgorde. Draai ze alle drie voordat je zegt dat iets klaar is.

## Opbouw
React 19, TypeScript en Vite. Geen extra bibliotheken toevoegen zonder overleg.
- `src/outfit/`: keuzeregels, harmonie, koop-check, paklijst. Instellingen staan bovenaan `outfitLogic.ts`.
- `src/data/`: opslag, foto's, back-up, kleurherkenning en achtergrond weghalen.
- `src/weather/`: Open-Meteo. `src/components/`: schermen. `src/types.ts`: datatypes.
- Rekenwerk hoort in `outfit/` of `data/` met een test ernaast (`naam.test.ts`), niet in een component.

## Afspraken
- **Alles blijft op het apparaat.** Geen server, account of AI-dienst; foto's verlaten het apparaat nooit. Alleen de
  afgeronde locatie of plaatsnaam gaat naar Open-Meteo.
- Gegevens staan in `localStorage` (sleutels `kastje.…`, alleen via `src/data/storage.ts`), foto's in IndexedDB.
- Een nieuw veld moet werken met oude gegevens **en** met een oude back-up (`src/data/backup.ts`).
- Verwijderen en archiveren zijn 6 seconden ongedaan te maken; houd dat zo bij nieuwe acties.
- Wijzig je de werking van `public/sw.js`, verhoog dan `CACHE`.
- Verandert een regel of scherm, werk dan ook `README.md` bij.
