// App shell: home screen, campaign, quick battle.
import { openBattle } from './ui/battleScreen.js';
import { openCampaign } from './ui/campaignScreen.js';
import { loadWorld } from './campaign/world.js';
import { FACTIONS, SETTLEMENTS } from './campaign/data.js';
import { latestSave, readSave, listSaves, syncSaves } from './campaign/save.js';
import { ARMIES } from './sim/units.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
let world = null;
const getWorld = async () => (world ||= await loadWorld());
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function home() {
  app.hidden = false;
  const last = latestSave();
  app.innerHTML = `<div class="modal"><div class="box"><h1>Realm at War</h1><h3>Europe and the Near East, 1100</h3>
    <p>Rule a medieval realm turn by turn, then lead its armies yourself in battles and sieges.</p>
    <div class="btns">${last ? `<button id="hCont" class="main">Continue: ${esc(last.faction)}, ${esc(last.when)}</button>` : ''}<button id="hNew" class="${last ? '' : 'main'}">New campaign</button></div>
    <div class="btns"><button id="hLoad">Load game</button><button id="hQuick">Quick battle</button></div></div></div>`;
  $('hNew').onclick = pickFaction;
  if (last) $('hCont').onclick = () => start({ load: readSave(last.slot) });
  $('hLoad').onclick = loadMenu;
  $('hQuick').onclick = () => { app.hidden = true; openBattle({ quick: true, armies: [ARMIES.england, ARMIES.scotland], playerSide: 0, onEnd: home }); };
}

function pickFaction() {
  const count = (id) => SETTLEMENTS.filter((s) => s[3] === id).length;
  const list = Object.entries(FACTIONS).filter(([, f]) => f.playable);
  app.innerHTML = `<div class="modal"><div class="box"><h1>Choose your realm</h1><div class="fpick">${list.map(([id, f]) => `<button data-f="${id}"><span class="sh" style="background:linear-gradient(135deg, ${f.color} 55%, ${f.color2} 55%)"></span><div><b>${f.short}</b><span>${count(id)} settlements · ${f.religion}</span></div></button>`).join('')}</div>
    <div class="btns"><button id="hBack">Back</button></div></div></div>`;
  app.querySelector('.fpick').onclick = (e) => { const b = e.target.closest('button'); if (b) start({ faction: b.dataset.f }); };
  $('hBack').onclick = home;
}

function loadMenu() {
  const saves = listSaves().filter((s) => s.time);
  app.innerHTML = `<div class="modal"><div class="box"><h1>Load game</h1><div class="slist">${saves.map((s) => `<div class="srow"><div><b>${s.label}</b><span>${esc(s.faction)} · ${esc(s.when)}</span></div><button class="mini" data-load="${s.slot}">Load</button></div>`).join('') || '<p class="note">No saved games yet.</p>'}</div>
    <div class="btns"><button id="hBack">Back</button></div></div></div>`;
  app.querySelector('.slist').onclick = (e) => { const b = e.target.closest('button'); if (b) start({ load: readSave(b.dataset.load) }); };
  $('hBack').onclick = home;
}

async function start(opts) {
  app.innerHTML = '<div class="modal"><div class="box"><h3>Drawing the map…</h3></div></div>';
  const w = await getWorld();
  app.hidden = true;
  await openCampaign(w, opts, home);
}

home();
// cloud saves arrive a moment later; refresh the home screen if it is still showing
syncSaves().then((changed) => { if (changed && document.getElementById('hNew') && !app.hidden) home(); });
$('loading').hidden = true;
