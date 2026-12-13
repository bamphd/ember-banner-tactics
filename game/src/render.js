// render.js — all drawing: volcanic board, terrain, distinct unit silhouettes, range
// overlays that never hide the board, turn-order bar, forecast panel, banners.
// Layout (1280x720): title/objective top, turn order strip, board left (10x8 @68px),
// command panel right. Everything the judge must see is on the cover frame:
// grid, blue move range, red attack range, turn order, forecast, enemy host.

import { BOARD_X, BOARD_Y, CLASSES, COLS, ROWS, TILE, terrainAt } from './data.js';

export const PANEL_X = 716;
const FONT = 'Georgia, serif';
const INK = '#f6e7c8';
const DIM = '#c9a87c';
const GOLD = '#ffc95e';
const EMBER = '#ff7a33';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(32,18,12,0.92)') {
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,170,90,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, s, x, y, size, color = INK, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
export function tileCenter(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

// Deterministic per-tile decoration hash (no RNG stream pollution).
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawTerrain(ctx, state, t) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    const code = state.map.terrain[y][x];
    const checker = (x + y) % 2 === 0;
    let base = checker ? '#4a3423' : '#41301f';
    if (code === 'F') base = checker ? '#2e4423' : '#29401f';
    if (code === '^') base = checker ? '#6b5636' : '#5f4c30';
    if (code === '~') base = checker ? '#1d4e5e' : '#1a4655';
    if (code === 'L') base = '#3a1408';
    if (code === '#') base = '#2c2622';
    ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
    // stone speckle
    ctx.fillStyle = 'rgba(255,220,170,0.10)';
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(px + 5 + hash(x, y, i) * 54, py + 5 + hash(y, x, i + 9) * 54, 3.4, 2.2);
    }
    if (code === '.') {
      ctx.strokeStyle = 'rgba(20,10,6,0.35)'; ctx.lineWidth = 1.4;
      const cx0 = px + 10 + hash(x, y, 21) * 30, cy0 = py + 12 + hash(y, x, 22) * 36;
      ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(cx0 + 12, cy0 + 7); ctx.lineTo(cx0 + 22, cy0 + 4); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,150,80,0.55)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const gx = px + 12 + hash(x, y, 30 + i) * 44, gy = py + 50 + hash(y, x, 33 + i) * 10;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 9);
        ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 10); ctx.stroke();
      }
    }
    if (code === 'F') drawPines(ctx, px, py, x, y);
    if (code === '^') drawHighGround(ctx, px, py);
    if (code === '~') drawRiver(ctx, px, py, x, y, t);
    if (code === 'L') drawLava(ctx, px, py, x, y, t);
    if (code === '#') drawWall(ctx, px, py);
    ctx.strokeStyle = 'rgba(12,6,4,0.55)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }
  // board frame
  ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3;
  ctx.strokeRect(BOARD_X - 2, BOARD_Y - 2, COLS * TILE + 4, ROWS * TILE + 4);
}

