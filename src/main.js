import { G, save } from './core/state.js';
import { tick, log } from './core/sim.js';
import { initMap } from './map/mapview.js';
import { initFx } from './map/fx.js';
import { initUI, renderUI } from './ui/ui.js';
import { initBattle } from './battle/battle.js';
import { initAudio } from './audio/audio.js';
import './ui/shell.js';
import './ui/command.js';
import './ui/menu.js';
import './ui/mainmenu.js';

initMap(document.querySelector('#map'));
initFx();
initBattle();
initUI();
initAudio();
if (!G.S.log.length) log('War has broken out. The Iron Pact is pushing west from Moscow and you have been handed a US command.', 1);
renderUI();

// Fixed-step simulation, 4 ticks per second (as in v1).
setInterval(() => { tick(0.25); if (Math.floor(G.S.t) % 5 === 0 && G.S.t % 1 === 0) save(); renderUI(); }, 250);
window.__warfront = G; // for tests and debugging
