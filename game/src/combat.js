// combat.js — movement ranges, attack ranges, damage forecast, resolution, counterattacks.
// One forecast function feeds both the on-screen preview and the real roll, so the numbers
// the player reads are the numbers the game uses. Misses always explain themselves.

import { COLS, ROWS, TERRAIN, inBounds, manhattan, terrainAt } from './data.js';
import { chance } from './random.js';

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain costs. Enemies block; allies can be passed but not stopped on.
export function moveRange(state, unit) {
  const dist = new Map(); const prev = new Map();
  const key = (x, y) => y * COLS + x;
  dist.set(key(unit.x, unit.y), 0);
  const open = [[0, unit.x, unit.y]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = open.shift();
    if (d > dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(state.map, nx, ny);
      if (t.wall) continue;
      const occ = unitAt(state.units, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const nd = d + t.cost;
      if (nd > unit.mov) continue;
      if (nd < (dist.get(key(nx, ny)) ?? 99)) {
        dist.set(key(nx, ny), nd); prev.set(key(nx, ny), [x, y]);
        open.push([nd, nx, ny]);
      }
    }
  }
  const tiles = [];
  for (const [k, d] of dist) {
    const x = k % COLS, y = Math.floor(k / COLS);
    if (unitAt(state.units, x, y) && !(x === unit.x && y === unit.y)) continue;
    tiles.push({ x, y, cost: d });
  }
  return { tiles, prev, dist };
}

export function pathTo(range, unit, tx, ty) {
  const key = (x, y) => y * COLS + x;
  if (!range.dist.has(key(tx, ty))) return null;
  const path = []; let cur = [tx, ty];
  while (cur) {
    path.unshift({ x: cur[0], y: cur[1] });
    if (cur[0] === unit.x && cur[1] === unit.y) break;
    cur = range.prev.get(key(cur[0], cur[1]));
  }
  return path;
}

// Attack reach from a tile: Manhattan ring, bow range grows on high ground.
export function attackTiles(state, unit, fromX = unit.x, fromY = unit.y) {
  let [lo, hi] = unit.range;
  if (unit.cls === 'archer' || unit.cls === 'gloom') {
    if (terrainAt(state.map, fromX, fromY).height > 0) hi += 1;
  }
  const out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= lo && d <= hi) out.push({ x, y });
  }
  return out;
}

export function targetsFrom(state, unit, fromX, fromY) {
  const ring = new Set(attackTiles(state, unit, fromX, fromY).map((t) => t.y * COLS + t.x));
  return state.units.filter((u) => u.hp > 0 && u.side !== unit.side && ring.has(u.y * COLS + u.x));
}

// Flanking: an ally of the attacker standing next to the defender opens the guard.
export function isFlanked(state, attacker, defender) {
  return state.units.some((u) => u.hp > 0 && u.side === attacker.side && u.id !== attacker.id
    && manhattan(u, defender) === 1);
}

// The forecast: hit %, damage, crit %, and the counter the defender would answer with.
export function forecast(state, attacker, defender, opts = {}) {
  const aTerr = terrainAt(state.map, attacker.x, attacker.y);
  const dTerr = terrainAt(state.map, defender.x, defender.y);
  const heightEdge = aTerr.height - dTerr.height;
  const flank = isFlanked(state, attacker, defender);
  let hit = attacker.hit + heightEdge * 15 + (flank ? 15 : 0);
  if (!opts.pierce) hit -= dTerr.evade;
  hit = Math.max(5, Math.min(100, hit));
  const defCut = attacker.cls === 'acolyte' ? Math.floor(defender.def / 2) : defender.def;
  let dmg = attacker.atk - defCut - dTerr.def + (heightEdge > 0 ? 2 : 0) + (flank ? 2 : 0);
  if (opts.bonusDmg) dmg += opts.bonusDmg;
  dmg = Math.max(1, dmg);
  const crit = flank ? 25 : 10;
  const reasons = [];
  if (dTerr.evade && !opts.pierce) reasons.push(`${dTerr.name} cover -${dTerr.evade} hit`);
  if (heightEdge > 0) reasons.push('high ground +15 hit, +2 dmg');
  if (heightEdge < 0) reasons.push('shooting uphill -15 hit');
  if (flank) reasons.push('FLANKED +15 hit, +2 dmg, crit 25%');
  if (opts.pierce) reasons.push('piercing: ignores cover');
  let counter = null;
  const dist = manhattan(attacker, defender);
  const [lo, hi] = defender.range;
  if (!opts.noCounter && dist >= lo && dist <= hi) {
    const c = forecastRaw(state, defender, attacker);
    counter = { hit: c.hit, dmg: Math.max(1, Math.floor(c.dmg * 0.7)) };
  }
  return { hit, dmg, crit, counter, flank, reasons };
}

function forecastRaw(state, attacker, defender) {
  const aTerr = terrainAt(state.map, attacker.x, attacker.y);
  const dTerr = terrainAt(state.map, defender.x, defender.y);
  const hit = Math.max(5, Math.min(100, attacker.hit + (aTerr.height - dTerr.height) * 15 - dTerr.evade));
  const dmg = Math.max(1, attacker.atk - defender.def - dTerr.def);
  return { hit, dmg };
}

// Resolve one strike. Returns events the renderer animates; state is mutated here only.
export function resolveStrike(state, attacker, defender, opts = {}) {
  const f = forecast(state, attacker, defender, opts);
  const events = [];
  if (!chance(state.rng, f.hit)) {
    const why = f.reasons.find((r) => r.includes('cover')) || (f.hit < 70 ? 'a hard shot' : 'the blow glances off');
    events.push({ type: 'miss', unit: defender, text: `MISS — ${why}!` });
    return { events, forecast: f, killed: false };
  }
  const crit = chance(state.rng, f.crit);
  const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  events.push({ type: crit ? 'crit' : 'hit', unit: defender, dmg, text: crit ? `CRIT ${dmg}!` : `-${dmg}` });
  if (defender.hp <= 0) events.push({ type: 'death', unit: defender, text: `${defender.name} falls!` });
  return { events, forecast: f, killed: defender.hp <= 0, dmg, crit };
}

export function healAmount(cleric) { return 14; }
export { TERRAIN };
