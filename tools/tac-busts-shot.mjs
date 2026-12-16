// Renders every squad-card bust (kinds x armies) into one page and screenshots it; prints each SVG's size.
// usage: NODE_PATH=$(npm root -g) node tools/tac-busts-shot.mjs [out.png]
import { createRequire } from 'module';
import { tmpdir } from 'os';
import { join } from 'path';
import { bust } from '../src/battle/tac/busts.js';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const out = process.argv[2] || join(tmpdir(), 'tac-busts.png');
let html = '<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(5,120px);gap:6px;padding:6px">';
for (const [side, mode] of [['A', 'liberty'], ['E', 'liberty']]) for (const k of ['rifle', 'mg', 'at', 'sniper', 'mortar']) { const s = bust(k, side, mode); console.log(side, mode, k, s.length, 'bytes'); html += `<div style="width:120px;height:120px">${s}</div>`; }
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 650, height: 260 }, deviceScaleFactor: 2 });
await p.setContent(html + '</body>'); await p.screenshot({ path: out }); await b.close(); console.log(out);
