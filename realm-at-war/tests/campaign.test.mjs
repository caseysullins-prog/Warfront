// Headless campaign: AI plays every faction (the player's pending battles are auto-resolved).
import { loadWorld } from '../src/campaign/world.js';
import { newCampaign, Campaign } from '../src/campaign/campaign.js';
import { aiTurn } from '../src/campaign/ai.js';
import { FACTIONS } from '../src/campaign/data.js';

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const w = await loadWorld();
const t0 = performance.now();
const c = newCampaign(w, 'england', 12345);
ok(c.s.settlements.length === 131, 'settlements');
const turns = +(process.argv[2] || 60);
for (let k = 0; k < turns; k++) {
  aiTurn(c, 'england'); // the player is played by the AI here
  while (c.s.pending.length) c.autoResolve(c.s.pending[0]);
  c.endTurn((cc, id) => { aiTurn(cc, id); while (cc.s.pending.length) cc.autoResolve(cc.s.pending[0]); });
  c.s.pendingCapture = null;
  if (k % 10 === 9) {
    const counts = Object.keys(FACTIONS).map((id) => [id, c.settlementsOf(id).length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
    console.log(`turn ${c.s.turn} (${c.year} ${c.season}):`, counts.map(([id, n]) => `${id} ${n}`).join(', '), '| armies', c.s.armies.length);
  }
}
const ms = (performance.now() - t0) / turns;
console.log(`${ms.toFixed(0)} ms per turn`);
const json = c.save();
ok(!json.includes('null,null') && !/NaN|Infinity/.test(json), 'bad numbers in save');
const c2 = Campaign.load(w, json);
ok(c2.save() === json, 'save/load roundtrip');
for (const a of c.s.armies) ok(Number.isFinite(a.x) && a.units.length > 0, 'army ok ' + a.id);
console.log('save size', (json.length / 1024).toFixed(0), 'KB');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
