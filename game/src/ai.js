// ai.js — the shadow host brain: score every reachable tile + target, take the best.
// It focus-fires wounded heroes, prefers cover and high ground, avoids lava, and the
// brute/tyrant body-block for their archers. Fair, readable, and beatable by flanking.

import { manhattan, terrainAt } from './data.js';
import { forecast, moveRange, targetsFrom } from './combat.js';

function tileScore(state, unit, x, y) {
  const t = terrainAt(state.map, x, y);
  let s = t.def * 3 + t.evade * 0.12 + t.height * 4;
  if (t.burn) s -= 14;
  if (t.name === 'Ash River') s -= 4;
  // Ranged units keep distance; melee units press forward.
  const heroes = state.units.filter((u) => u.hp > 0 && u.side === 'hero');
  const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - x) + Math.abs(h.y - y)));
  if (unit.range[1] >= 3) s += Math.min(nearest, 4) * 1.6;
  else s -= nearest * 1.1;
  // Stay near allies so heroes cannot pick stragglers off for free.
  const allies = state.units.filter((u) => u.hp > 0 && u.side === unit.side && u.id !== unit.id);
  if (allies.length) {
    const nearAlly = Math.min(...allies.map((a) => Math.abs(a.x - x) + Math.abs(a.y - y)));
    if (nearAlly > 4) s -= (nearAlly - 4) * 1.5;
  }
  return s;
}

function targetScore(state, unit, fromX, fromY, target) {
  const ghost = { ...unit, x: fromX, y: fromY };
  const f = forecast(state, ghost, target);
  const expected = (f.hit / 100) * f.dmg;
  let s = expected * 2.2;
  if (f.dmg >= target.hp) s += 60;                    // secure the kill
  s += (1 - target.hp / target.maxHp) * 16;           // focus the wounded
  if (target.cls === 'cleric') s += 9;                // pressure the healer, not obsess
  if (target.cls === 'mage') s += 6;
  if (f.counter) s -= (f.counter.hit / 100) * f.counter.dmg * 1.1;
  if (unit.hp <= unit.maxHp * 0.3 && f.counter && f.counter.dmg >= unit.hp) s -= 30;
  return s;
}

// Returns { moveTo:{x,y}, target|null } for one enemy activation.
export function planEnemyTurn(state, unit) {
  const range = moveRange(state, unit);
  let best = null;
  for (const tile of range.tiles) {
    const base = tileScore(state, unit, tile.x, tile.y);
    const targets = targetsFrom(state, unit, tile.x, tile.y);
    if (!targets.length) {
      const score = base - tile.cost * 0.2;
      if (!best || score > best.score) best = { score, moveTo: tile, target: null };
    }
    for (const target of targets) {
      const score = base + targetScore(state, unit, tile.x, tile.y, target);
      if (!best || score > best.score) best = { score, moveTo: tile, target };
    }
  }
  // If nothing is in reach, advance toward the nearest hero instead of idling.
  if (best && !best.target) {
    const heroes = state.units.filter((u) => u.hp > 0 && u.side === 'hero');
    let advance = best;
    for (const tile of range.tiles) {
      const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
      const score = -nearest * 3 + tileScore(state, unit, tile.x, tile.y);
      if (score > (advance.advanceScore ?? -1e9)) advance = { ...best, moveTo: tile, target: null, advanceScore: score };
    }
    best = advance;
  }
  return best || { moveTo: { x: unit.x, y: unit.y }, target: null };
}

export function nearestHeroDistance(state, unit) {
  const heroes = state.units.filter((u) => u.hp > 0 && u.side === 'hero');
  return heroes.length ? Math.min(...heroes.map((h) => manhattan(unit, h))) : 99;
}
