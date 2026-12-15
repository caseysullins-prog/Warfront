# Warfront: build plan (Claude Code's take on HANDOFF.md)

Status: project set up (`v1/` holds the original game, npm map tools installed). No v2 code yet.

## Approach
- Source lives in `src/` as modules (map, sim, fx, ui, battle, audio). A build script bakes the
  world-atlas map data in and outputs **one self-contained `index.html`**, so the existing
  claude.ai Warfront link keeps working and no CDN/ECharts workaround is needed.
- Region shapes (incl. splits of USA/Canada/Russia/China) are computed **at build time**
  (Voronoi of the Appendix A centers, clipped to the country), so the phone only draws
  prebuilt `Path2D`s and hit-tests with `isPointInPath`.
- Simulation is plain JSON state; rendering and swarm effects are disposable decoration on top.
- Every milestone ends with a headless phone-size (390x844) check: no console errors, 60 s of
  sim with no NaN, personal battle winnable and losable. Then a published build to try.

## Milestones
1. **Real map**: canvas world, ~49 regions from Appendix A, pan/pinch/wheel zoom, glowing front
   lines on real borders, sea lanes, badges + names by zoom. v1 rules, Step 3 starting map.
2. **The swarm + a living war**: unit tokens on regions, convoys, jets, ships, attack arrows,
   explosions along fronts; attrition battles; Iron Pact runs 1→4 offensives; allied counterattacks.
   Basic WebAudio sound and phone vibration come here, since they carry most of the adrenaline.
3. **Progression and reasons to return**: new unit list, airstrike/missile abilities,
   promotions modal, orders, supply drop, offline earnings, capture Moscow to win,
   bottom-sheet UI and title screen.
4. **Personal battles 2.0**: hold to fire, weapon bar, waves, enemies fire back, stars.
5. **Playtest and ship**: share the link with a handful of players, watch where they quit, tune.
   Then installable web app, then Google Play. Apple last (web-wrapped games face review
   guideline 4.2 rejections; plan native extras like Game Center and haptics).

## How it gets built: an agent swarm
"Swarm" in the handoff meant building with many AI agents in parallel, not swarming the map.
1. **Foundation (lead, solo):** module layout, shared state schema, map engine (milestone 1).
   Everything else plugs into this, so it is not parallelized.
2. **Fan-out (parallel agents, each in its own git worktree, one module each):**
   - sim: attrition battles, multi-front AI, balance simulator
   - battle: personal battles 2.0
   - progression: units, abilities, orders, supply drop, offline earnings
   - ui: bottom sheet, title screen, promotion modal, news ticker
   - audio + haptics
   - map fx: visible troops, convoys, arrows, explosions (if kept)
3. **Integrate (lead):** merge, run the phone-size headless checks, a reviewer agent hunts bugs.
4. Show the owner a playable build. Repeat fan-out for fixes and tuning.

## Balance
A headless AI-vs-AI simulation script will run whole campaigns fast so numbers (income,
enemy growth, battle rates) are tuned from data, not guesses.