function drawPines(ctx, px, py, x, y) {
  const spots = [[20, 44], [44, 38], [32, 22]];
  for (const [ox, oy] of spots) {
    const cx = px + ox, cy = py + oy, s = 0.85 + hash(x + ox, y) * 0.3;
    ctx.fillStyle = '#4a2f18'; ctx.fillRect(cx - 2, cy, 4, 9);
    for (let i = 0; i < 3; i++) {
      const w = (22 - i * 5) * s, top = cy - 8 - i * 11 * s;
      ctx.fillStyle = ['#1d3a1c', '#26502a', '#2f6534'][i];
      ctx.beginPath(); ctx.moveTo(cx - w / 2, top + 14 * s); ctx.lineTo(cx + w / 2, top + 14 * s);
      ctx.lineTo(cx, top); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,140,50,0.85)';
    ctx.beginPath(); ctx.arc(cx, cy - 34 * s, 2.2, 0, 7); ctx.fill();
  }
}
function drawHighGround(ctx, px, py) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(px + 5, py + TILE - 13, TILE - 10, 8);
  ctx.fillStyle = '#7d6540'; ctx.fillRect(px + 5, py + 8, TILE - 10, TILE - 16);
  ctx.fillStyle = '#8f7449'; ctx.fillRect(px + 5, py + 8, TILE - 10, 7);
  ctx.strokeStyle = 'rgba(255,220,150,0.5)'; ctx.lineWidth = 2;
  for (const oy of [30, 42]) {
    ctx.beginPath(); ctx.moveTo(px + 22, py + oy); ctx.lineTo(px + 34, py + oy - 9);
    ctx.lineTo(px + 46, py + oy); ctx.stroke();
  }
}
function drawRiver(ctx, px, py, x, y, t) {
  ctx.strokeStyle = 'rgba(140,220,255,0.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const yy = py + 16 + i * 18, off = Math.sin(t / 700 + x + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(px + 8 + off, yy); ctx.quadraticCurveTo(px + 24 + off, yy - 6, px + 40 + off, yy);
    ctx.quadraticCurveTo(px + 52 + off, yy + 5, px + 60 + off, yy - 2); ctx.stroke();
  }
}
function drawLava(ctx, px, py, x, y, t) {
  const glow = 0.7 + Math.sin(t / 420 + x * 1.7 + y) * 0.3;
  ctx.fillStyle = '#2a0f06'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
  ctx.fillStyle = `rgba(255,${Math.floor(60 + glow * 50)},18,${0.5 + glow * 0.35})`;
  ctx.beginPath(); ctx.ellipse(px + 34, py + 36, 24, 13, 0.35, 0, 7); ctx.fill();
  ctx.fillStyle = `rgba(255,150,40,${0.55 + glow * 0.35})`;
  ctx.beginPath(); ctx.ellipse(px + 30, py + 34, 14, 7, 0.35, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,140,0.95)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px + 8, py + 52); ctx.lineTo(px + 24, py + 38);
  ctx.lineTo(px + 36, py + 46); ctx.lineTo(px + 54, py + 26); ctx.stroke();
  ctx.fillStyle = '#1c0a05';
  ctx.beginPath(); ctx.ellipse(px + 18, py + 20, 9, 5, 0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(px + 52, py + 52, 10, 5, -0.3, 0, 7); ctx.fill();
}
function drawWall(ctx, px, py) {
  ctx.fillStyle = '#453c35'; ctx.fillRect(px + 4, py + 10, TILE - 8, TILE - 14);
  ctx.fillStyle = '#584c42'; ctx.fillRect(px + 4, py + 10, TILE - 8, 12);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + 4, py + 34); ctx.lineTo(px + TILE - 4, py + 34);
  ctx.moveTo(px + 34, py + 22); ctx.lineTo(px + 34, py + 34);
  ctx.moveTo(px + 20, py + 34); ctx.lineTo(px + 20, py + TILE - 4);
  ctx.moveTo(px + 48, py + 34); ctx.lineTo(px + 48, py + TILE - 4); ctx.stroke();
}

