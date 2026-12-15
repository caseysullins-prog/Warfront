# Warfront: Handoff (owner's brief, condensed from the original packet)

Owner: first-time game maker, wants to be involved in big decisions. Keep it fun on a phone.
Taste: Hearts of Iron, Total War, War Thunder, Call of Duty, The Finals, Rainbow Six Siege. Wants **adrenaline** and **getting rich / powerful**.
Locked in: modern era (Abrams, Apaches, Reapers, missiles), whole world map, play as USA, battles both auto-resolved and personally led.
Enemy is the **Iron Pact**, a fictional bloc. Never name real governments as villains.
Goal: fun first; monetization later (rewarded ads, starter packs, commander pass, cosmetics, speed-ups). Retention beats installs.

Style: dark olive military UI (bg #10140e, panel #1a2016), Allied #4a90e2, enemy #e0513b, highlight #f0c419, Oswald + Inter, no emoji, sprites drawn with canvas primitives. 44px tap targets, no hover-only controls. No alert/confirm (build in-page dialogs). localStorage wrapped in try/catch. Only CDN allowed: Google Fonts (already used).

## Step 2: living war (simulation parts)
- Allied regions store a **unit composition** {inf, tank, arty, heli, drone} (map tokens show real types). Enemy/neutral: mix based on strength and game time.
- Reinforcement convoys from HQ to the front, travel time by distance (2-6 s). Enemy rear regions stream reinforcements to their fronts. Enemy bombers raid allied regions; AA defense reduces damage.
- Iron Pact runs **several offensives at once**, ramping 1 → 4 concurrent attacks over time, and invades neutrals. Allied AI makes small local counterattacks at favorable odds, so the front moves both ways.
- **Continuous attrition battles** instead of a coin flip. Each tick the attacker loses k × defender × defense bonus, the defender loses k × attacker, k ≈ 0.12/s with randomness. Ends when a side runs out or after ~15 s. Allied losses come off the composition proportionally.

## Step 3: gameplay and progression
Starting map (already built): Allied US/Canada/Alaska/UK/France/Iberia/Germany/Italy/Scandinavia/Japan/Australia; Iron Pact Moscow (capital), Volga & Urals, Siberia, Russian Far East, Kazakhstan, Mongolia; neutral elsewhere with big neutrals strong (China ~70, India ~60, Turkey ~35, Brazil ~35).
Victory: capture Moscow, then offer "keep playing" or "new campaign". Defeat: lose US East Coast.

Units: Infantry $100 str 1 (Barracks) · M1 Abrams $500 str 6 (Motor pool, 1LT) · HIMARS $900 str 10 (Artillery park, CPT) · AH-64 Apache $1400 str 15 (Airfield, MAJ) · MQ-9 Reaper $3000 str 32 (Drone ops, COL).
Buildings: HQ (income), Barracks, Motor pool, Artillery park, Airfield, AA defense, Drone ops.
Abilities on enemy regions: Airstrike (1LT, $400, −15% min −4, jets visible, 20 s cd) · Paratroopers (CPT, attack up to 2 hops away) · Cruise missiles (LTC, $1500, −30%, 40 s cd) · B-2 strike (BG, −50%).
Ranks XP: [0,120,320,650,1100,1700,2500,3500,4800,6500]. Promotion modal listing what was unlocked.
Troops **travel** from HQ to target (visible); if the destination falls first they return to reserves. Several attacks at once. Each region has an **income value** (US ~6/s, big European economies ~5/s, others 2-4/s). **Fortify** an allied region for money for a defense bonus.
Retention: **Orders** (3 active missions with $ and XP: capture X, secure a neutral, win N led battles, get N kills, recruit N tanks; completed ones are replaced). **Supply drop** free every 3 min worth ~60 s income. **Offline earnings** on return: income × elapsed × 0.3, capped at 2 h, "While you were away…" modal; the world pauses while away.
App-style UI: full-screen map, translucent top HUD (rank insignia, XP bar, funds, income, regions, sound toggle), news ticker ("BREAKING: Iron Pact armor crosses into Poland"), floating zoom/HQ/supply buttons, bottom sheet with tabs Region / Army / Base / Orders / Log (side panel on desktop), title screen with Start/Continue and a 3-bullet how-to.
Sound: all synthesized with WebAudio (noise-burst gunfire, filtered low booms, UI clicks); create AudioContext on first tap; mute toggle.

## Step 4: personal battles upgraded
Hold to fire (aim follows finger; single tap fires once). Weapon bar: MG · Grenade launcher (splash, 4 s cd, 1LT) · Javelin (anti-vehicle, 6 s cd, CPT) · Airstrike (12 s cd). Waves with "WAVE 1/3" banners, kill-streak callouts, hit markers. Enemies fire back (tracers hit your line). Your committed units appear along your line as sprites and auto-fire. Better battlefield art: roads, trees, ruined buildings. Result screen 1-3 stars by line HP left; result feeds back into the map battle, losses scale with HP lost.

## Testing
Headless browser at 390×844: no console errors, a full minute (we use 3) of simulation without NaN, personal battle can be won and lost.
