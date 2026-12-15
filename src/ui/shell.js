// App shell: title screen, bottom sheet tabs (side panel on desktop), news ticker, sound toggle.
// Self-initializes on import. Panel contents are rendered by ui.js into the same element ids.
import { G } from '../core/state.js';
import { reset } from '../core/sim.js';
import { on } from '../core/bus.js';
import { isMuted, setMuted } from '../audio/audio.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const sheet = $('#sheet');
let cur = 'region';

// ---- bottom sheet ----
function tab(t, open = true) {
  cur = t;
  for (const b of $$('.tab')) { b.setAttribute('aria-selected', b.dataset.t === t); if (b.dataset.t === t) b.classList.remove('dot'); }
  for (const p of $$('.pane')) p.hidden = p.dataset.p !== t;
  if (open) sheet.classList.add('open');
  $('.panes').scrollTop = 0;
}
$('.tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (!b) return;
  if (b.dataset.t === cur && sheet.classList.contains('open')) sheet.classList.remove('open'); else tab(b.dataset.t);
});
$('#grab').onclick = () => sheet.classList.toggle('open');
on('select', () => tab('region'));
on('order:done', () => { if (cur !== 'orders' || !sheet.classList.contains('open')) $('.tab[data-t=orders]').classList.add('dot'); });

// ---- news ticker: newest headlines, refreshed between scroll passes so text never jumps ----
const tk = $('#tick'), heads = [];
let dirty = false;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
function roll() {
  dirty = false; tk.textContent = '';
  heads.forEach((h, i) => { if (i) tk.append('\u00a0\u00a0\u00a0///\u00a0\u00a0\u00a0'); if (h.b) { const em = document.createElement('em'); em.textContent = 'BREAKING: '; tk.append(em); } tk.append(h.m); });
  tk.style.animationDuration = Math.max(10, tk.offsetWidth / 70) + 's';
}
function push(m, h) { heads.unshift({ m, b: h }); if (heads.length > 4) heads.length = 4; dirty = true; if (!tk.textContent || still) roll(); }
tk.addEventListener('animationiteration', () => { if (dirty) roll(); });
for (const l of G.S.log.slice(0, 4).reverse()) push(l.m, l.h);
on('log', ({ m, h }) => push(m, h));

// ---- sound toggle ----
const snd = $('#snd');
const showSnd = () => { snd.classList.toggle('off', isMuted()); snd.setAttribute('aria-pressed', !isMuted()); snd.setAttribute('aria-label', isMuted() ? 'Sound off' : 'Sound on'); };
snd.onclick = () => { setMuted(!isMuted()); showSnd(); };
showSnd();

// ---- title screen: the world waits until you press Start ----
const title = $('#title'), saved = G.S.t > 1;
G.paused = true;
if (saved) { $('#tgo').textContent = 'Continue'; $('#tnew').hidden = false; }
const go = () => { title.hidden = true; G.paused = false; };
$('#tgo').onclick = go;
$('#tnew').onclick = () => { reset(); go(); };
