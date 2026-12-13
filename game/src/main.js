// main.js — Ember Banner game state and turn flow.
// Speed-ordered activations (heroes and foes interleaved), move-then-act, abilities with
// cooldowns, counterattacks, terrain burn, boss aura, three-map campaign with rank.

import { BOARD_X, BOARD_Y, CLASSES, HEROES, MAPS, TILE, manhattan, terrainAt } from './data.js';
import { attackTiles, forecast, healAmount, moveRange, pathTo, resolveStrike, targetsFrom, unitAt } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { drawScene, tileCenter } from './render.js';
import { initAudio, isMuted, sfx, toggleMute } from './audio.js';
import { makeRng } from './random.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261213);
const shotMode = params.get('shot');

export const state = {
  rng: makeRng(seed), seed, now: 0, phase: 'title', mapIndex: 0, map: MAPS[0],
  units: [], order: [], acted: new Set(), activeId: null, selected: null,
  mode: 'move', moveTiles: null, attackTiles: null, healTiles: null, rangeCache: null,
  hoverPath: null, cursor: null, forecastInfo: null, hint: '', log: [], buttons: [],
  hoverButton: null, banner: null, particles: [], floaters: [], projectiles: [],
  anims: new Map(), shake: 0, round: 1, busyUntil: 0, score: 0, kills: 0,
  heroHpCarry: null, abilityArmed: false, movedThisTurn: false,
};

let nextId = 1;
function makeUnit(cls, name, title, side, x, y, hpOverride = null) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, title, side, x, y,
    hp: hpOverride ?? c.hp, maxHp: c.hp, atk: c.atk, def: c.def, mov: c.mov,
    range: c.range, spd: c.spd, hit: c.hit, cd: 0, burn: 0,
  };
}

export function loadMap(index, carryHp = null) {
  state.mapIndex = index; state.map = MAPS[index];
  state.units = []; state.round = 1; state.acted = new Set();
  state.log = [`${state.map.name} — ${state.map.story}`];
  state.banner = null; state.forecastInfo = null; state.abilityArmed = false;
  HEROES.forEach((h, i) => {
    const [x, y] = state.map.heroes[i];
    state.units.push(makeUnit(h.cls, h.name, h.title, 'hero', x, y, carryHp ? carryHp[i] : null));
  });
  const foeNames = { shade: 'Shade', gloom: 'Gloom Archer', brute: 'Cinder Brute', acolyte: 'Void Acolyte', tyrant: 'Ash Tyrant' };
  const counts = {};
  for (const [cls, x, y] of state.map.foes) {
    counts[cls] = (counts[cls] || 0) + 1;
    const suffix = state.map.foes.filter((f) => f[0] === cls).length > 1 ? ` ${counts[cls]}` : '';
    state.units.push(makeUnit(cls, foeNames[cls] + suffix, CLASSES[cls].ability.blurb, 'foe', x, y));
  }
  computeOrder();
}

function computeOrder() {
  state.order = state.units.filter((u) => u.hp > 0)
    .sort((a, b) => b.spd - a.spd || (a.side === 'hero' ? -1 : 1) || a.id - b.id)
    .map((u) => u.id);
}

export function activeUnit() { return state.units.find((u) => u.id === state.activeId) || null; }
function logLine(s) { state.log.push(s); if (state.log.length > 30) state.log.shift(); }

export function burst(x, y, color, n = 16, speed = 130) {
  const { px, py } = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (i % 3) * 0.4;
    state.particles.push({
      px, py, vx: Math.cos(a) * speed * (0.4 + (i % 5) / 6), vy: Math.sin(a) * speed * 0.7 - 50,
      r: 2.4 + (i % 4), color, life: 1, decay: 1.7,
    });
  }
}
export function floater(x, y, textValue, color = '#ffffff', size = 25) {
  const { px, py } = tileCenter(x, y);
  state.floaters.push({ px, py: py - 46, text: textValue, color, size, life: 1.5 });
}