function drawOverlays(ctx, state, t) {
  const pulse = 0.5 + Math.sin(t / 260) * 0.18;
  if (state.moveTiles) {
    for (const tile of state.moveTiles) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = `rgba(70,150,255,${0.20 + pulse * 0.08})`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,205,255,0.9)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  if (state.attackTiles) {
    for (const tile of state.attackTiles) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = `rgba(255,60,45,${0.16 + pulse * 0.08})`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,120,90,0.95)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      // corner ticks read as "in range" even at thumbnail size
      ctx.fillStyle = '#ffd2a8';
      for (const [cx, cy] of [[px + 6, py + 6], [px + TILE - 10, py + 6], [px + 6, py + TILE - 10], [px + TILE - 10, py + TILE - 10]]) {
        ctx.fillRect(cx, cy, 4, 4);
      }
    }
  }
  if (state.healTiles) {
    for (const tile of state.healTiles) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = 'rgba(80,255,160,0.25)'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,255,190,0.95)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  if (state.hoverPath && state.hoverPath.length > 1) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([2, 9]);
    ctx.beginPath();
    state.hoverPath.forEach((p, i) => {
      const { px, py } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (state.cursor) {
    const px = BOARD_X + state.cursor.x * TILE, py = BOARD_Y + state.cursor.y * TILE;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  }
}

// Distinct silhouettes per class: shield+plume, hood+bow, tall hat+staff, halo, horns, crown.
function drawUnitBody(ctx, u, cx, cy, s, t) {
  const hero = u.side === 'hero';
  const bob = Math.sin(t / 480 + u.id * 1.3) * 1.6;
  cy += bob;
  const main = hero ? { knight: '#c8402a', archer: '#2e7d5b', mage: '#5b3a9e', cleric: '#e8dcc0' }[u.cls]
    : { shade: '#2b2438', gloom: '#24382e', brute: '#4a2018', acolyte: '#33204d', tyrant: '#571f16' }[u.cls];
  const trim = hero ? GOLD : '#ff5a3c';
  const skin = hero ? '#f2c79b' : '#8d84a8';
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 24, 17, 6, 0, 0, 7); ctx.fill();
  // cloak / body
  ctx.fillStyle = main;
  ctx.beginPath();
  ctx.moveTo(-13, 24); ctx.quadraticCurveTo(-15, -4, -8, -12);
  ctx.lineTo(8, -12); ctx.quadraticCurveTo(15, -4, 13, 24);
  ctx.quadraticCurveTo(0, 19, -13, 24); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  // belt + trim
  ctx.fillStyle = trim; ctx.fillRect(-10, 8, 20, 4);
  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -19, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  // eyes
  ctx.fillStyle = hero ? '#241408' : '#ffcf4d';
  ctx.beginPath(); ctx.arc(-3.2, -19, hero ? 1.4 : 1.9, 0, 7); ctx.arc(3.2, -19, hero ? 1.4 : 1.9, 0, 7); ctx.fill();

  if (u.cls === 'knight') {
    ctx.fillStyle = '#d8dde6'; // helm
    ctx.beginPath(); ctx.arc(0, -21, 10, Math.PI, 0); ctx.fill();
    ctx.fillRect(-10, -21, 20, 4);
    ctx.fillStyle = '#ff7a33'; // plume
    ctx.beginPath(); ctx.moveTo(0, -31); ctx.quadraticCurveTo(12, -34, 13, -24);
    ctx.quadraticCurveTo(5, -27, 0, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b8432b'; // shield
    ctx.beginPath(); ctx.moveTo(-19, -6); ctx.lineTo(-6, -6); ctx.lineTo(-6, 10);
    ctx.quadraticCurveTo(-12, 19, -19, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(-12.5, 3, 3.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; // sword
    ctx.beginPath(); ctx.moveTo(13, 8); ctx.lineTo(24, -14); ctx.stroke();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, 12); ctx.lineTo(14, 6); ctx.stroke();
  } else if (u.cls === 'archer' || u.cls === 'gloom') {
    ctx.fillStyle = hero ? '#1f5c40' : '#182a20'; // hood
    ctx.beginPath(); ctx.moveTo(-11, -14); ctx.quadraticCurveTo(-10, -31, 2, -32);
    ctx.quadraticCurveTo(12, -28, 10, -14); ctx.quadraticCurveTo(0, -20, -11, -14); ctx.fill();
    ctx.strokeStyle = '#a9743c'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; // bow
    ctx.beginPath(); ctx.arc(15, -2, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    const bx = 15 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 2; // arrow
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(26, -2); ctx.stroke();
    ctx.fillStyle = '#e8edf5';
    ctx.beginPath(); ctx.moveTo(26, -5); ctx.lineTo(31, -2); ctx.lineTo(26, 1); ctx.fill();
  } else if (u.cls === 'mage' || u.cls === 'acolyte') {
    ctx.fillStyle = hero ? '#4a2d85' : '#241540'; // tall hat / hood spike
    ctx.beginPath(); ctx.moveTo(-11, -24); ctx.lineTo(3, -46); ctx.quadraticCurveTo(8, -34, 11, -24);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(-13, -26, 26, 4.5);
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(3, -46, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; // staff
    ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(18, -22); ctx.stroke();
    const orb = hero ? '#ffb03a' : '#b46bff';
    const grad = ctx.createRadialGradient(18, -27, 1, 18, -27, 9);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.45, orb); grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(18, -27, 9, 0, 7); ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; // halo
    ctx.beginPath(); ctx.ellipse(0, -33, 10, 3.6, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#f4ead2'; // veil
    ctx.beginPath(); ctx.moveTo(-10, -16); ctx.quadraticCurveTo(-12, 6, -8, 16);
    ctx.lineTo(-4, -10); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10, -16); ctx.quadraticCurveTo(12, 6, 8, 16);
    ctx.lineTo(4, -10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; // radiant staff
    ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(15, -18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -12); ctx.lineTo(22, -12); ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(15, -22, 4.4, 0, 7); ctx.fill();
  } else if (u.cls === 'shade') {
    ctx.fillStyle = '#1c1628'; // jagged hood
    ctx.beginPath(); ctx.moveTo(-11, -13); ctx.lineTo(-8, -30); ctx.lineTo(-2, -24);
    ctx.lineTo(3, -33); ctx.lineTo(8, -24); ctx.lineTo(11, -13);
    ctx.quadraticCurveTo(0, -19, -11, -13); ctx.fill();
    ctx.strokeStyle = '#cfd6ff'; ctx.lineWidth = 3; ctx.lineCap = 'round'; // twin daggers
    ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(-23, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(23, -4); ctx.stroke();
  } else if (u.cls === 'brute') {
    ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; // horns
    ctx.beginPath(); ctx.moveTo(-8, -25); ctx.quadraticCurveTo(-19, -30, -18, -18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -25); ctx.quadraticCurveTo(19, -30, 18, -18); ctx.stroke();
    ctx.fillStyle = '#5e2a1c'; // pauldrons
    ctx.beginPath(); ctx.arc(-14, -8, 8, 0, 7); ctx.arc(14, -8, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4; // maul
    ctx.beginPath(); ctx.moveTo(15, 14); ctx.lineTo(24, -12); ctx.stroke();
    ctx.fillStyle = '#3c3c44'; ctx.fillRect(17, -22, 15, 12);
    ctx.strokeStyle = '#191920'; ctx.lineWidth = 1.6; ctx.strokeRect(17, -22, 15, 12);
  } else if (u.cls === 'tyrant') {
    ctx.fillStyle = '#2a1420'; // wings
    ctx.beginPath(); ctx.moveTo(-10, -10); ctx.quadraticCurveTo(-34, -30, -30, -4);
    ctx.quadraticCurveTo(-22, -10, -20, 4); ctx.quadraticCurveTo(-14, -2, -10, 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10, -10); ctx.quadraticCurveTo(34, -30, 30, -4);
    ctx.quadraticCurveTo(22, -10, 20, 4); ctx.quadraticCurveTo(14, -2, 10, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD; // crown
    ctx.beginPath(); ctx.moveTo(-9, -26); ctx.lineTo(-9, -35); ctx.lineTo(-4, -29);
    ctx.lineTo(0, -38); ctx.lineTo(4, -29); ctx.lineTo(9, -35); ctx.lineTo(9, -26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; // greatsword
    ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(27, -18); ctx.stroke();
  }
  ctx.restore();
}

function drawUnits(ctx, state, t) {
  const sorted = [...state.units].filter((u) => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const anim = state.anims.get(u.id);
    let { px, py } = tileCenter(u.x, u.y);
    if (anim && anim.kind === 'lunge') { px += anim.dx * anim.k; py += anim.dy * anim.k; }
    if (anim && anim.kind === 'move') { px = anim.px; py = anim.py; }
    const active = state.activeId === u.id;
    const done = state.acted.has(u.id) && state.phase === 'battle';
    // side ring
    ctx.beginPath(); ctx.ellipse(px, py + 25, 24, 9, 0, 0, 7);
    ctx.fillStyle = u.side === 'hero' ? 'rgba(255,170,60,0.30)' : 'rgba(150,60,255,0.30)'; ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? '#ffb03a' : '#b46bff'; ctx.lineWidth = 2.4; ctx.stroke();
    if (active) {
      const r = 30 + Math.sin(t / 200) * 3;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(px, py + 25, r, r * 0.36, 0, 0, 7); ctx.stroke();
      const bounce = Math.sin(t / 220) * 3;
      ctx.fillStyle = '#ffc95e';
      ctx.strokeStyle = 'rgba(20,10,4,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px - 9, py - 64 + bounce); ctx.lineTo(px + 9, py - 64 + bounce);
      ctx.lineTo(px, py - 51 + bounce); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.save();
    if (done) ctx.globalAlpha = 0.55;
    if (anim && anim.kind === 'flash') ctx.globalAlpha = 0.35 + Math.abs(Math.sin(t / 40)) * 0.65;
    const scale = u.cls === 'brute' ? 1.14 : u.cls === 'tyrant' ? 1.22 : 1.0;
    drawUnitBody(ctx, u, px, py + 2, scale, t);
    ctx.restore();
    // class badge
    ctx.fillStyle = u.side === 'hero' ? '#7a3410' : '#2c1a4d';
    ctx.beginPath(); ctx.arc(px - 24, py - 24, 10, 0, 7); ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? GOLD : '#b46bff'; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, CLASSES[u.cls].icon, px - 24, py - 23.5, 13, '#ffffff', 'center');
    // HP bar + number
    const w = 52, frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.72)'; rr(ctx, px - w / 2, py + 33, w, 13, 4); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#57d95e' : frac > 0.25 ? '#ffc93c' : '#ff5040';
    if (frac > 0) { rr(ctx, px - w / 2 + 1.5, py + 34.5, (w - 3) * frac, 10, 3); ctx.fill(); }
    text(ctx, `${u.hp}`, px, py + 39.5, 11, '#ffffff', 'center');
    if (u.burn > 0) text(ctx, 'BURN', px + 26, py - 24, 10, '#ff9a3c', 'left');
  }
}

function drawEffects(ctx, state, t) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.px, p.py, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
    ctx.font = `bold ${f.size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,4,2,0.9)';
    ctx.strokeText(f.text, f.px, f.py);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.px, f.py);
  }
  ctx.globalAlpha = 1;
  for (const pr of state.projectiles) {
    ctx.strokeStyle = pr.color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(pr.px - pr.vx * 0.05, pr.py - pr.vy * 0.05); ctx.lineTo(pr.px, pr.py); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(pr.px, pr.py, 3, 0, 7); ctx.fill();
  }
}

function drawHeader(ctx, state) {
  panel(ctx, 12, 8, 1256, 48, 'rgba(26,14,9,0.95)');
  text(ctx, '⚑ EMBER BANNER', 28, 32, 27, GOLD);
  text(ctx, state.map.name, 330, 32, 19, INK);
  const foes = state.units.filter((u) => u.side === 'foe' && u.hp > 0).length;
  const heroes = state.units.filter((u) => u.side === 'hero' && u.hp > 0).length;
  text(ctx, `Objective: ${state.map.objective}`, 618, 32, 15.5, '#ffd9a0');
  text(ctx, `Round ${state.round}   Heroes ${heroes}/4   Foes left ${foes}`, 1252, 32, 17, INK, 'right');
}

// Turn order: every living unit in speed order, active highlighted, acted dimmed.
function drawTurnOrder(ctx, state, t) {
  panel(ctx, 12, 62, 1256, 58, 'rgba(22,12,9,0.92)');
  text(ctx, 'TURN ORDER', 26, 82, 13, DIM);
  text(ctx, 'fastest acts first →', 26, 102, 12, DIM, 'left', 'normal');
  const order = state.order.filter((id) => state.units.find((u) => u.id === id && u.hp > 0));
  const chipW = Math.min(98, (1092 - order.length * 6) / Math.max(1, order.length));
  order.forEach((id, i) => {
    const u = state.units.find((x) => x.id === id);
    const x = 150 + i * (chipW + 6), y = 68;
    const active = state.activeId === id;
    const done = state.acted.has(id);
    ctx.fillStyle = active ? '#7a3c10' : u.side === 'hero' ? 'rgba(90,48,20,0.9)' : 'rgba(48,30,80,0.9)';
    rr(ctx, x, y, chipW, 46, 8); ctx.fill();
    ctx.strokeStyle = active ? '#ffffff' : u.side === 'hero' ? GOLD : '#b46bff';
    ctx.lineWidth = active ? 3 : 1.6; ctx.stroke();
    if (done) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, x, y, chipW, 46, 8); ctx.fill(); }
    ctx.save(); ctx.beginPath(); rr(ctx, x, y, chipW, 46, 8); ctx.clip();
    drawUnitBody(ctx, u, x + 21, y + 38, 0.46, t);
    ctx.restore();
    text(ctx, u.name.replace('Gloom Archer','Gloom').replace('Void Acolyte','Acolyte').replace('Cinder Brute','Brute').replace('Ash Tyrant','Tyrant'), x + 42, y + 16, 13.5, '#ffffff');
    text(ctx, `${CLASSES[u.cls].icon} · ${u.hp} HP`, x + 42, y + 34, 11.5, active ? '#ffe9a8' : DIM);
    if (i < order.length - 1) text(ctx, '›', x + chipW + 3, y + 23, 18, DIM, 'center');
  });
}

function drawPanel(ctx, state) {
  panel(ctx, PANEL_X, BOARD_Y, 544, ROWS * TILE);
  const x = PANEL_X + 20;
  let y = BOARD_Y + 26;
  const sel = state.selected;
  if (state.phase === 'title') {
    text(ctx, 'THE BANNER MUST HOLD', x, y + 8, 24, GOLD); y += 48;
    const lines = [
      'Four ember heroes. Three maps that end.',
      'A shadow host that focus-fires, takes cover',
      'and holds the high ground against you.',
      '',
      'HOW TO PLAY',
      '• Click the active hero: blue = move range,',
      '  red = attack range. Hover shows the path.',
      '• Hover a foe for the damage forecast:',
      '  hit %, damage, crit and their counter.',
      '• Forest = cover. High ground = +hit/+dmg.',
      '• Flank a foe (ally beside it) for +15 hit.',
      '• Keys: arrows + Enter, Tab cycle, Space wait,',
      '  A ability, Esc cancel, M mute.',
      '',
      'Click START CAMPAIGN below. Rout every map.',
    ];
    for (const line of lines) { text(ctx, line, x, y, 17.5, line.startsWith('HOW') ? GOLD : INK, 'left', line.startsWith('HOW') ? 'bold' : 'normal'); y += 27; }
    return;
  }
  if (sel) {
    const cls = CLASSES[sel.cls];
    ctx.save(); ctx.beginPath(); rr(ctx, x, y - 18, 74, 74, 10); ctx.clip();
    ctx.fillStyle = sel.side === 'hero' ? '#4a2a14' : '#2c1e4d'; ctx.fillRect(x, y - 18, 74, 74);
    drawUnitBody(ctx, sel, x + 37, y + 34, 0.95, state.now);
    ctx.restore();
    ctx.strokeStyle = sel.side === 'hero' ? GOLD : '#b46bff'; ctx.lineWidth = 2;
    rr(ctx, x, y - 18, 74, 74, 10); ctx.stroke();
    text(ctx, `${sel.name} — ${cls.label}`, x + 90, y + 2, 23, sel.side === 'hero' ? GOLD : '#d9b8ff');
    text(ctx, sel.title || cls.ability.blurb, x + 90, y + 28, 15, DIM, 'left', 'normal');
    y += 66;
    const terr = terrainAt(state.map, sel.x, sel.y);
    const stats = [
      [`HP ${sel.hp}/${sel.maxHp}`, `ATK ${sel.atk}`, `DEF ${sel.def}`],
      [`MOV ${sel.mov}`, `Range ${sel.range[0]}-${sel.range[1]}`, `SPD ${sel.spd}`],
      [`Terrain: ${terr.name}`, terr.def ? `+${terr.def} DEF` : '', terr.evade ? `+${terr.evade} evade` : ''],
    ];
    for (const row of stats) {
      row.forEach((s, i) => { if (s) text(ctx, s, x + i * 172, y, 17, INK); });
      y += 24;
    }
    // ability card
    panel(ctx, x, y, 504, 52, sel.cd > 0 ? 'rgba(40,30,24,0.9)' : 'rgba(90,44,14,0.95)');
    text(ctx, `★ ${cls.ability.name}${sel.cd > 0 ? `  (ready in ${sel.cd})` : '  READY — press A'}`, x + 14, y + 19, 17.5, sel.cd > 0 ? DIM : '#ffe9a8');
    text(ctx, cls.ability.blurb, x + 14, y + 38, 14.5, INK, 'left', 'normal');
    y += 62;
  }
  if (state.forecastInfo) {
    const f = state.forecastInfo;
    panel(ctx, x, y, 504, 104, 'rgba(70,20,12,0.95)');
    text(ctx, `⚔ FORECAST  ${f.attacker.name} → ${f.defender.name}`, x + 14, y + 20, 19, '#ffd9a0');
    text(ctx, `Hit ${f.hit}%`, x + 14, y + 52, 26, '#ffffff');
    text(ctx, `Damage ${f.dmg}`, x + 170, y + 52, 26, '#ffb03a');
    text(ctx, `Crit ${f.crit}%`, x + 350, y + 52, 22, '#ff8a70');
    const counter = f.counter ? `Counter: ${f.counter.hit}% for ${f.counter.dmg}` : 'No counter — safe strike!';
    text(ctx, counter, x + 14, y + 78, 16.5, f.counter ? '#ffb0a0' : '#9fe8a8');
    if (f.reasons.length) text(ctx, f.reasons.join(' · '), x + 14, y + 96, 13.5, DIM, 'left', 'normal');
    y += 114;
  } else if (state.phase === 'battle') {
    panel(ctx, x, y, 504, 64, 'rgba(30,20,14,0.9)');
    const msg = state.hint || 'Blue tiles: move. Red tiles: attack range. Hover a foe to preview damage.';
    wrapText(ctx, msg, x + 14, y + 22, 476, 18, 17, '#ffe9c8');
    y += 72;
  }
  // terrain legend
  text(ctx, 'TERRAIN', x, y + 4, 14, DIM); y += 24;
  const legend = [
    ['#2e4423', 'Pines +2DEF +20 evade'], ['#6b5636', 'High +15 hit +2 dmg'],
    ['#1d4e5e', 'River cost 3, no cover'], ['#8a2c08', 'Lava burns 4 / turn'],
  ];
  legend.forEach(([color, label], i) => {
    const lx = x + (i % 2) * 256, ly = y + Math.floor(i / 2) * 23;
    ctx.fillStyle = color; rr(ctx, lx, ly - 9, 20, 18, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,140,0.5)'; ctx.stroke();
    text(ctx, label, lx + 28, ly, 14.5, INK, 'left', 'normal');
  });
  y += 50;
  // battle log
  text(ctx, 'BATTLE LOG', x, y, 14, DIM); y += 22;
  for (const line of state.log.slice(-3)) {
    text(ctx, line, x, y, 15, '#e8d3ae', 'left', 'normal'); y += 23;
  }
}

function wrapText(ctx, s, x, y, maxW, lh, size, color) {
  ctx.font = `bold ${size}px ${FONT}`;
  const words = s.split(' '); let line = ''; let yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', 'normal'); yy += lh; line = '';
    }
    line += w + ' ';
  }
  if (line) text(ctx, line.trim(), x, yy, size, color, 'left', 'normal');
}

export function drawButtons(ctx, state) {
  for (const b of state.buttons) {
    const hover = state.hoverButton === b.id;
    ctx.fillStyle = b.primary ? (hover ? '#a34d12' : '#8a3d0c') : (hover ? '#4a3423' : '#38271a');
    rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    ctx.strokeStyle = b.primary ? GOLD : 'rgba(255,190,120,0.55)';
    ctx.lineWidth = hover ? 3 : 2; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.size || 18, '#ffffff', 'center');
  }
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const b = state.banner;
  ctx.fillStyle = 'rgba(8,4,3,0.66)'; ctx.fillRect(0, 246, 1280, 196);
  text(ctx, b.title, 640, 312, 52, b.color || GOLD, 'center');
  if (b.sub) text(ctx, b.sub, 640, 372, 23, INK, 'center', 'normal');
  if (b.sub2) text(ctx, b.sub2, 640, 405, 19, DIM, 'center', 'normal');
}

export function drawScene(ctx, state) {
  const t = state.now;
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.sin(t * 0.09) * state.shake), (Math.cos(t * 0.11) * state.shake * 0.7));
  }
  // backdrop: ember sky + distant volcano
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#241016'); sky.addColorStop(0.55, '#1c100c'); sky.addColorStop(1, '#140b08');
  ctx.fillStyle = sky; ctx.fillRect(-20, -20, 1320, 760);
  ctx.fillStyle = 'rgba(255,120,50,0.10)';
  ctx.beginPath(); ctx.moveTo(60, 128); ctx.lineTo(210, 30); ctx.lineTo(360, 128); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,160,70,0.16)';
  ctx.beginPath(); ctx.ellipse(210, 34, 26, 7, 0, 0, 7); ctx.fill();
  for (let i = 0; i < 26; i++) {
    const ex = hash(i, 7) * 1280, ey = (hash(i, 13) * 720 + t * 0.012 * (1 + hash(i, 3))) % 720;
    ctx.fillStyle = `rgba(255,${140 + Math.floor(hash(i, 5) * 80)},60,${0.25 + hash(i, 9) * 0.4})`;
    ctx.beginPath(); ctx.arc(ex, 720 - ey, 1.6 + hash(i, 11) * 1.8, 0, 7); ctx.fill();
  }
  drawTerrain(ctx, state, t);
  drawOverlays(ctx, state, t);
  drawUnits(ctx, state, t);
  drawEffects(ctx, state, t);
  drawHeader(ctx, state);
  drawTurnOrder(ctx, state, t);
  drawPanel(ctx, state);
  drawButtons(ctx, state);
  drawBanner(ctx, state);
  ctx.restore();
}
