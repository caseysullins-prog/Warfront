# Realm at War (working title)

A medieval grand-strategy war game for phones: a turn-based campaign map from Iberia to Persia
starting in 1100, with real-time 3D battles. Inspired by the genre, with its own name, art and rules.

## Run it
No build step: plain ES modules, with three.js loaded from a CDN.
Serve the folder (for example `python3 -m http.server`) and open `index.html`.

- `npm test`: headless battle tests (AI vs AI, save/load, unit match-ups)
- `node tools/shot.mjs`: headless browser check at phone sizes, writes screenshots to `shots/`

## Layout
- `src/sim/`: game rules with no graphics, plain JSON state (saves are the state itself)
  - `battle.js`: every soldier simulated: formations, melee, missiles, charges, morale, rout and rally, fatigue
  - `ai.js`: battle AI (advances in line, flanks with horse, protects archers, cycle-charges)
  - `formation.js`: drag-a-line and group-move layouts shared by player controls and AI
  - `units.js`, `terrain.js`
- `src/render/`: three.js view (instanced low-poly soldiers, terrain, banners, arrows)
- `src/ui/`, `src/main.js`: touch controls and HUD
- `docs/`: research and plan
