// Tiny event bus so modules (ui, map fx, audio) react to the simulation without coupling.
// Events: 'log' {m,h}, 'toast' m, 'change', 'battle:start' b, 'battle:end' {b,won},
// 'capture' k, 'fall' k, 'promote' rank, 'end' won, 'buy' {k,n}, 'build' k, 'select' k
const L = {};
export const on = (e, f) => { (L[e] = L[e] || []).push(f); };
export const emit = (e, d) => { for (const f of L[e] || []) { try { f(d); } catch (err) { console.error(err); } } };
