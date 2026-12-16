// Tiny event bus so modules (ui, map fx, audio) react to the simulation without coupling.
// Events (name: payload):
//   'log' {m,h}            war log line (h=1 headline)      'toast' m          short popup text
//   'change'               state replaced (new campaign)    'select' k         region tapped on the map
//   'battle:start' b       a battle began (b in G.B)        'battle:end' {b,won} won = attacker won
//   'capture' k            region became Allied             'fall' k           region became Iron Pact
//   'promote' rank         new rank index                   'end' won          true: Moscow taken, false: HQ lost
//   'buy' {k,n}            units recruited                  'build' k          building built/upgraded ('fort' = fortify)
//   'ability' {type,k}     airstrike/para/missile/b2 launched at region k (effect lands on arrival)
//   'raid' {k}             Iron Pact bombers hit allied region k
//   'order:done' order     an order was completed ({type,txt,$,xp,...})
//   'supply' amount        supply drop collected
//   'move:arrive' move     a G.moves entry reached its destination
//   'offline' amount       "While you were away" earnings collected
// Personal battle (src/battle) emits its own 'mini:*' events.
const L = {};
export const on = (e, f) => { (L[e] = L[e] || []).push(f); };
export const mute = { on: 0 }; // set while the world fast-forwards (World Conquest catch-up): no sounds, toasts or cards
export const emit = (e, d) => { if (mute.on) return; for (const f of L[e] || []) { try { f(d); } catch (err) { console.error(err); } } };
