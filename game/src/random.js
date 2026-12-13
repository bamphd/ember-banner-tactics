// random.js — seeded RNG (mulberry32) so every battle, screenshot and replay is deterministic.
// Gameplay never calls Math.random() or Date.now(); all chance flows through one stream.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
export function rngPick(rng, list) { return list[Math.floor(rng() * list.length)]; }
export function chance(rng, percent) { return rng() * 100 < percent; }