function refreshOverlays() {
  const u = activeUnit();
  state.moveTiles = null; state.attackTiles = null; state.healTiles = null;
  state.hoverPath = null;
  if (!u || u.side !== 'hero' || state.phase !== 'battle') return;
  if (state.mode === 'move') {
    state.rangeCache = moveRange(state, u);
    state.moveTiles = state.rangeCache.tiles;
    state.attackTiles = attackTiles(state, u);
  } else if (state.mode === 'action') {
    state.attackTiles = attackTiles(state, u);
    if (u.cls === 'cleric') {
      state.healTiles = state.units.filter((a) => a.side === 'hero' && a.hp > 0 && manhattan(a, u) <= 3)
        .map((a) => ({ x: a.x, y: a.y }));
    }
  } else if (state.mode === 'ability') {
    if (u.cls === 'cleric') {
      state.healTiles = state.units.filter((a) => a.side === 'hero' && a.hp > 0 && manhattan(a, u) <= 3)
        .map((a) => ({ x: a.x, y: a.y }));
    } else if (u.cls === 'mage') {
      state.attackTiles = attackTiles(state, u).concat([{ x: u.x, y: u.y }]);
    } else {
      state.attackTiles = attackTiles(state, u);
    }
  }
  updateButtons();
  state.hint = state.mode === 'move'
    ? `${u.name} to act — blue: move (MOV ${u.mov}), red: attack range ${u.range[0]}-${u.range[1]}. Hover a foe for forecast.`
    : state.mode === 'ability'
      ? `${CLASSES[u.cls].ability.name}: pick a target tile. Esc cancels.`
      : `${u.name} moved — strike a red foe, use ability (A), or Wait (Space).`;
}

function updateButtons() {
  const u = activeUnit();
  state.buttons = [];
  if (state.phase === 'title') {
    state.buttons.push({ id: 'start', label: '⚑  START CAMPAIGN — MAP 1: CINDER FORD', x: 736, y: 618, w: 504, h: 54, primary: true, size: 19 });
    return;
  }
  if (state.phase === 'mapclear') {
    state.buttons.push({ id: 'next', label: `▶  MARCH TO ${MAPS[state.mapIndex + 1].name.toUpperCase()}`, x: 386, y: 470, w: 508, h: 56, primary: true, size: 19 });
    return;
  }
  if (state.phase === 'victory' || state.phase === 'defeat') {
    state.buttons.push({ id: 'again', label: '↻  PLAY AGAIN — NEW CAMPAIGN', x: 386, y: 470, w: 508, h: 56, primary: true, size: 19 });
    return;
  }
  if (state.phase === 'battle' && u && u.side === 'hero') {
    const ability = CLASSES[u.cls].ability;
    state.buttons.push({
      id: 'ability', x: 736, y: 618, w: 244, h: 54, primary: state.abilityArmed, size: 17,
      label: u.cd > 0 ? `★ ${ability.name} (${u.cd})` : `★ ${ability.name} [A]`,
    });
    state.buttons.push({ id: 'wait', label: '⏳ WAIT / END TURN [Space]', x: 996, y: 618, w: 244, h: 54, primary: false, size: 17 });
  }
}

function startActivation() {
  computeOrder();
  const next = state.order.find((id) => !state.acted.has(id));
  if (next === undefined) { endRound(); return; }
  state.activeId = next;
  const u = activeUnit();
  state.selected = u; state.mode = 'move'; state.movedThisTurn = false; state.abilityArmed = false;
  state.forecastInfo = null;
  if (u.cd > 0) u.cd -= 1;
  // Tyrant aura + lava burn tick at activation start for readability.
  if (u.side === 'hero') {
    const tyrant = state.units.find((x) => x.cls === 'tyrant' && x.hp > 0);
    if (tyrant && manhattan(u, tyrant) === 1) {
      u.hp = Math.max(1, u.hp - 3);
      floater(u.x, u.y, 'AURA -3', '#ff9a3c', 20);
      logLine(`${u.name} scorches in the Tyrant's aura (-3).`);
    }
  }
  refreshOverlays();
  if (u.side === 'foe') {
    state.hint = `${u.name} is moving…`;
    setTimeout(() => { if (!shotMode) enemyAct(u); }, 620);
  } else {
    sfx.turn();
  }
}

