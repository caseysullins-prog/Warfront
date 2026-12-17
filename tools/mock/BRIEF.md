# Faction unit portrait mockups (Warfront)
Goal: new SVG unit portraits for World Conquest factions that currently reuse US ('liberty') or Russian ('pact') art.
Must be at least as good as the existing art in /home/user/warfront/src/ui/unitart.js (read ALL of it first: same viewBox, layering,
gradients, backdrop, shadows, outline style, level of detail). If a portrait is not clearly better than reusing the existing art, say so.

Output: ONE file per faction: /home/user/warfront/tools/mock/<id>.js
  import { ... } from '../../src/ui/unitart.js' is NOT possible (helpers are local) -> copy the helpers you need into your file.
  export function art(u, bg = true) -> svg string, u in inf|tank|arty|heli|drone. Same svg root attributes/viewBox as unitart.js art().
  Gradient ids must be unique per faction (prefix with the faction id) so many portraits can sit on one page.
Units (in order inf, tank, arty, heli, drone) and the real equipment silhouette to capture:
  euro  (Euro Accord, colour #9a7ae0): Panzergrenadier (Flecktarn, G36/HK416, Gefechtshelm), Leopard 2A7 (wedge turret, long L/55), M270 MARS II (tracked MLRS box pod), Tiger UHT (tandem cockpit, stub wings), Eurodrone (twin pusher-prop MALE)
  gulf  (Gulf Compact, #d9c23b): commando (desert multicam, beret-less helmet, MPT-76), Altay (Leopard-like turret, desert tan), T-300 Kasirga (8x8 truck MLRS, 4 tubes), T129 ATAK (Mangusta-style slim tandem attack heli), Bayraktar TB2 (inverted-V tail, pusher prop, slim)
  east  (Eastern Concord, #e08a3b): PLA mechanized infantryman (Type 07 digital woodland, QBZ-191, QGF helmet), Type 99A (long hull, angular turret with ERA), PHL-16 (8x8 truck, two large pods), Z-10 (angular stealthy tandem attack heli), Wing Loong II (V-tail, ventral fin, pusher)
  south (Southern League, #3bb3a6): Fuzileiro naval (Brazilian marine woodland camo, IA2 rifle), Leopard 1A5 (older wedge add-on turret, slimmer), Astros II (6x6 truck, two-pod launcher), AS550 Fennec (light single-engine utility, fenestron, rocket pods), Hermes 450 (V-tail, pusher, slim)
  afr   (Pan-African Front, #c9785a): rifle company soldier (South African Soldier-2000 pattern, R4/Vektor rifle), Olifant Mk2 (Centurion-derived, boxy turret, side skirts), Bateleur (truck-mounted 40-tube MLRS on 6x6 SAMIL), Rooivalk (sleek tandem, long nose, cannon chin), Seeker 400 (twin-boom pusher)
Rules: no faces on soldiers (detail goes into helmet, kit, camo, weapon). No emoji, no text in the art. National marking = small faction-colour roundel/flash, no real flags or real insignia.
Test: write a tiny node script that imports your module, calls art() for all 5 units, writes /tmp/claude-0/s/752126119002/scratchpad/mock/<id>.html with them at 240px wide,
then screenshot with Playwright (NODE_PATH=$(npm root -g), require('playwright'), chromium.launch(), deviceScaleFactor 1) and LOOK at the PNG. Iterate until each reads clearly as that vehicle at card size (~80px wide) too.
Keep your final reply short: file path(s), one line per unit on quality, anything you think is weaker than the current art.
