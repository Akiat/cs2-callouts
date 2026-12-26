# CS2 Callouts Trainer

Offline-ready Counter-Strike 2 callout trainer with Classic, Reverse, Mastery and Explore modes. The interface is in English by default, with a French toggle in the header. It stores progress in `localStorage`, has no backend and installs as a PWA.

![CS2 Callouts Trainer home screen](docs/screenshot.png)

## Content

The app ships 9 maps and 452 callouts: Mirage (53), Inferno (67), Nuke (41), Ancient (39), Anubis (48), Dust 2 (51), Train (54), Cache (53) and Overpass (46).

Callout names stay in their original CS2 form, and alternate names are kept as aliases that appear in Explore and answer feedback. IDs are stable internal slugs such as `mirage-stairs`; they stay unchanged when a callout is renamed. All nine maps have descriptions written for this project in French and English.

## Modes

- **Classic (Callout to Zone):** a callout name is shown and you click its zone. Question count is configurable from 1 to 999, or set to all callouts on the map. Wrong answers highlight the clicked zone in red and the target zone in green, show the clicked zone name and description, and lock Next for 1.5 seconds.
- **Reverse (Zone to Callout):** the target zone is highlighted without its name. Type the callout and press Enter. Matching ignores case, extra spaces and punctuation, and accepts listed aliases. Question count works the same as Classic.
- **Mastery:** every callout must be answered correctly before the session finishes. Pick one direction or both. In Both, a callout counts as mastered after one correct answer in each direction. Mistakes and skips stay in the pool, and progress saves after each answer.
- **Explore:** hovering a zone shows its name on the map. Clicking anywhere shows the smallest zone containing the point with its name, description and alternative callout names. No timer and no score.

Scoring is shared by all Classic, Reverse and Mastery sessions: 1 point for a correct answer, 0 for a mistake or skip. Completed sessions update per-map, per-mode records with best score, best accuracy and best time.

## Commands

```bash
npm install
npm run dev        # local development server
npm run build      # type-check and build the static PWA into dist/
npm run preview    # serve the production build
npm test           # unit and component tests
npm run verify:data
```

The production build precaches the app shell and all nine radars through a Workbox service worker. After one visit, it reloads offline.

## Architecture

- `src/domain/`: pure TypeScript logic with no React dependency.
  - `types.ts`: `MapDef`, `Callout`, `LocalizedText`, `Zone`, `Question`, `Evaluation` and stats types.
  - `geometry.ts`: hit testing for rectangles, polygons and multi-polygons, bounds, area and hover lookup.
  - `validation.ts`: answer normalization, alias matching and click validation.
  - `scoring.ts`: flat scoring, accuracy and duration formatting.
  - `rounds.ts`: fixed-round generation for Classic and Reverse.
  - `mastery.ts`: mastery units, pool selection, progress and completion.
  - `session.ts`: answer evaluation and stat updates.
  - `persistence.ts`: versioned `localStorage` record for settings, active mastery session, lifetime mastery progress and per-map/per-mode records.
- `src/data/maps/`: one file per map, which is the source of truth for zones, aliases and bilingual descriptions. Add a map by adding a file, its radar in `public/radars/`, and one import in `index.ts`.
- `src/i18n.tsx`: French and English dictionary plus the language context. English is the default.
- `src/components/`: map selection, radar overlay, training panel, feedback, completion screen and records page.
- `src/App.tsx`: app state machine, mode switching, timers and persistence wiring.
- `scripts/verify-data.mjs`: checks map counts, stable IDs, aliases, zone bounds, bilingual descriptions and local 1024x1024 radars.

Zones in `src/data/maps/<map>.ts` can be rectangles, polygons or multi-polygons:

```ts
{ kind: "rect", x: 53, y: 63, w: 5, h: 6 }
{ kind: "polygon", points: [{ x: 50, y: 60 }, { x: 55, y: 61 }, { x: 54, y: 67 }] }
{ kind: "multipolygon", polygons: [[/* points */], [/* points */]] }
```

Hit testing, highlighting, labels, exploration and validation all read zones through `geometry.ts`. Overlapping zones are supported. Hover and Explore pick the smallest zone containing the point, while answer validation checks the target zone directly.

## Radar credits

Radar imagery belongs to Valve Corporation. The maps use assets from the `cs2-map-icons` project by MurkyYT.

Mirage, Inferno, Ancient, Anubis, Dust 2, Train, Cache and Overpass use MurkyYT/Valve radars directly. The Nuke radar is a two-level recomposition of Valve/MurkyYT radar imagery into a single training layout.
