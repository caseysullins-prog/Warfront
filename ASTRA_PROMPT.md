# Brief for Astra: rebuild the graphics of Realm at War

## What the game is
Realm at War is a medieval grand-strategy war game for phones, playable in a browser. It starts in 1100. The map runs from Ireland to the Caspian and the Sahara, so it covers Europe, the Middle East and North Africa.

It has two layers:
1. **Campaign map:** a free-roaming 3D map, turn-based. Armies with banners, settlements that grow, provinces, borders, sieges.
2. **Real-time 3D battles:** open-field battles and sieges with walls, gates, rams, ladders and siege towers. Hundreds of soldiers fight with morale, routing, flanking and charges.

The gameplay, simulation and UI flow already work and stay as they are. **Your job is the look.**

## The goal
Make it look as close as possible to a modern remake of **Total War: Medieval II**, the way that game would look rebuilt today. It must still run smoothly on a phone (Total War: Rome runs on an iPhone, so aim for that bar).

## Step 1: research first
Before you design anything, research the Total War medieval games, especially Medieval II and the medieval-era DLCs and spin-offs, plus how the later titles (Three Kingdoms, Warhammer, Pharaoh) present battles and the campaign. Write a short visual style guide covering:

- **Campaign map:**
  - terrain palette and texturing by region: green Europe, Mediterranean scrub, steppe, desert, snowy mountains;
  - how coastlines and sea look;
  - parchment and vignette framing;
  - province borders and faction colours;
  - settlement models by size and culture: Western stone castles and cities, Islamic domes and minarets, Byzantine and Orthodox churches, Rus timber;
  - army figures with faction banners;
  - movement path arrows;
  - how the zoomed-out "strategic" view looks.
- **Battles:**
  - soldier silhouettes and heraldry by unit class (knights, men-at-arms, spearmen, archers, crossbowmen, axemen, mounted sergeants, general's bodyguard);
  - unit banners and the floating unit icons over each unit;
  - selection rings and movement or formation-drag previews;
  - the deployment zone;
  - terrain, grass, forests, sky and lighting;
  - siege walls, towers, gatehouse, settlement interior;
  - arrows, dust and blood-free impact feedback.
- **UI:**
  - the Medieval II look: parchment, carved wood and stone, gilt trim, medieval serif lettering, illuminated-manuscript accents;
  - the unit-card bar, the top resource bar, settlement and army panels, end-turn button, pre-battle and post-battle screens, the main menu.

Capture the feel, not the property. Use original art only. Do not use any Creative Assembly or SEGA assets, logos, unit card art, fonts that are their property, or names. "Looks like a Medieval II remake" means the same style, mood and readability, built from our own assets.

## Step 2: read the code so the designs match the real game
I'll give you access to the private repository **caseysullins-prog/realm-at-war** (branch `main`). It is plain JavaScript ES modules with no build step. It uses three.js 0.187, loaded from jsDelivr.

Read these files to understand the gameplay loop and what each screen shows.

**Screens and flow:**
- `index.html`: all screens and CSS (home, campaign UI, battle HUD, modals).
- `src/main.js`: home screen: Continue, New campaign (pick a faction), Load, Quick battle.

**Campaign screen:**
- `src/ui/campaignScreen.js`:
  - the top bar (faction, florins, turn and date, towns);
  - the army panel (units, movement, merge/split, assault, lift siege);
  - the settlement panel (overview, build, recruit, garrison tabs, taxes);
  - map taps, path preview and confirm, the pre-battle choice (Fight / Auto-resolve / Withdraw), capture (Occupy or Sack), the Realm/diplomacy screen, and the save menu.
- `src/render/mapview.js` and `src/render/mapmodels.js`: the current campaign map renderer:
  - terrain mesh built from `src/data/map.json`;
  - ownership tint, borders, settlement meshes by kind, level and culture;
  - army figures, banners, siege rings, path lines, labels, camera.
- `src/campaign/data.js`: the 19 factions (colours, culture, religion) and the 131 settlements.
- `src/campaign/rules.js`: settlement levels, buildings and recruitable units.

**Battle screen:**
- `src/ui/battleScreen.js`:
  - the battle HUD (unit cards, strength bar, clock, speed, pause, stances, run, fire at will);
  - deployment;
  - siege controls (ram, climb, man the walls) and the result screen.
- `src/render/view.js` and `src/render/models.js`: the current battle renderer:
  - instanced soldiers;
  - unit banners as sprites;
  - arrows, selection and drag previews, terrain, forests, siege walls, gates, towers and settlement meshes, picking.
- `src/sim/units.js`: every unit type with its stats and icon.
- `src/sim/siege.js`: wall, gate, tower and plaza layout.
- `src/sim/terrain.js`: battle terrain.
- `src/ui/icons.js`: unit-class icons and banner art.

Treat `src/sim/*` and `src/campaign/*` as read-only. They define what the art must represent. Keep every element and control the UI shows today. You may restyle it, rearrange it and make it more readable, but don't drop features.

## Phone performance budget
- **Battles:** about 2,000 soldiers on screen.
  - Soldiers stay instanced: one draw call per unit type or part, not per soldier.
  - Very low-poly figures, about 100–300 triangles each, with texture atlases.
  - Aim for under about 60 draw calls in a siege and 60 fps on a recent iPhone.
- **Campaign map:**
  - one terrain mesh, roughly 500×350 vertices today;
  - settlement and army models are low-poly and merged where possible.
- **Textures:** small and atlased (WebP or PNG, power-of-two sizes).
  - No post-processing that a phone can't afford.
  - Cheap fake effects are fine: baked AO, vertex colour, a fog gradient, a sky dome.
- **Layout:** works in portrait and landscape.
  - Touch targets of at least 44 px.
  - Respects notches with `env(safe-area-inset-*)`.

## What to deliver
Hand everything back to me, the developer. I'll integrate it into the game.

1. The style guide from step 1, with reference notes.
2. Mock-ups of the key screens, in portrait and landscape:
   - main menu;
   - campaign map (zoomed in and zoomed out);
   - army panel, settlement panel, pre-battle and post-battle screens;
   - battle deployment, battle in progress, siege.
3. Assets:
   - low-poly models (glTF/GLB) for every unit class (with culture variants where it matters), horses, settlements by level and culture, siege walls, towers and gatehouse, rams, ladders and siege towers, campaign army figures and banners;
   - texture atlases;
   - the terrain palette and textures;
   - UI art (frames, buttons, panels, unit-card frames, faction shields, icons) as SVG or PNG;
   - fonts that are free to use (Google Fonts is fine).
4. Code where it helps. Write it as drop-in three.js 0.187 ES modules that keep the current renderer interfaces:
   - the `BattleView` methods called by `battleScreen.js`;
   - the `MapView` methods called by `campaignScreen.js`;
   - the CSS and HTML structure used by `index.html`.
5. A short integration note for each delivery:
   - which file it replaces or adds;
   - what it expects;
   - its triangle, draw-call and texture budget.

## Rules
- **Do not push, commit or open pull requests on any git repository.** Don't change the repo at all. Treat it as read-only reference.
- Send your designs, assets and code back to me as files. I'll put them into the game, test them on phone sizes, and wire them to the existing gameplay.
- Don't change gameplay, rules, balance or the simulation. If a visual idea needs a gameplay change, list it as a suggestion instead.
