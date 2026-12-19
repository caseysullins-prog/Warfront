# Plan

Decisions: start in 1100, Medieval II-style free-roaming campaign map, full-length campaigns, save games.
Web first (three.js, playable from a link on a phone), then wrapped as iOS/Android apps.

## Milestones
1. **Battle prototype** (this): deployment, drag-to-form lines, tap orders, run, brace, loose, fire at will,
   morale and routing, flanking, charges, fatigue, terrain height and forests, battle AI, sound, battle autosave.
2. **Campaign map**: Europe, North Africa and the Middle East, ~100 provinces with castles and cities,
   armies with movement points, battles launched from the map, multiple save slots.
3. **Economy and AI**: buildings, recruitment, taxes and upkeep, public order, faction AI, diplomacy.
4. **Medieval systems**: religion and papal authority, crusades and jihads, agents, dynasties and traits, sieges.
5. **Polish and stores**: tutorial, music, balancing from AI-vs-AI campaign runs, app packaging.

## Save games
Battle and campaign state are plain JSON, so a save is the state itself. The battle is autosaved
every 20 s and when the app goes to the background. The campaign gets named save slots and an export string.
