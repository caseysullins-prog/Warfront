// Pause button + game menu with 3 save slots. Pausing freezes the war (G.hold); the map stays pannable.
import { G, AB, save, saveSlot, loadSlot, slotInfo} from '../core/state.js';
import { reset } from '../core/sim.js';
import { emit, on } from '../core/bus.js';

const $ = s => document.querySelector(s);
const pb = document.createElement('button');
pb.id = 'pause'; pb.className = 'btn ib'; pb.setAttribute('aria-label', 'Pause and game menu');
pb.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>';
$('#snd').before(pb);
const tag = document.createElement('div'); tag.id = 'paused'; tag.textContent = 'PAUSED'; tag.hidden = true; document.body.appendChild(tag);
const menu = document.createElement('div'); menu.id = 'menu'; menu.hidden = true; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', 'Game menu');
document.body.appendChild(menu);

const when = ts => { if (!ts) return ''; const d = new Date(ts); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
const clock = t => Math.floor(t / 60) + ' min';
let confirmNew = 0, msg = '';
function render() {
  const slots = [1, 2, 3].map(n => {
    const s = slotInfo(n);
    return `<div class="slot${s ? '' : ' mt'}"><span class="no">${n}</span><div><b>${s ? AB[s.rank] + ' · ' + s.own + ' regions' : 'Empty slot'}</b><small>${s ? `${clock(s.t)} in · ${when(s.ts)}` : 'No save yet'}</small></div>
      <button class="btn sm" data-a="save" data-n="${n}">${s ? 'Overwrite' : 'Save'}</button>${s ? `<button class="btn sm gold" data-a="load" data-n="${n}">Load</button>` : ''}</div>`;
  }).join('');
  menu.innerHTML = `<div class="dlg"><h2>Paused</h2><p class="sub">${msg || 'The war is on hold. Your game also autosaves.'}</p>${slots}
    <div class="stack"><button class="btn gold" data-a="resume">Resume</button><button class="btn" data-a="main">Main menu</button><button class="btn dgr" data-a="new">${confirmNew ? 'Tap again to start over' : 'New campaign'}</button></div></div>`;
}
export function openMenu(m = '') { msg = m; confirmNew = 0; G.hold = true; save(); render(); menu.hidden = false; tag.hidden = true; }
function closeMenu(keepPaused) { menu.hidden = true; G.hold = !!keepPaused; tag.hidden = !G.hold; }
pb.onclick = () => openMenu();
menu.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, n = +b.dataset.n;
  if (a === 'resume') closeMenu(false);
  else if (a === 'main') { closeMenu(false); emit('title'); } // switch campaign without reloading
  else if (a === 'save') { msg = saveSlot(n) ? `Saved to slot ${n}.` : 'Could not save: storage is blocked in this browser.'; render(); }
  else if (a === 'load') { if (loadSlot(n)) { emit('change'); $('#end') && ($('#end').hidden = true); closeMenu(false); emit('toast', `Loaded slot ${n}`); } else { msg = 'That save could not be read.'; render(); } }
  else if (a === 'new') { if (confirmNew) { reset(); closeMenu(false); } else { confirmNew = 1; render(); setTimeout(() => { if (confirmNew) { confirmNew = 0; if (!menu.hidden) render(); } }, 3000); } }
});
addEventListener('keydown', e => { if ((e.key === 'Escape' || e.key === 'p') && !e.target.closest('input,textarea')) { if (menu.hidden && $('#ov').hidden && $('#title').hidden) openMenu(); else if (!menu.hidden) closeMenu(false); } });

on('end', () => { tag.hidden = true; });
