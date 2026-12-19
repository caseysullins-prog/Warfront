// Save slots. A save is the campaign state as JSON.
// Kept in memory, in the browser's storage when it works, and in the artifact's
// per-player cloud store when the page is opened on claude.ai, so saves survive a
// cleared browser and follow the player to other devices.
const P = 'realm-at-war.save.', IDX = 'realm-at-war.saves';
export const SLOT_NAMES = { auto: 'Autosave (turn)', pre: 'Quicksave: before battle', post: 'Quicksave: after battle', m1: 'Save 1', m2: 'Save 2', m3: 'Save 3', m4: 'Save 4', m5: 'Save 5' };

const mem = new Map(); // slot -> json
let idx = {};
try { idx = JSON.parse(localStorage.getItem(IDX) || '{}'); } catch { idx = {}; }

function local(slot, json) {
  try { localStorage.setItem(P + slot, json); localStorage.setItem(IDX, JSON.stringify(idx)); } catch { /* storage full or blocked */ }
}

export function listSaves() {
  return Object.keys(SLOT_NAMES).map((slot) => ({ slot, label: SLOT_NAMES[slot], ...(idx[slot] || {}) }));
}
export function writeSave(slot, c, meta) {
  const json = c.save();
  idx[slot] = { ...meta, time: Date.now() };
  mem.set(slot, json);
  local(slot, json);
  cloudPut(slot, json, idx[slot]);
  return true;
}
export function readSave(slot) {
  if (mem.has(slot)) return mem.get(slot);
  try { return localStorage.getItem(P + slot); } catch { return null; }
}
export function latestSave() {
  let best = null;
  for (const [slot, m] of Object.entries(idx)) if (SLOT_NAMES[slot] && m.time && (!best || m.time > best.time)) best = { slot, ...m };
  return best;
}

// ---- cloud copy (claude.ai artifact db, private to each player) ----
let cloud = null; // Promise<{ db, uid } | null>
function connect() {
  if (cloud) return cloud;
  const use = globalThis.claude?.use;
  if (!use) return (cloud = Promise.resolve(null));
  cloud = (async () => {
    try {
      const [db, user] = await Promise.all([use('db'), use('user')]);
      if (!db || !user) return null;
      const uid = await user.id();
      return uid ? { db, uid } : null;
    } catch { return null; }
  })();
  return cloud;
}
async function gz(text) {
  if (typeof CompressionStream === 'undefined') return { enc: 'json', data: text };
  const buf = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return { enc: 'gz64', data: btoa(s) };
}
async function ungz(doc) {
  if (doc.enc !== 'gz64') return doc.data;
  const bin = atob(doc.data), b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
const writing = new Map(); // slot -> latest pending write, one write at a time per slot
async function cloudPut(slot, json, meta) {
  const pending = writing.get(slot);
  writing.set(slot, { json, meta });
  if (pending) return;
  try {
    const cx = await connect();
    while (cx && writing.has(slot)) {
      const w = writing.get(slot);
      const packed = await gz(w.json);
      await cx.db.doc(`data/users/${cx.uid}/saves/${slot}`).set({ ...packed, meta: w.meta });
      if (writing.get(slot) === w) writing.delete(slot);
    }
  } catch { /* offline or refused: the local copy still stands */ }
  writing.delete(slot);
}

// Pull cloud saves that are newer than what this browser has. Resolves true if anything changed.
export async function syncSaves(timeoutMs = 8000) {
  const run = (async () => {
    const cx = await connect();
    if (!cx) return false;
    const snap = await cx.db.collection(`data/users/${cx.uid}/saves`).get();
    let changed = false;
    for (const d of snap.docs) {
      const slot = d.id ?? d.ref?.id, v = d.data();
      if (!SLOT_NAMES[slot] || !v?.meta?.time) continue;
      if (idx[slot]?.time >= v.meta.time) continue;
      const json = await ungz(v);
      idx[slot] = v.meta; mem.set(slot, json); local(slot, json);
      changed = true;
    }
    return changed;
  })().catch(() => false);
  return Promise.race([run, new Promise((r) => setTimeout(() => r(false), timeoutMs))]);
}