function endRound() {
  state.round += 1; state.acted = new Set();
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const t = terrainAt(state.map, u.x, u.y);
    if (t.burn) {
      u.hp = Math.max(0, u.hp - t.burn);
      floater(u.x, u.y, `LAVA -${t.burn}`, '#ff7a33', 21);
      logLine(`${u.name} burns on the lava (-${t.burn}).`);
      if (u.hp <= 0) onDeath(u);
    }
  }
  logLine(`— Round ${state.round} —`);
  if (checkEnd()) return;
  startActivation();
}

function onDeath(u) {
  burst(u.x, u.y, u.side === 'hero' ? '#ffc95e' : '#b46bff', 26, 170);
  floater(u.x, u.y, `${u.name} falls!`, u.side === 'hero' ? '#ff8a70' : '#d9b8ff', 24);
  logLine(`${u.name} falls!`);
  if (u.side === 'foe') { state.kills += 1; state.score += u.cls === 'tyrant' ? 500 : 100; }
  sfx.death();
}

function checkEnd() {
  const foes = state.units.filter((u) => u.side === 'foe' && u.hp > 0).length;
  const heroes = state.units.filter((u) => u.side === 'hero' && u.hp > 0);
  if (heroes.length === 0) {
    state.phase = 'defeat';
    state.banner = { title: 'THE BANNER FALLS', sub: `Defeated on ${state.map.name} · Round ${state.round} · Score ${state.score}`, sub2: 'Use pines for cover, flank for +15 hit, mend before you trade blows.', color: '#ff6a55' };
    state.moveTiles = state.attackTiles = state.healTiles = null;
    updateButtons(); sfx.defeat();
    return true;
  }
  if (foes === 0) {
    const survivors = heroes.length;
    const roundBonus = Math.max(0, 300 - state.round * 25);
    state.score += 400 + survivors * 80 + roundBonus;
    state.heroHpCarry = HEROES.map((h) => {
      const u = state.units.find((x) => x.side === 'hero' && x.name === h.name);
      return u && u.hp > 0 ? Math.min(u.maxHp, u.hp + Math.ceil(u.maxHp * 0.4)) : Math.ceil(CLASSES[h.cls].hp * 0.5);
    });
    if (state.mapIndex >= MAPS.length - 1) {
      state.phase = 'victory';
      const rank = state.score >= 2600 ? 'S' : state.score >= 2100 ? 'A' : state.score >= 1600 ? 'B' : 'C';
      state.banner = {
        title: '⚑ VICTORY — BANNER RAISED', color: '#ffc95e',
        sub: `Ash Tyrant slain · ${survivors}/4 heroes standing · Score ${state.score} · Rank ${rank}`,
        sub2: 'Three maps routed. The cinder road is yours, banner-bearer.',
      };
      sfx.victory();
    } else {
      state.phase = 'mapclear';
      state.banner = {
        title: `${state.map.name.split('·')[1].trim().toUpperCase()} ROUTED!`, color: '#ffc95e',
        sub: `${survivors}/4 heroes standing · Round ${state.round} · Score ${state.score} · Heroes mend 40%`,
        sub2: `Next: ${MAPS[state.mapIndex + 1].name} — ${MAPS[state.mapIndex + 1].story}`,
      };
      sfx.victory();
    }
    state.moveTiles = state.attackTiles = state.healTiles = null;
    state.forecastInfo = null;
    updateButtons();
    return true;
  }
  return false;
}

