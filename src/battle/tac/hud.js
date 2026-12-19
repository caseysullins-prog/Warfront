// Command battle HUD: overlay markup + CSS, top bar, objectives, force bars, squad cards, callout feed,
// support cooldowns, minimap and the after-action report. DOM writes only when a value changes.
import { KIND, SUPPORT, alive } from './model.js';
import { MODE } from '../../core/state.js';
import { bust } from './busts.js';
import { armyOf } from './render.js';
const BUST = {}, bustOf = (k, side, a = armyOf(side)) => BUST[k + side + a] ||= bust(k, side, MODE.kit, a).replace('<svg', '<svg class="bu" preserveAspectRatio="xMidYMid slice"');

const sv = (b, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true">${b}</svg>`;
const FR = '<rect x="2" y="6" width="20" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/>';
const TX = t => `<text x="12" y="16.2" text-anchor="middle" font-size="8" font-weight="700" font-family="Oswald,sans-serif" fill="currentColor">${t}</text>`;
const XX = '<path d="M2.8 6.8L21.2 18.2M21.2 6.8L2.8 18.2" stroke="currentColor" stroke-width="1.5"/>';
const OV = '<rect x="6" y="9.5" width="12" height="6" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/>';
// NATO-style unit frames: readable at 20px
export const KICON = {
  rifle: sv(FR + XX), mg: sv(FR + TX('MG')), at: sv(FR + TX('AT')), mortar: sv(FR + '<circle cx="12" cy="15" r="2" fill="currentColor"/><path d="M12 13V8.5M9.5 10.5L12 8l2.5 2.5" stroke="currentColor" stroke-width="1.5" fill="none"/>'),
  sniper: sv(FR + '<circle cx="12" cy="12.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M12 7.5v10M7 12.5h10" stroke="currentColor" stroke-width="1.2"/>'),
  tank: sv(FR + OV), ifv: sv(FR + XX + OV),
  heli: sv(FR + '<path d="M5 10.5h14M12 10.5v6M8.5 16.5h7" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="12" cy="10.5" r="1.4" fill="currentColor"/>'),
  drone: sv(FR + '<path d="M4 12.5l8-2.5 8 2.5M12 10v6M10 16h4" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
};
const OI = {
  move: sv('<path d="M4 12h12M12 6l6 6-6 6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
  fast: sv('<path d="M3 6l6 6-6 6M11 6l6 6-6 6M19 6v12" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
  sneak: sv('<ellipse cx="8" cy="15" rx="2.6" ry="3.6" fill="currentColor"/><ellipse cx="16" cy="9" rx="2.6" ry="3.6" fill="currentColor" opacity=".6"/><circle cx="8" cy="9.6" r="1.1" fill="currentColor"/><circle cx="16" cy="3.8" r="1.1" fill="currentColor" opacity=".6"/>'),
  attack: sv('<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>'),
  hold: sv('<path d="M12 2l8 3v6c0 5-3.4 8.6-8 11-4.6-2.4-8-6-8-11V5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 12h8" stroke="currentColor" stroke-width="2.4"/>'),
  retreat: sv('<path d="M20 12H8M12 6l-6 6 6 6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 4v16" stroke="currentColor" stroke-width="2"/>'),
  arty: sv('<path d="M3 18l10-8 2 2-10 8zM12 9.5l5-4 2.5 2.5-4 5" fill="currentColor"/><circle cx="19.5" cy="4.5" r="2" fill="currentColor"/><path d="M3 21h18" stroke="currentColor" stroke-width="2"/>'),
  smoke: sv('<circle cx="8" cy="15" r="4.5" fill="currentColor" opacity=".9"/><circle cx="15" cy="12" r="5.5" fill="currentColor" opacity=".7"/><circle cx="11" cy="7" r="3.6" fill="currentColor" opacity=".5"/>'),
  rkt: sv('<path d="M6 20l3-9 3 1.2-3 9zM11 18l3-9 3 1.2-3 9z" fill="currentColor"/><path d="M9 11l2.5-7 1.2 7.6M14 9l2.5-7 1.2 7.6" fill="currentColor" opacity=".8"/>'),
  air: sv('<path d="M12 2l1.6 6.5L22 13v2l-8.3-2.4-.5 5.2 2.8 2.2v1.5L12 20.3 8 21.5V20l2.8-2.2-.5-5.2L2 15v-2l8.4-4.5z" fill="currentColor"/>'),
};
const ON = { move: 'Move', fast: 'Fast', sneak: 'Sneak', attack: 'Attack', hold: 'Hold', retreat: 'Retreat' };
const SN = { arty: 'Artillery', rkt: 'Rockets', smoke: 'Smoke', air: 'Air strike' };
const OL = { idle: 'Ready', move: 'Moving', fast: 'Rushing', sneak: 'Sneaking', attack: 'Engaging', hold: 'Holding', retreat: 'Falling back' };
export const ICO = { pause: sv('<path d="M7 4h3.6v16H7zM13.4 4H17v16h-3.6z" fill="currentColor"/>'), play: sv('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'), map: sv('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="2"/>'), all: sv('<rect x="2" y="4" width="8" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="4" width="8" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="8" y="14" width="8" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>') };

export const HTML = `<canvas id="tcv"></canvas><div id="tdz"></div><div id="tmk"></div><div id="tret"><i></i></div>
<header id="ttop"><button class="tb" id="tpause" aria-label="Pause">${ICO.pause}</button><div class="tti"><b id="ttitle"></b><span><i id="ttime">0:00</i><em id="tpz">PAUSED</em></span></div><button class="tb" id="tspd" aria-label="Speed">1x</button><button class="tb" id="tmmb" aria-label="Minimap">${ICO.map}</button></header>
<div id="tobj"><div id="tchips"></div><div class="tfor"><span class="A"><b id="tfa">100</b><i><u id="tfab"></u></i></span><span class="E"><i><u id="tfeb"></u></i><b id="tfe">100</b></span></div></div>
<div id="tfeed"></div><canvas id="tmm"></canvas>
<div id="tsup">${['arty', 'rkt', 'smoke', 'air'].map(k => `<button class="ts" data-s="${k}" aria-label="${SN[k]}">${OI[k]}<small>${SN[k]}</small><u></u></button>`).join('')}</div>
<div id="thint"><span id="thtx"></span><button id="tfire">Fire</button><button id="tcan">Cancel</button></div>
<div id="tact">${Object.keys(ON).map(k => `<button class="to" data-o="${k}">${OI[k]}<small>${ON[k]}</small></button>`).join('')}</div>
<div id="tbot"><button class="tb" id="tall" aria-label="Select all">${ICO.all}<small>All</small></button><div id="tsq"></div></div>
<div id="tdep"><p id="tdtx"></p><div id="tdrow" hidden><button id="tauto">Auto-place</button><button id="tdig">Dig trench</button></div><button id="tstart">Start battle</button></div>
<div id="tban"></div>
<div id="tres" hidden><div class="dlg"><span class="rk">After-action report</span><h2 id="trh"></h2><div id="tstars"><i></i><i></i><i></i></div><div id="tstat"></div><p id="trp"></p><button id="tback">Back to the map</button></div></div>`;

export const CSS = `
#tac{position:fixed;inset:0;z-index:60;background:#0a0d08;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;font:14px/1.3 Inter,system-ui,sans-serif;color:var(--ink,#eef0e6);--g1:rgba(22,28,19,.94);--g2:rgba(12,16,10,.9);--bd:1px solid rgba(98,116,84,.55);--hd2:600 13px Oswald,Impact,sans-serif}
#tac[hidden]{display:none}
:where(#tac button){font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
:where(#tac svg){width:22px;height:22px;display:block}
#tcv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#ttop{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:6px;padding:6px 8px;padding-top:max(6px,env(safe-area-inset-top));background:linear-gradient(var(--g1),var(--g2));border-bottom:var(--bd);box-shadow:0 4px 14px rgba(0,0,0,.45)}
#tac .tb{flex:none;display:grid;place-items:center;min-width:46px;height:46px;border-radius:10px;background:linear-gradient(#2c3626,#1a2116);border:var(--bd);box-shadow:inset 0 1px 0 rgba(255,255,255,.08);font:var(--hd2);font-size:16px;letter-spacing:.06em}
#tac .tb:active{transform:translateY(1px);filter:brightness(1.2)}
#tpause{min-width:56px!important;background:linear-gradient(#f7d443,#d9a90c)!important;color:#1a1403;border-color:#fbe27a!important}
#tpause.on{animation:tpl 1.2s infinite}
#tmmb.on{color:var(--y,#f0c419)}
.tti{flex:1;display:flex;flex-direction:column;align-items:center;line-height:1.1;text-align:center}
.tti b{font:600 15px Oswald,Impact,sans-serif;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.tti span{display:flex;gap:8px;align-items:center;font:500 18px Oswald,sans-serif;letter-spacing:.06em;font-variant-numeric:tabular-nums}
.tti i{font-style:normal}.tti i.low{color:#ff8a6e}
#tpz{display:none;font:600 11px Oswald,sans-serif;letter-spacing:.16em;color:#1a1403;background:var(--y,#f0c419);padding:1px 6px;border-radius:4px}
#tac.paused #tpz{display:inline}
#tobj{position:absolute;left:0;right:0;top:calc(59px + env(safe-area-inset-top));display:flex;align-items:center;gap:8px;padding:5px 8px;background:rgba(8,11,7,.72);border-bottom:1px solid rgba(64,77,56,.5);pointer-events:none}
#tchips{display:flex;gap:6px}
.tch{position:relative;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:700 14px Oswald,sans-serif;background:conic-gradient(var(--cc) calc(var(--p)*1turn),rgba(255,255,255,.1) 0);box-shadow:0 1px 3px rgba(0,0,0,.6)}
.tch b{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#1b2217;color:#d7dccd;border:1px solid rgba(255,255,255,.12)}
.tch.A b{background:var(--a);color:#fff}.tch.E b{background:var(--e);color:#fff}
.tch.hot b{animation:tpl .8s infinite}
.tfor{flex:1;display:flex;gap:6px;align-items:center;font:600 13px Oswald,sans-serif;font-variant-numeric:tabular-nums}
.tfor span{flex:1;display:flex;align-items:center;gap:5px}
.tfor i{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden;display:flex}
.tfor .E i{justify-content:flex-end}
.tfor u{display:block;height:100%;transition:width .4s}
.tfor .A u{background:linear-gradient(90deg,color-mix(in srgb,var(--a) 60%,#000),var(--a))}.tfor .A b{color:var(--al,#a5c8f0)}
.tfor .E u{background:linear-gradient(270deg,color-mix(in srgb,var(--e) 60%,#000),var(--e))}.tfor .E b{color:var(--el,#f0a89d)}
#tfeed{position:absolute;left:8px;top:calc(102px + env(safe-area-inset-top));width:min(58vw,240px);display:flex;flex-direction:column;gap:4px;pointer-events:none}
#tfeed div{pointer-events:auto;font:500 12.5px/1.25 Inter,sans-serif;padding:5px 8px 5px 10px;border-radius:6px;background:rgba(8,11,7,.8);border-left:3px solid var(--a);box-shadow:0 2px 6px rgba(0,0,0,.4);animation:tfd 5s forwards}
#tfeed div.E{border-left-color:var(--e)}#tfeed div.N{border-left-color:var(--y,#f0c419)}
#tmm{position:absolute;right:8px;top:calc(102px + env(safe-area-inset-top));width:84px;height:140px;border-radius:8px;border:var(--bd);box-shadow:0 4px 12px rgba(0,0,0,.55);background:#1a2116}
#tmm.off{display:none}
#tsup{position:absolute;right:8px;bottom:calc(98px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px;transition:bottom .2s}
#tac.has #tsup{bottom:calc(164px + env(safe-area-inset-bottom))}
.ts{position:relative;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;align-content:center;gap:1px;background:radial-gradient(circle at 50% 30%,#3a4632,#192015);border:2px solid rgba(240,196,25,.55);box-shadow:0 4px 10px rgba(0,0,0,.55);overflow:hidden}
.ts svg{width:24px;height:24px}
.ts small{font:600 8.5px Oswald,sans-serif;letter-spacing:.06em;text-transform:uppercase;line-height:1}
.ts::after{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(0,0,0,.72) calc(var(--p,0)*1turn),transparent 0);pointer-events:none}
.ts u{position:absolute;top:3px;right:9px;min-width:15px;height:15px;border-radius:8px;background:var(--y,#f0c419);color:#1a1403;font:700 10px/15px Oswald,sans-serif;text-decoration:none;text-align:center;z-index:1}
.ts.cd{border-color:rgba(255,255,255,.18);color:#9aa38e}
.ts.no{opacity:.4}.ts[hidden]{display:none}
.ts.on{border-color:#fff;box-shadow:0 0 0 3px var(--y,#f0c419),0 4px 10px rgba(0,0,0,.55)}
#thint{position:absolute;left:8px;right:72px;bottom:calc(98px + env(safe-area-inset-bottom));display:none;align-items:center;gap:6px;padding:6px;border-radius:12px;background:rgba(8,11,7,.9);border:1px solid rgba(240,196,25,.5)}
#tac.tgt #thint{display:flex}
#thtx{flex:1;font:600 13px Oswald,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:var(--y,#f0c419);padding-left:4px}
#thint button{height:44px;padding:0 14px;border-radius:9px;font:600 15px Oswald,sans-serif;letter-spacing:.08em;text-transform:uppercase;background:#2c3626;border:var(--bd)}
#tfire{background:linear-gradient(#ff8a5e,#d8431f)!important;border-color:#ffb08f!important;color:#fff}
#tfire:disabled{opacity:.35}
#tact{position:absolute;left:6px;right:6px;bottom:calc(94px + env(safe-area-inset-bottom));display:none;gap:4px;padding:5px;border-radius:14px;background:linear-gradient(var(--g1),var(--g2));border:var(--bd);box-shadow:0 6px 16px rgba(0,0,0,.5)}
#tac.has #tact{display:flex}#tac.tgt #tact,#tac.dep #tact{display:none}
.to{flex:1;height:50px;border-radius:9px;display:grid;place-items:center;align-content:center;gap:2px;background:linear-gradient(#2a3424,#1a2116);border:1px solid rgba(255,255,255,.06)}
.to small,#tall small{font:600 10px Oswald,sans-serif;letter-spacing:.08em;text-transform:uppercase;line-height:1}
.to.on{background:linear-gradient(#f7d443,#d9a90c);color:#1a1403}
.to:active,.ts:active,.sc:active{filter:brightness(1.25)}
#tbot{position:absolute;left:0;right:0;bottom:0;display:flex;gap:6px;align-items:stretch;padding:6px 8px;padding-bottom:max(6px,env(safe-area-inset-bottom));background:linear-gradient(var(--g2),rgba(8,11,7,.97));border-top:var(--bd)}
#tall{height:auto!important;flex-direction:column;align-content:center;gap:3px;min-width:50px!important}
#tall.on{color:var(--y,#f0c419);border-color:var(--y,#f0c419)}
#tsq{flex:1;display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;touch-action:pan-x}
#tsq::-webkit-scrollbar{display:none}
.sc{flex:none;width:112px;height:74px;scroll-snap-align:start;position:relative;display:grid;grid-template-columns:22px 1fr;grid-template-rows:20px 12px 6px 16px;column-gap:5px;row-gap:3px;padding:6px 7px;border-radius:10px;text-align:left;background:linear-gradient(#262f21,#161c13);border:1px solid rgba(98,116,84,.5);color:#dfe4d4}
.sc::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:0 3px 3px 0;background:var(--a)}
.sc svg{width:22px;height:20px;color:var(--al,#a5c8f0)}.sc svg.bu{grid-row:1/-1;width:40px;height:60px;align-self:center;border-radius:6px;margin-left:-2px}.sc:has(svg.bu){width:136px;grid-template-columns:40px 1fr}.sc:has(svg.bu)>*:not(svg){grid-column:2}
.sc b{align-self:center;font:600 12.5px Oswald,sans-serif;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc .pp{grid-column:1/3;display:flex;gap:2px;align-items:center}
.sc .pp i{width:9px;height:9px;border-radius:2px;background:var(--a)}.sc .pp i.d{background:#d9a90c}.sc .pp i.x{background:rgba(255,255,255,.13)}.sc .pp i.m{width:4px;height:9px;margin-left:1px;border-radius:1px;background:#f0c419}.sc .pp i.m.x{background:rgba(255,255,255,.13)}
.sc .sb{grid-column:1/3;height:5px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}
.sc .sb i{display:block;height:100%;background:linear-gradient(90deg,#d9a90c,#ff5a3a)}
.sc em{grid-column:1/3;font:600 11px/16px Oswald,sans-serif;font-style:normal;letter-spacing:.08em;text-transform:uppercase;color:#a2ab96;white-space:nowrap;overflow:hidden}
.sc em.pin{color:#ffd23f}.sc em.brk{color:#ff6a4d}.sc em.dug{color:#c9b27a}
.sc.crit{border-color:#ff5a3a;animation:tcrit 1s infinite}
.sc.sel{border-color:var(--y,#f0c419);box-shadow:0 0 0 2px var(--y,#f0c419),0 0 14px rgba(240,196,25,.35);background:linear-gradient(#3a4530,#1d2519)}
.sc.dead{opacity:.38;filter:grayscale(1)}
.sc.hit{animation:thit .5s}
#tdz{position:absolute;display:none;border:2px dashed color-mix(in srgb,var(--a) 80%,#fff);background:color-mix(in srgb,var(--a) 13%,transparent);border-radius:6px;pointer-events:none}
#tac.dep #tdz{display:block}
#tmk{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid var(--y,#f0c419);pointer-events:none;opacity:0}
#tmk.go{animation:tmk .9s ease-out}
#tmk.attack{border-color:#ff5a3a}#tmk.sneak{border-color:#8fd9a0}#tmk.fast{border-color:#fff}
#tret{position:absolute;display:none;border-radius:50%;border:2px solid #ff5a3a;background:radial-gradient(rgba(255,90,58,.08),rgba(255,90,58,.22));pointer-events:none;box-shadow:0 0 0 1px rgba(0,0,0,.5)}
#tret i{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px;background:linear-gradient(#ff5a3a,#ff5a3a) center/2px 100% no-repeat,linear-gradient(#ff5a3a,#ff5a3a) center/100% 2px no-repeat}
#tret.smoke{border-color:#e8ecef;background:radial-gradient(rgba(230,235,240,.1),rgba(230,235,240,.25))}
#tret.on{display:block}
#tdep{position:absolute;left:12px;right:12px;bottom:calc(96px + env(safe-area-inset-bottom));display:none;flex-direction:column;gap:8px;padding:10px;border-radius:14px;background:linear-gradient(var(--g1),var(--g2));border:var(--bd);box-shadow:0 8px 24px rgba(0,0,0,.6)}
#tac.dep #tdep{display:flex}#tac.dep #tsup,#tac.dep #tpause,#tac.dep #tspd{visibility:hidden}
#tdep p{margin:0;font-size:12.5px;color:#c4cab8;line-height:1.35}
#tdep p b{display:block;font:600 17px Oswald,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--y,#f0c419)}
#tdrow{display:flex;gap:8px}#tdrow[hidden]{display:none}#tdrow button{flex:1;height:46px;border-radius:10px;background:linear-gradient(#2c3626,#1a2116);border:var(--bd);font:600 14px Oswald,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#e6e9dc}#tdrow #tdig{color:#f0d68a}#tdrow button.off{opacity:.5}#tdrow button:active{transform:translateY(2px)}
#tstart{height:56px;border-radius:12px!important;font:700 22px Oswald,sans-serif!important;letter-spacing:.16em;text-transform:uppercase;color:#1a1403!important;background:linear-gradient(#f7d443,#d9a90c)!important;border:1px solid #fbe27a!important;box-shadow:0 4px 0 #8a6b05,0 8px 20px rgba(0,0,0,.5)}
#tstart:active{transform:translateY(3px);box-shadow:0 1px 0 #8a6b05}
#tban{position:absolute;left:0;right:0;top:38%;text-align:center;font:700 54px/1 Oswald,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.6),0 0 30px rgba(0,0,0,.6);pointer-events:none;opacity:0}
#tban.go{animation:tbn 2.2s forwards}#tban.win{color:var(--y,#f0c419)}#tban.lose{color:#ff6a4d}
#tres{position:absolute;inset:0;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at 50% 42%,rgba(14,18,10,.55),rgba(0,0,0,.92));backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
#tres[hidden]{display:none}
#tres .dlg{--rc:var(--y,#f0c419);width:min(100%,360px);text-align:center;padding:18px 16px 16px;border-radius:12px;border:1px solid rgba(98,116,84,.7);border-top:4px solid var(--rc);background:linear-gradient(#222a1c,#11150d);box-shadow:0 24px 60px rgba(0,0,0,.75);animation:trin .45s cubic-bezier(.2,1.25,.4,1) backwards}
#tres.lose .dlg{--rc:#e0513b}
#tres .rk{font:600 12px Oswald,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#a2ab96}
#tres h2{font:700 54px/1 Oswald,sans-serif;letter-spacing:.07em;text-transform:uppercase;margin:6px 0 0;color:var(--rc);text-shadow:0 3px 0 rgba(0,0,0,.55)}
#tstars{display:flex;justify-content:center;gap:12px;margin:14px 0 10px}
#tstars i{width:42px;height:42px;background:#3a4232;clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)}
#tstars i.on{background:linear-gradient(#ffe57a,#f0c419 55%,#b98a00);animation:tst .5s cubic-bezier(.2,1.6,.4,1) backwards}
#tstat{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:6px;margin:6px 0 10px}
#tstat div{padding:7px 4px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07)}
#tstat b{display:block;font:600 22px/1.1 Oswald,sans-serif;font-variant-numeric:tabular-nums}#tstat b.t{font-size:15px;text-transform:uppercase;letter-spacing:.05em}
#tstat span{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#a2ab96}
#trp{margin:0 0 14px;color:#c4cab8;font-size:14px;line-height:1.4}
#tback{width:100%;height:52px;border-radius:10px!important;font:600 18px Oswald,sans-serif!important;letter-spacing:.12em;text-transform:uppercase;color:#1a1403!important;background:linear-gradient(#f7d443,#d9a90c)!important;border:1px solid #fbe27a!important}
@keyframes tpl{50%{filter:brightness(1.3)}}
@keyframes tfd{0%{opacity:0;transform:translateX(-12px)}8%,75%{opacity:1;transform:none}100%{opacity:0}}
@keyframes tmk{0%{opacity:1;transform:scale(1.8)}60%{opacity:1;transform:scale(.8)}100%{opacity:0;transform:scale(.8)}}
@keyframes thit{30%{background:#5a2a1c}}
@keyframes tcrit{50%{background:#4a1d14;box-shadow:0 0 0 2px #ff5a3a}}
@keyframes tbn{0%{opacity:0;transform:scale(1.6)}15%,80%{opacity:1;transform:none}100%{opacity:0}}
@keyframes trin{0%{opacity:0;transform:scale(.85)}}
@keyframes tst{0%{opacity:0;transform:scale(2.2) rotate(-30deg)}}
@media (prefers-reduced-motion:reduce){#tac *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition:none!important}#tfeed div{animation:none}}
`;

// ---------- per-battle cache ----------
let H = null; // { el refs, last values }
const $ = s => document.querySelector(s);
const set = (k, v, f) => { if (H.v[k] !== v) { H.v[k] = v; f(v); } };
const txt = (el, v) => { if (el.textContent !== v) el.textContent = v; };
export const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
// strength of a side: sum of kind cost x strength left
export const force = (T, side) => T.sq.reduce((a, s) => a + (s.side === side && alive(s) ? KIND[s.kind].cost * (s.str ?? 1) : 0), 0);

export function resetHud(T, title) {
  H = { v: {}, cards: new Map(), seen: new WeakSet(), f0: { A: force(T, 'A') || 1, E: force(T, 'E') || 1 }, mmFrame: 0, bg: null };
  txt($('#ttitle'), title);
  const rb = document.querySelector('#tsup [data-s="rkt"]'); if (rb) { rb.querySelector('small').textContent = MODE.short.arty; rb.setAttribute('aria-label', MODE.short.arty + ' rocket strike'); }
  $('#tchips').innerHTML = T.obj.map(o => `<span class="tch"><b>${o.id}</b></span>`).join('');
  $('#tfeed').innerHTML = '';
  const own = T.sq.filter(s => s.side === 'A');
  $('#tsq').innerHTML = own.map(s => `<button class="sc" data-id="${s.id}"></button>`).join('');
  for (const el of $('#tsq').children) H.cards.set(el.dataset.id, { el, k: '' });
  H.bg = mmBackground(T);
}

const pips = s => {
  if (s.veh) { const k = KIND[s.kind], n = k.hp || 1, l = Math.max(0, Math.ceil(s.veh.hp)); return Array.from({ length: n }, (_, i) => `<i class="${i < l ? '' : 'x'}"></i>`).join('') + (k.msl ? Array.from({ length: k.msl }, (_, i) => `<i class="m${i < (s.msl ?? 0) ? '' : ' x'}"></i>`).join('') : ''); }
  return s.men.map(m => `<i class="${m.st === 'dead' ? 'x' : m.st === 'down' ? 'd' : ''}"></i>`).join('');
};
function card(T, s, c, sel) {
  const live = s.veh ? Math.ceil(s.veh.hp) : s.men.reduce((a, m) => a + (m.st === 'dead' ? 0 : m.st === 'down' ? 1 : 2), 0);
  const st = s.state, sup = Math.round((s.sup || 0) / 5);
  const rr = s.rr ? s.rr + Math.ceil(s.rt || 0) : '';
  const crit = s.veh && st !== 'dead' && s.veh.ct != null, dug = s.dug && st === 'ok' && !s._mv;
  const k = `${live}|${sup}|${st}|${s.ord && s.ord.t}|${sel}|${s.msl}|${rr}|${crit}|${dug}`; if (k === c.k) return;
  if (c.live !== undefined && live < c.live) { c.el.classList.remove('hit'); void c.el.offsetWidth; c.el.classList.add('hit'); }
  c.live = live; c.k = k;
  const lab = st === 'dead' ? ['Lost', 'brk'] : s.rr === 'arm' ? [`Rearming ${Math.ceil(s.rt || 0)}s`, 'pin'] : s.rr ? ['To rearm', 'pin'] : s.kind === 'drone' ? ['Orbiting', ''] : crit ? ['Critical: pull back', 'brk'] : st === 'pinned' ? ['Pinned', 'pin'] : st === 'broken' || st === 'routed' ? [st === 'routed' ? 'Routed' : 'Broken', 'brk'] : dug && (s.ord.t === 'idle' || s.ord.t === 'hold' || s.ord.t === 'attack') ? ['Dug in', 'dug'] : [OL[s.ord && s.ord.t] || 'Ready', ''];
  c.el.className = 'sc' + (sel ? ' sel' : '') + (st === 'dead' ? ' dead' : '') + (crit ? ' crit' : '');
  c.el.innerHTML = `${KIND[s.kind].veh ? KICON[s.kind] || KICON.rifle : bustOf(s.kind, s.side)}<b>${s.name || KIND[s.kind].n}</b><span class="pp">${pips(s)}</span><span class="sb"><i style="width:${Math.min(100, s.sup || 0)}%"></i></span><em class="${lab[1]}">${lab[0]}</em>`;
}

export function updateHud(T, ui) {
  const tl = (T.limit || 480) - T.time;
  set('time', mmss(tl), v => { txt($('#ttime'), v); $('#ttime').classList.toggle('low', tl < 60); });
  set('pz', !!(T.paused && !ui.deploy), v => { $('#tac').classList.toggle('paused', v); $('#tpause').classList.toggle('on', v); $('#tpause').innerHTML = v ? ICO.play : ICO.pause; });
  set('spd', T.speed > 1 ? T.speed + 'x' : '1x', v => txt($('#tspd'), v));
  // objectives
  T.obj.forEach((o, i) => set('o' + i, `${o.own}|${Math.round(o.cap * 20)}`, () => {
    const el = $('#tchips').children[i]; if (!el) return;
    el.className = 'tch' + (o.own ? ' ' + o.own : '') + (Math.abs(o.cap) > 0.02 && Math.abs(o.cap) < 0.98 ? ' hot' : '');
    el.style.setProperty('--p', Math.abs(o.cap).toFixed(2)); el.style.setProperty('--cc', o.cap >= 0 ? 'var(--a)' : 'var(--e)');
  }));
  for (const sd of ['A', 'E']) set('f' + sd, Math.round(force(T, sd) / (H.f0[sd] = Math.max(H.f0[sd], force(T, sd))) * 100), v => { txt($('#tf' + sd.toLowerCase()), v + '%'); $('#tf' + sd.toLowerCase() + 'b').style.width = v + '%'; });
  // squad cards
  const sel = new Set(T.sel);
  for (const s of T.sq) { const c = s.side === 'A' && H.cards.get(String(s.id)); if (c) card(T, s, c, sel.has(s.id)); }
  set('sel', T.sel.length, v => $('#tac').classList.toggle('has', v > 0 && !T.end));
  set('all', T.sel.length > 1 && T.sel.length >= T.sq.filter(s => s.side === 'A' && alive(s)).length, v => $('#tall').classList.toggle('on', v));
  set('om', ui.om || 'move', v => { for (const b of document.querySelectorAll('#tact .to')) b.classList.toggle('on', b.dataset.o === v); });
  // support
  const sp = T.sup && T.sup.A;
  if (sp) for (const b of document.querySelectorAll('#tsup .ts')) {
    const k = b.dataset.s, cd = sp[k] || 0, n = sp.n ? sp.n[k] : 1, p = cd > 0 ? Math.min(1, cd / SUPPORT[k].cd) : 0;
    const sec = cd > 0 ? Math.ceil(cd) : 0;
    set('s' + k, `${Math.round(p * 60)}|${n}|${ui.sup === k}|${sec}`, () => {
      txt(b.querySelector('small'), sec ? sec + 's' : k === 'rkt' ? MODE.short.arty : SN[k]);
      b.hidden = n !== undefined && n <= 0 && cd <= 0;
      b.style.setProperty('--p', p.toFixed(3)); b.classList.toggle('cd', cd > 0); b.classList.toggle('no', n !== undefined && n <= 0); b.classList.toggle('on', ui.sup === k);
      b.querySelector('u').textContent = n === undefined ? '' : String(n); b.querySelector('u').hidden = n === undefined;
    });
  }
  // callout feed
  const fd = $('#tfeed');
  for (const m of T.msgs || []) {
    if (H.seen.has(m)) continue; H.seen.add(m);
    const d = document.createElement('div'); d.className = m.side === 'E' ? 'E' : m.side === 'A' ? 'A' : 'N'; d.textContent = m.t;
    if (m.x !== undefined) { d.dataset.x = m.x; d.dataset.y = m.y; }
    fd.prepend(d); setTimeout(() => d.remove(), 5000);
    while (fd.children.length > 4) fd.lastChild.remove();
  }
  if (!ui.mm || (H.mmFrame++ % 5)) return;
  drawMini(T, ui);
}

// ---------- minimap ----------
const MMC = ['#56653d', '#8d8268', '#2b3c21', '#6e655c', '#55524c', '#2c4f6a', '#4d4232', '#62594e', '#36492b', '#75713e', '#3b3124'];
function mmBackground(T) {
  const c = document.createElement('canvas'); c.width = T.gw; c.height = T.gh;
  const x = c.getContext('2d'), im = x.createImageData(T.gw, T.gh), rgb = MMC.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  for (let i = 0; i < T.gw * T.gh; i++) { const q = rgb[T.c[i]] || rgb[0], l = T.h ? 0.8 + 0.4 * T.h[i] : 1; im.data[i * 4] = q[0] * l; im.data[i * 4 + 1] = q[1] * l; im.data[i * 4 + 2] = q[2] * l; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); return c;
}
export function drawMini(T, ui) {
  const cv = $('#tmm'), w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  const d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const x = cv.getContext('2d'), k = w / T.W; x.setTransform(d, 0, 0, d, 0, 0); x.imageSmoothingEnabled = true;
  x.drawImage(H.bg, 0, 0, w, h);
  const cs = getComputedStyle(document.documentElement), ca = cs.getPropertyValue('--a').trim() || '#4a90e2', ce = cs.getPropertyValue('--e').trim() || '#e0513b';
  for (const o of T.obj) { x.beginPath(); x.arc(o.x * k, o.y * k, 5, 0, 7); x.fillStyle = o.own === 'A' ? ca : o.own === 'E' ? ce : '#ddd'; x.fill(); x.lineWidth = 1; x.strokeStyle = '#000'; x.stroke(); }
  const sel = new Set(T.sel);
  for (const s of T.sq) {
    if (!alive(s) || (s.side === 'E' && !s.seen)) continue;
    x.fillStyle = s.side === 'A' ? (sel.has(s.id) ? '#f0c419' : ca) : ce; const r = s.veh ? 2.6 : 2;
    x.fillRect(s.x * k - r, s.y * k - r, r * 2, r * 2);
  }
  const v = ui.view; if (v) { x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.2; x.strokeRect(v.x * k, v.y * k, v.w * k, v.h * k); }
}
export const mmToWorld = (T, ex, ey) => { const r = $('#tmm').getBoundingClientRect(); return { x: (ex - r.left) / r.width * T.W, y: (ey - r.top) / r.height * T.H }; };

// ---------- after-action report ----------
export function showReport(res) {
  const { won, stars, stat, msg } = res;
  $('#trh').textContent = won ? 'Victory' : 'Defeat'; $('#tres').className = won ? 'win' : 'lose';
  document.querySelectorAll('#tstars i').forEach((s, i) => { s.className = i < stars ? 'on' : ''; s.style.animationDelay = (0.3 + i * 0.25) + 's'; });
  $('#tstat').innerHTML = String(stat || '').split(' · ').filter(Boolean).map(p => {
    const m = p.match(/\d[\d/:%.]*/); return m ? `<div><b>${m[0]}</b><span>${p.replace(m[0], '').trim()}</span></div>` : `<div><b class="t">${p}</b><span>outcome</span></div>`;
  }).join('');
  $('#trp').textContent = msg || ''; $('#tres').hidden = false;
}
