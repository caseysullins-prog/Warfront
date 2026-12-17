# Warfront: how the game plays (read before designing UI)

Screenshots of every current screen are in `docs/screens/` (phone, 390x844). Look at them alongside this file.

## The fantasy in one line
You are a young officer running a war from your phone: a live world map where fronts move in real time, and when it matters you zoom into a real-time squad battle and lead it yourself.

## It is a real-time game, not turn-based
- The world ticks every moment the app is open: money flows in per second, enemies build up and attack, and battles resolve on their own timers. It pauses when the app is closed (no offline progress).
- So the UI is a **command console you glance at and react to**, not a menu you browse. The map is always the main view; panels are tools that slide over it and get out of the way.
- Typical phone session: 5-15 minutes. A full campaign: 35-60 minutes.

## The core loop (every 30 seconds to 2 minutes)
1. **Glance**: top bar (rank, funds and income per second, regions held) and the live ticker. Is anything under attack? (Attacks gather for 20 seconds first; the player gets a warning with a countdown.)
2. **React**: tap the threatened region and send reserves ("Send all"), or open the defence battle.
3. **Spend**: Army tab to recruit units (infantry, tanks, rocket artillery, helicopters, drones). Units wait as reserves at HQ until sent.
4. **Expand**: tap a neighbouring region:
   - **Neutral**: "Secure" it for money.
   - **Enemy**: the odds bar shows your strength vs theirs and the % to win. Then choose:
     - **Quick resolve:** instant result.
     - **Command the assault:** play it yourself.
5. **Build up**: Base tab for buildings (each unlocks a unit type and boosts it), the region's export building (more income), and the research tree.
6. **Progress**: Orders tab missions give XP. XP brings promotions (2nd Lieutenant to General), and each rank unlocks buildings, units, abilities (air strike, paratroopers, missile, bombers) and research rows. A promotion is a big moment.
7. Repeat while the enemy pushes back.

## What must be glanceable at all times (strategic screen)
- Who owns what: faction colours on the map, with the player's own territory obvious.
- Where the fronts are and what is under attack, with a countdown.
- Money and income, rank and XP progress.
- What the player can do next, without reading paragraphs: recruit, secure, attack, defend.

## Modes
- **Operation Liberty**: the player is the US-led coalition (blue) vs the Iron Pact (red, fictional). Win by taking Moscow.
- **Operation Iron Tide**: the same war from the Iron Pact side. The player is red.
- **World Conquest**: 7 factions, each with its own colour, unit names and portraits. The player picks one; rival AIs fight each other and the player. The map is busier with more colours.

## Command battles (the "lead it yourself" part)
- They take 2-4 minutes in real time, on a top-down map (portrait, scrollable), with 6-10 squads per side: rifle squads, MG team, AT team, sniper, mortar, tanks, IFV, helicopters, drone.
- **Deploy phase:** drag squads in your zone (the defender can place across its half), then press Start.
- **Controls:**
  1. Tap a squad card (bottom row) or a unit on the map.
  2. Pick an order: Move, Fast, Sneak, Attack, Hold, Retreat.
  3. Tap the map.
  4. Support buttons on the right (artillery, rockets, smoke, air strike) have cooldowns, then you tap a target.
- **Goal:** take or hold 3 flags (A, B, C). Force bars at the top show each side's strength.
- **Feedback the player needs:** which squad is selected, what it is doing, who is hurt or pinned or dug in, messages like "Abrams 1-1 hit by Kornet, 33%: pull back!", where the enemy is, and when support is ready.
- The battle result screen ("after-action report") then returns to the map, and the result changes the region.
- **Quick Battle** (`11-quick-battle-lane-mode.png`) is an older, separate lane-defence mode. It currently looks like a different game and should be brought into the same visual language.

## Known UI pain points (from playtests)
- The bottom sheet competes with the map. It must stay compact, and the selected region must stay visible.
- Too much small text in the region panel. Needs stronger hierarchy and icons.
- Front lines and threats are not obvious enough on the map.
- Battle HUD is crowded at 390px wide: the minimap overlaps the support buttons, squad cards are small, and it's easy to give an order to the wrong squad.
- The main menu, strategic screens and battles should feel like one product.

## Tone
Modern military, gritty but clean, dark olive and steel, with faction colour as the accent. It should feel tense and alive: alerts that pulse, counters that tick, satisfying captures and promotions. No cartoon look, no emoji, no gore, and no faces on soldiers.