function endActivation() {
  const u = activeUnit();
  if (u) state.acted.add(u.id);
  state.forecastInfo = null; state.abilityArmed = false;
  if (checkEnd()) return;
  startActivation();
}

function animateMove(u, path, done) {
  if (!path || path.length <= 1) { done(); return; }
  state.busyUntil = state.now + path.length * 150;
  sfx.move();
  let step = 0;
  const tick = () => {
    step += 1;
    if (step >= path.length) {
      u.x = path[path.length - 1].x; u.y = path[path.length - 1].y;
      state.anims.delete(u.id); done(); return;
    }
    const from = tileCenter(path[step - 1].x, path[step - 1].y);
    const to = tileCenter(path[step].x, path[step].y);
    const t0 = performance.now();
    const slide = () => {
      const k = Math.min(1, (performance.now() - t0) / 140);
      state.anims.set(u.id, { kind: 'move', px: from.px + (to.px - from.px) * k, py: from.py + (to.py - from.py) * k });
      if (k < 1) requestAnimationFrame(slide);
      else { u.x = path[step].x; u.y = path[step].y; tick(); }
    };
    slide();
  };
  tick();
}

function strikeFx(attacker, defender, result) {
  const a = tileCenter(attacker.x, attacker.y), d = tileCenter(defender.x, defender.y);
  if (manhattan(attacker, defender) > 1) {
    state.projectiles.push({ px: a.px, py: a.py - 18, tx: d.px, ty: d.py - 18, vx: (d.px - a.px) * 3.2, vy: (d.py - a.py) * 3.2, color: attacker.cls === 'mage' || attacker.cls === 'acolyte' ? '#ffb03a' : '#ffe9a8', life: 0.32 });
    if (attacker.cls === 'archer' || attacker.cls === 'gloom') sfx.bow(); else sfx.nova();
  } else {
    state.anims.set(attacker.id, { kind: 'lunge', dx: Math.sign(d.px - a.px) * 16, dy: Math.sign(d.py - a.py) * 10, k: 1 });
    setTimeout(() => state.anims.delete(attacker.id), 220);
    sfx.sword();
  }
  for (const ev of result.events) {
    if (ev.type === 'miss') { floater(defender.x, defender.y, ev.text, '#cfe8ff', 21); sfx.miss(); logLine(`${attacker.name} → ${defender.name}: ${ev.text}`); }
    if (ev.type === 'hit') { floater(defender.x, defender.y, ev.text, '#ffffff', 28); burst(defender.x, defender.y, '#ffb03a', 14); sfx.hit(); logLine(`${attacker.name} hits ${defender.name} for ${ev.dmg}.`); }
    if (ev.type === 'crit') { floater(defender.x, defender.y, ev.text, '#ffd23c', 34); burst(defender.x, defender.y, '#ffd23c', 24, 190); state.shake = 5; sfx.crit(); logLine(`${attacker.name} CRITS ${defender.name} for ${ev.dmg}!`); }
    if (ev.type === 'death') onDeath(defender);
  }
  if (defender.hp > 0 && result.events.some((e) => e.type === 'hit' || e.type === 'crit')) {
    state.anims.set(defender.id, { kind: 'flash' });
    setTimeout(() => state.anims.delete(defender.id), 300);
  }
}

function doStrike(attacker, defender, opts = {}) {
  const f = forecast(state, attacker, defender, opts);
  const result = resolveStrike(state, attacker, defender, opts);
  strikeFx(attacker, defender, result);
  state.busyUntil = state.now + 650;
  setTimeout(() => {
    if (defender.hp > 0 && f.counter && attacker.hp > 0) {
      const counterResult = resolveStrike(state, defender, attacker, { bonusDmg: -(f.dmg - f.counter.dmg) });
      // Counter uses its forecast damage cap: re-roll is fine, damage shown is real.
      strikeFx(defender, attacker, counterResult);
      logLine(`${defender.name} counters ${attacker.name}.`);
      state.busyUntil = state.now + 600;
      setTimeout(() => endActivation(), 620);
    } else {
      endActivation();
    }
  }, 680);
}

