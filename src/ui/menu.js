// Pause button + game menu with 3 save slots. Pausing freezes the war (G.hold); the map stays pannable.
import { G, AB, save, saveSlot, loadSlot, slotInfo} from '../core/state.js';
import { reset } from '../core/sim.js';
import { emit, on } from '../core/bus.js';

const $ = s => document.querySelector(s);
const st = document.createElement('style');
st.textContent = `
:root.pact{--a:#e0513b;--e:#4a90e2}
.pact .tag.A{background:rgba(224,81,59,.2);color:#f59a8b}.pact .tag.E{background:rgba(74,144,226,.2);color:#9cc6f5}
.pact .bop .bb i{background:linear-gradient(#ee6a55,#a3342a)}.pact .bop .bb u{background:linear-gradient(#5aa0ee,#2d6fbf)}
#pause{flex:none;width:44px;height:44px;padding:0;display:grid;place-items:center;background:rgba(34,52,74,.6)}
#pause svg{width:20px;height:20px}
#menu{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:16px;background:rgba(6,9,5,.78);backdrop-filter:blur(3px)}
#menu .dlg{width:min(100%,420px);text-align:left}
#menu h2{font:600 34px Oswald,sans-serif;margin:0 0 2px;text-align:center}#menu .sub{text-align:center;color:var(--mu);margin:0 0 14px}
#menu .slot{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--ln)}
#menu .slot div{flex:1}#menu .slot b{display:block;font:600 16px Oswald,sans-serif}#menu .slot small{color:var(--mu);font-size:13px}
#menu .slot .btn{flex:none}
#menu .stack{display:grid;gap:8px;margin-top:14px}
#menu .btn.gold{background:var(--y);border-color:var(--y);color:#141006}
#paused{position:fixed;left:50%;top:calc(var(--hud) + var(--tk) + 10px + env(safe-area-inset-top));transform:translateX(-50%);z-index:5;padding:6px 14px;border-radius:99px;background:rgba(240,196,25,.92);color:#141006;font:700 14px Oswald,sans-serif;letter-spacing:.08em;pointer-events:none}
`;
document.head.appendChild(st);

const pb = document.createElement('button');
pb.id = 'pause'; pb.className = 'btn'; pb.setAttribute('aria-label', 'Pause and game menu');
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
    return `<div class="slot"><div><b>Slot ${n}</b><small>${s ? `${AB[s.rank]} · ${s.own} regions · ${clock(s.t)} in · ${when(s.ts)}` : 'Empty'}</small></div>
      <button class="btn sm" data-a="save" data-n="${n}">${s ? 'Overwrite' : 'Save'}</button>${s ? `<button class="btn sm" data-a="load" data-n="${n}">Load</button>` : ''}</div>`;
  }).join('');
  menu.innerHTML = `<div class="dlg"><h2>Paused</h2><p class="sub">${msg || 'The war is on hold. Your game also autosaves.'}</p>${slots}
    <div class="stack"><button class="btn gold" data-a="resume">Resume</button><button class="btn" data-a="new">${confirmNew ? 'Tap again to start over' : 'New campaign'}</button></div></div>`;
}
export function openMenu(m = '') { msg = m; confirmNew = 0; G.hold = true; save(); render(); menu.hidden = false; tag.hidden = true; }
function closeMenu(keepPaused) { menu.hidden = true; G.hold = !!keepPaused; tag.hidden = !G.hold; }
pb.onclick = () => openMenu();
menu.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, n = +b.dataset.n;
  if (a === 'resume') closeMenu(false);
  else if (a === 'save') { msg = saveSlot(n) ? `Saved to slot ${n}.` : 'Could not save: storage is blocked in this browser.'; render(); }
  else if (a === 'load') { if (loadSlot(n)) { emit('change'); $('#end') && ($('#end').hidden = true); closeMenu(false); emit('toast', `Loaded slot ${n}`); } else { msg = 'That save could not be read.'; render(); } }
  else if (a === 'new') { if (confirmNew) { reset(); closeMenu(false); } else { confirmNew = 1; render(); setTimeout(() => { if (confirmNew) { confirmNew = 0; if (!menu.hidden) render(); } }, 3000); } }
});
addEventListener('keydown', e => { if ((e.key === 'Escape' || e.key === 'p') && !e.target.closest('input,textarea')) { if (menu.hidden && $('#ov').hidden) openMenu(); else if (!menu.hidden) closeMenu(false); } });

// Title screen gets a Load game button when any slot has a save.
const tgo = $('#tgo');
if (tgo && [1, 2, 3].some(n => slotInfo(n))) {
  const lb = document.createElement('button'); lb.className = 'btn ghost'; lb.textContent = 'Load game';
  lb.onclick = () => { $('#title').hidden = true; G.paused = false; openMenu('Pick a save to load.'); };
  tgo.parentElement.appendChild(lb);
}
on('end', () => { tag.hidden = true; });
