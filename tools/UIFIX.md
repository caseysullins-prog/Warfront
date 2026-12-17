# Strategic-layer UI pass (from two real-UI phone playtests, 390x844)
Work in src/ui/ (ui.js, shell.js, menu.js, mainmenu.js, command.js, mapview if needed), src/index.html (CSS) and, only for messages/reasons, src/core/. Not src/battle/tac/.
Fix, most important first:
1. Map vs bottom sheet: the open panel covers ~60% of the screen, the map is a ~250px strip with dark empty space above/below, selecting a region hides the map, and tapping the map while the sheet is open misses (the map re-pans). Make it map-first: sheet collapsed/peek by default and a short half-height state, the map fills the free space and the selected region stays visible above the sheet; map taps work with the sheet open.
2. Say why actions are unavailable: tapping a non-adjacent region shows no attack buttons and no reason -> "Not bordering your territory: secure X first"; Secure sometimes fails silently -> give the reason. Reuse the existing why/refusal text if there is one.
3. Onboarding: a small "next step" hint for a new player for the first minutes (e.g. recruit -> secure a neutral next to you -> attack), driven by game state, dismissable, never blocking; and make it clear that XP/promotion comes mostly from Orders missions when money piles up behind rank locks (e.g. locked items say "Needs 1LT: complete Orders to earn XP").
4. Research tiles: a locked tile only says "1LT · $1,200" though it also needs the previous row; show the real reason on the tile, and show the selected tile's description next to the grid (not only at the bottom of the pane).
5. Auto-resolve started at "Crushing defeat 11%" with no warning: when odds are bad, the button should read as risky (colour + label like "Attack anyway: 11%"); no confirm()/alert.
6. The "Add X garrison" button label confuses (it pulls troops and leaves a region empty): rename/clarify.
7. Army tab layout jumps when the underdog bonus line appears: reserve the space.
8. Promotion modals appearing during play swallow taps: make them not eat the tap that was meant for something else (e.g. ignore taps for the first ~400ms, or show as non-blocking banner).
Check each fix with Playwright screenshots at 390x844 (deviceScaleFactor 1) in both the campaign and World Conquest; put before/after screenshots in /tmp/claude-0/s/752126119002/scratchpad/ui/.