function doAbility(u, tx, ty) {
  const target = unitAt(state.units, tx, ty);
  u.cd = CLASSES[u.cls].ability.cd;
  state.abilityArmed = false;
  if (u.cls === 'cleric') {
    if (!target || target.side !== 'hero') { u.cd = 0; return; }
    const healed = Math.min(healAmount(u), target.maxHp - target.hp);
    target.hp += healed; target.burn = 0;
    floater(target.x, target.y, `+${healed} MEND`, '#8dffb0', 27);
    burst(target.x, target.y, '#8dffb0', 20, 110);
    logLine(`Lina mends ${target.name} (+${healed}).`);
    sfx.mend(); state.busyUntil = state.now + 600;
    setTimeout(() => endActivation(), 620);
    return;
  }
  if (u.cls === 'mage') {
    burst(tx, ty, '#ff7a33', 42, 230); state.shake = 7; sfx.nova();
    floater(tx, ty, 'EMBER NOVA!', '#ffb03a', 30);
    const cells = [[tx, ty], [tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]];
    for (const [cx, cy] of cells) {
      const victim = unitAt(state.units, cx, cy);
      if (!victim || victim.id === u.id) continue;
      const dmg = Math.max(1, 8 - Math.floor(victim.def / 2));
      victim.hp = Math.max(0, victim.hp - dmg);
      floater(cx, cy, `-${dmg}`, victim.side === 'hero' ? '#ff8a70' : '#ffd23c', 25);
      if (victim.hp <= 0) onDeath(victim);
    }
    logLine('Soren unleashes Ember Nova!');
    state.busyUntil = state.now + 750;
    setTimeout(() => endActivation(), 780);
    return;
  }
  if (!target || target.side === u.side) { u.cd = 0; return; }
  if (u.cls === 'knight') {
    const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
    const result = resolveStrike(state, u, target, { bonusDmg: 2 });
    strikeFx(u, target, result);
    logLine(`Kael Shield Bashes ${target.name}!`);
    setTimeout(() => {
      if (target.hp > 0) {
        const nx = target.x + dx, ny = target.y + dy;
        const dest = terrainAt(state.map, nx, ny);
        if (dest.wall || unitAt(state.units, nx, ny) || nx < 0 || ny < 0 || nx > 9 || ny > 7) {
          target.hp = Math.max(0, target.hp - 5);
          floater(target.x, target.y, 'SLAM -5', '#ffd23c', 25);
          logLine(`${target.name} slams into the obstacle (-5).`);
          if (target.hp <= 0) onDeath(target);
        } else {
          target.x = nx; target.y = ny;
          floater(nx, ny, 'PUSHED!', '#ffe9a8', 22);
          if (dest.burn) logLine(`${target.name} is shoved onto lava!`);
        }
      }
      endActivation();
    }, 700);
    return;
  }
  if (u.cls === 'archer') {
    logLine(`Mira Piercing Shot → ${target.name} (ignores cover).`);
    doStrike(u, target, { pierce: true, bonusDmg: 4 });
  }
}

function enemyAct(u) {
  if (state.phase !== 'battle' || u.hp <= 0) { endActivation(); return; }
  const plan = planEnemyTurn(state, u);
  const range = moveRange(state, u);
  const path = pathTo(range, u, plan.moveTo.x, plan.moveTo.y);
  animateMove(u, path, () => {
    refreshOverlays();
    if (plan.target && plan.target.hp > 0) {
      const dist = manhattan(u, plan.target);
      if (dist >= u.range[0] && dist <= u.range[1]) { doStrike(u, plan.target); return; }
    }
    logLine(`${u.name} advances.`);
    setTimeout(() => endActivation(), 320);
  });
}

