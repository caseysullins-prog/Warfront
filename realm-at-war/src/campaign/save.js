// Save slots in the browser's storage. A save is the campaign state as JSON.
const P = 'realm-at-war.save.', IDX = 'realm-at-war.saves';
export const SLOT_NAMES = { auto: 'Autosave (turn)', pre: 'Quicksave: before battle', post: 'Quicksave: after battle', m1: 'Save 1', m2: 'Save 2', m3: 'Save 3', m4: 'Save 4', m5: 'Save 5' };

function index() { try { return JSON.parse(localStorage.getItem(IDX) || '{}'); } catch { return {}; } }
export function listSaves() {
  const idx = index();
  return Object.keys(SLOT_NAMES).map((slot) => ({ slot, label: SLOT_NAMES[slot], ...(idx[slot] || {}) }));
}
export function writeSave(slot, c, meta) {
  try {
    localStorage.setItem(P + slot, c.save());
    const idx = index();
    idx[slot] = { ...meta, time: Date.now() };
    localStorage.setItem(IDX, JSON.stringify(idx));
    return true;
  } catch { return false; }
}
export function readSave(slot) { try { return localStorage.getItem(P + slot); } catch { return null; } }
export function latestSave() {
  const idx = index();
  let best = null;
  for (const [slot, m] of Object.entries(idx)) if (!best || m.time > best.time) best = { slot, ...m };
  return best;
}
