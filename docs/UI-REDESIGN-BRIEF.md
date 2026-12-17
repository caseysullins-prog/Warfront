# Warfront: UI and graphics redesign brief

Repo: github.com/caseysullins-prog/Warfront (branch `master`). **First read `docs/GAME-FLOW.md` and look at `docs/screens/`** (how the game plays and what every screen looks like today), then read this whole file before proposing anything.

## Goal
Make Warfront look and feel dramatically better ("100x cooler") while staying on theme: a gritty, modern military command game on a phone. Think premium mobile strategy (polished HUDs, tactile buttons, satisfying feedback), not a web page.

## How we work: nothing changes without the owner's OK
1. **Phase 1: concepts only. No code.** Deliver mockup images (phone portrait, 390x844) for the screens below, plus a short style guide (palette, type scale, components, motion ideas). The owner reviews and picks a direction.
2. **Phase 2: code, after approval only.** Deliver the changes as files or a patch (a zip, or a branch named `ui-redesign` if you can push). **Never push to `master`.** Claude (the game's developer) will integrate the changes, run the test suite, and publish a private preview for the owner to approve before anything goes live.
3. Small, reviewable steps beat one giant rewrite: e.g. first the main menu + top bar, then the bottom sheet/tabs, then the map, then battles.

## Screens to redesign (priority order)
1. **Main menu**: campaign cards (Operation Liberty, Operation Iron Tide, World Conquest), Start button, unit preview carousel. `src/ui/mainmenu.js` (has its own CSS).
2. **Strategic HUD**: top bar (rank badge, funds, regions, pause, sound), live news ticker, "Next step" hint card. `src/index.html` (shell markup + most CSS), `src/ui/shell.js`, `src/ui/ui.js`.
3. **Bottom sheet + tabs**: Region, Army (recruit cards with unit portraits), Base (buildings, research tree), Orders, Log. `src/ui/ui.js`, `src/ui/command.js`, `src/index.html`.
4. **World map**: region shapes, borders, owner colours, troop badges, front lines, attack arrows, capture effects. `src/map/mapview.js`, `src/map/fx.js`.
5. **Command battles** (real-time squad battles, top-down): HUD (objective flags, force bars, timer), squad cards, order bar, support buttons (artillery, rockets, smoke, air strike), minimap, battle messages, result screen. `src/battle/tac/hud.js`, `src/battle/tac/render.js` (canvas sprites and effects). Effects were just tuned: explosions must stay within their blast circle.
6. **Modals**: promotion, battle result, defence alert.

Unit portraits: painted WebP images in `art/<faction>/<unit>.webp` (factions: us, ip, euro, east, gulf, south, afr; units: inf, tank, arty, heli, drone). `src/ui/unitart.js` picks them, with a drawn-SVG fallback. Keep that art style; new UI should frame it well.

## Hard rules (do not break)
- **Phone first**: portrait 390x844, must also fit 360x740. Tap targets at least 44px. No hover-only controls. One-handed use where possible; the map must stay visible and playable while panels are open.
- **No `alert()` / `confirm()`**; use in-game UI. No emoji.
- **Fonts**: Oswald (headings, numbers) + Inter (body). You may propose a third display face only if it is free and self-hostable.
- **Theme**: dark olive military. **USA / Atlantic Coalition is always blue `#4a90e2`; Iron Pact is always red `#e0513b`.** Other factions: Euro Accord `#9a7ae0`, Eastern Concord `#e08a3b`, Gulf Compact `#d9c23b`, Southern League `#3bb3a6`, Pan-African Front `#c9785a`.
- **Iron Pact is a fictional bloc**; never name or depict real governments as villains. No real national flags or real military insignia; factions use coloured roundels.
- **Soldiers have no visible faces** (balaclavas, goggles, helmet shadow); detail goes into kit and weapons.
- **Tech**: vanilla JavaScript ES modules, no frameworks, bundled by esbuild (`node tools/build.mjs` builds `index.html`). Everything is CSS/SVG/canvas: keep it light (the whole game is ~0.7 MB + ~1.2 MB of portraits). Images you add must be small WebP/SVG. Must run smoothly on mid-range phones (canvas battles at 60fps).
- **Don't change game rules, numbers or AI.** Visuals and UI only. Keep every existing button, id and `data-*` attribute that code or tests rely on (`tools/smoke.mjs`, `tools/tac-test.mjs`, `tools/ui-audit.mjs` click them), or list every rename explicitly.
- `localStorage` access stays inside try/catch.

## Ideas we like (use, improve, or ignore)
- Tactical-display feel: subtle scanlines/grain, corner brackets, stencil labels, hazard stripes used sparingly, glowing faction-colour edges on the selected region/unit.
- Satisfying feedback: button press depth, counters that tick up, capture flashes, rank-up moment, battle result screen with medals/stats.
- Clearer at-a-glance state: who owns what, where the fronts are, what is under attack and how long until it lands.
- Motion that respects performance and `prefers-reduced-motion`.

## Deliverables for phase 1
- 6-10 mockup images (the screens above, plus one key state each: e.g. region under attack, research tree, battle mid-fight, victory screen).
- A one-page style guide: colours (with hex), type scale, button/card/badge components, icon style, motion notes.
- A short list of the changes you would make per file (no code yet).