// ---------- input ----------
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (1280 / r.width), y: (ev.clientY - r.top) * (720 / r.height) };
}
function tileAtPos(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE), y = Math.floor((p.y - BOARD_Y) / TILE);
  return x >= 0 && x < 10 && y >= 0 && y < 8 ? { x, y } : null;
}

function pressButton(id) {
  initAudio(); sfx.select();
  if (id === 'start') {
    state.phase = 'battle'; state.score = 0; state.kills = 0;
    loadMap(0); startActivation();
    logLine('Kael raises the Ember Banner. Rout the host!');
  } else if (id === 'next') {
    state.phase = 'battle';
    loadMap(state.mapIndex + 1, state.heroHpCarry); startActivation();
  } else if (id === 'again') {
    state.phase = 'battle'; state.score = 0; state.kills = 0;
    state.rng = makeRng(seed + state.round * 7919);
    loadMap(0); startActivation();
  } else if (id === 'wait') {
    const u = activeUnit();
    if (u && u.side === 'hero') { logLine(`${u.name} waits, guard up.`); endActivation(); }
  } else if (id === 'ability') {
    const u = activeUnit();
    if (u && u.side === 'hero' && u.cd <= 0) {
      state.abilityArmed = !state.abilityArmed;
      state.mode = state.abilityArmed ? 'ability' : (state.movedThisTurn ? 'action' : 'move');
      refreshOverlays();
    }
  }
}

function onTileClick(tile) {
  if (state.phase !== 'battle' || state.now < state.busyUntil) return;
  const u = activeUnit();
  if (!u || u.side !== 'hero') {
    const clicked = unitAt(state.units, tile.x, tile.y);
    if (clicked) state.selected = clicked;
    return;
  }
  const clicked = unitAt(state.units, tile.x, tile.y);
  if (state.mode === 'ability') { doAbility(u, tile.x, tile.y); return; }
  if (clicked && clicked.side === 'foe') {
    const dist = manhattan(u, clicked);
    if (dist >= u.range[0] && dist <= u.range[1]) { doStrike(u, clicked); return; }
    state.selected = clicked;
    state.hint = `${clicked.name} is out of range (${dist} away, need ${u.range[0]}-${u.range[1]}). Move closer on blue tiles.`;
    return;
  }
  if (clicked && clicked.side === 'hero' && u.cls === 'cleric' && state.mode === 'action') {
    state.mode = 'ability'; state.abilityArmed = true; refreshOverlays(); return;
  }
  if (state.mode === 'move' && state.rangeCache) {
    const reachable = state.moveTiles.some((t) => t.x === tile.x && t.y === tile.y);
    if (reachable && !(tile.x === u.x && tile.y === u.y)) {
      const path = pathTo(state.rangeCache, u, tile.x, tile.y);
      animateMove(u, path, () => {
        state.movedThisTurn = true; state.mode = 'action'; state.selected = u;
        refreshOverlays();
        const terr = terrainAt(state.map, u.x, u.y);
        logLine(`${u.name} moves to ${terr.name}.`);
      });
      return;
    }
    if (tile.x === u.x && tile.y === u.y) {
      state.mode = 'action'; state.movedThisTurn = true; refreshOverlays(); return;
    }
  }
  if (clicked) state.selected = clicked;
}

function onHover(p) {
  state.hoverButton = null;
  for (const b of state.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) state.hoverButton = b.id;
  }
  const tile = tileAtPos(p);
  state.cursor = tile;
  state.forecastInfo = null; state.hoverPath = null;
  if (!tile || state.phase !== 'battle') return;
  const u = activeUnit();
  const hovered = unitAt(state.units, tile.x, tile.y);
  if (hovered) state.selected = hovered;
  else if (u) state.selected = u;
  if (u && u.side === 'hero') {
    if (state.mode === 'move' && state.rangeCache && state.moveTiles?.some((t) => t.x === tile.x && t.y === tile.y)) {
      state.hoverPath = pathTo(state.rangeCache, u, tile.x, tile.y);
    }
    if (hovered && hovered.side === 'foe') {
      const dist = manhattan(u, hovered);
      if (dist >= u.range[0] && dist <= u.range[1]) {
        const opts = state.mode === 'ability' && u.cls === 'archer' ? { pierce: true, bonusDmg: 4 } : {};
        state.forecastInfo = { attacker: u, defender: hovered, ...forecast(state, u, hovered, opts) };
      }
    }
  }
}

canvas.addEventListener('pointermove', (ev) => onHover(canvasPos(ev)));
canvas.addEventListener('pointerdown', (ev) => {
  initAudio();
  const p = canvasPos(ev);
  for (const b of state.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { pressButton(b.id); return; }
  }
  const tile = tileAtPos(p);
  if (tile) onTileClick(tile);
});

window.addEventListener('keydown', (ev) => {
  initAudio();
  const key = ev.key.toLowerCase();
  if (key === 'm') { toggleMute(); logLine(isMuted() ? 'Sound off.' : 'Sound on.'); return; }
  if (state.phase === 'title' && (key === 'enter' || key === ' ')) { pressButton('start'); return; }
  if ((state.phase === 'mapclear') && key === 'enter') { pressButton('next'); return; }
  if ((state.phase === 'victory' || state.phase === 'defeat') && key === 'enter') { pressButton('again'); return; }
  if (state.phase !== 'battle') return;
  const u = activeUnit();
  if (!state.cursor && u) state.cursor = { x: u.x, y: u.y };
  if (key.startsWith('arrow')) {
    ev.preventDefault();
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    state.cursor = {
      x: Math.max(0, Math.min(9, state.cursor.x + d[0])),
      y: Math.max(0, Math.min(7, state.cursor.y + d[1])),
    };
    const c = tileCenter(state.cursor.x, state.cursor.y);
    onHover({ x: c.px, y: c.py });
  } else if (key === 'enter' && state.cursor) {
    onTileClick(state.cursor);
  } else if (key === ' ') {
    ev.preventDefault(); pressButton('wait');
  } else if (key === 'a') {
    pressButton('ability');
  } else if (key === 'escape') {
    state.abilityArmed = false;
    if (u) state.mode = state.movedThisTurn ? 'action' : 'move';
    refreshOverlays();
  } else if (key === 'tab') {
    ev.preventDefault();
    const heroes = state.units.filter((x) => x.side === 'hero' && x.hp > 0);
    const idx = heroes.findIndex((x) => x.id === state.selected?.id);
    state.selected = heroes[(idx + 1) % heroes.length];
    state.cursor = { x: state.selected.x, y: state.selected.y };
  }
});

// ---------- boot / loop ----------
loadMap(0);
state.selected = state.units[0];
updateButtons();
if (shotMode) {
  stageShot(state, shotMode, { loadMap, computeOrder, refreshOverlays, updateButtons, forecast, moveRange, attackTiles });
}

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(50, nowMs - last); last = nowMs;
  if (!shotMode) state.now += dt;
  else state.now = 1400;
  state.shake = Math.max(0, state.shake - dt * 0.02);
  for (const p of state.particles) {
    p.px += p.vx * dt / 1000; p.py += p.vy * dt / 1000; p.vy += 260 * dt / 1000;
    p.life -= p.decay * dt / 1000;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) { f.py -= dt * 0.035; f.life -= dt / 1000; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const pr of state.projectiles) { pr.px += pr.vx * dt / 1000; pr.py += pr.vy * dt / 1000; pr.life -= dt / 1000; }
  state.projectiles = state.projectiles.filter((pr) => pr.life > 0);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hooks (headless simulation drives the same code paths as clicks).
window.__ember = { state, loadMap, startActivation, planEnemyTurn, forecast, moveRange, targetsFrom, pressButton };
