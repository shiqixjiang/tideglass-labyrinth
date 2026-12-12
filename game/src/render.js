// Drawing the Tideglass Labyrinth: sea-glass walls, a brass-helmeted
// cartographer, patrol crabs, and the sidebar where the chart fills in as
// you walk. Everything is canvas shapes — no images, no fonts to load.

import { LEVELS } from './levels.js';
import { cellNoise } from './rng.js';

export const VIEW = { w: 1280, h: 800 };
const PANEL = { x: 24, y: 24, w: 868, h: 752 };
const SIDE = { x: 912, y: 24, w: 344, h: 752 };

const INK = '#eaf6f2';
const DIM = '#9fc4bd';
const GOLD = '#ffd696';
const CORAL = '#ff7a59';

export const SIDEBAR_BUTTONS = [
  { id: 'echo', label: 'ECHO  [Space]', x: SIDE.x + 18, y: 706, w: 148, h: 40 },
  { id: 'restart', label: 'RESTART  [R]', x: SIDE.x + 178, y: 706, w: 148, h: 40 },
  { id: 'pause', label: 'PAUSE  [P]', x: SIDE.x + 18, y: 656, w: 148, h: 40 },
  { id: 'sound', label: 'SOUND  [M]', x: SIDE.x + 178, y: 656, w: 148, h: 40 },
];

export function mazeGeometry(maze) {
  // A header strip above the maze holds the chart name and the compass, so
  // neither ever covers a corridor, a key, or the EXIT label.
  const headerH = 54;
  const cell = Math.min((PANEL.w - 36) / maze.cols, (PANEL.h - headerH - 28) / maze.rows);
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return {
    cell,
    x: PANEL.x + (PANEL.w - w) / 2,
    y: PANEL.y + headerH + (PANEL.h - headerH - h) / 2,
    w,
    h,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, x, y, w, h, fill = 'rgba(7, 42, 56, 0.88)') {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 231, 210, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 16, color = INK, align = 'left', weight = 600, font = 'sans', spacing = 0 } = {}) {
  const family = font === 'serif' ? 'Georgia, "Times New Roman", serif' : '"Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** The deep-water backdrop shared by every screen. */
function drawBackdrop(ctx, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0a3d52');
  grad.addColorStop(0.55, '#072c3e');
  grad.addColorStop(1, '#041c29');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Slow caustic light blobs.
  for (let i = 0; i < 7; i++) {
    const bx = (cellNoise(i, 3, 11) * VIEW.w + Math.sin(t * 0.07 + i * 1.7) * 40 + VIEW.w) % VIEW.w;
    const by = cellNoise(i, 8, 12) * VIEW.h + Math.cos(t * 0.05 + i) * 26;
    const r = 130 + cellNoise(i, 5, 13) * 190;
    const glow = ctx.createRadialGradient(bx, by, 0, bx, by, r);
    glow.addColorStop(0, 'rgba(64, 190, 190, 0.13)');
    glow.addColorStop(1, 'rgba(64, 190, 190, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(bx - r, by - r, r * 2, r * 2);
  }
  // Rising bubbles.
  ctx.fillStyle = 'rgba(190, 240, 235, 0.35)';
  for (let i = 0; i < 46; i++) {
    const speed = 9 + cellNoise(i, 1, 21) * 20;
    const bx = cellNoise(i, 2, 22) * VIEW.w + Math.sin(t * 0.9 + i) * 5;
    const by = VIEW.h - ((cellNoise(i, 4, 23) * VIEW.h + t * speed) % (VIEW.h + 30));
    const r = 1.2 + cellNoise(i, 6, 24) * 2.6;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloor(ctx, state, geo) {
  const { maze } = state;
  const pal = maze.level.palette;
  const { cell } = geo;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = geo.x + x * cell;
      const py = geo.y + y * cell;
      const seen = state.explored.has(y * maze.cols + x);
      ctx.fillStyle = seen ? '#155263' : pal.floor;
      if ((x + y) % 2 === 0) ctx.fillStyle = seen ? '#185a6b' : shade(pal.floor, 12);
      ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
      if (seen) {
        // The charted trail: a warm ink dot where boots have been.
        ctx.fillStyle = 'rgba(255, 214, 150, 0.34)';
        ctx.beginPath();
        ctx.arc(px + cell / 2, py + cell / 2, Math.max(2, cell * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
      // Sparse seabed dressing, fixed per cell so it never shimmers.
      const n = cellNoise(x, y, 31);
      if (n > 0.93) drawStarfish(ctx, px + cell * 0.78, py + cell * 0.24, cell * 0.13, 'rgba(255, 150, 120, 0.55)');
      else if (n < 0.05) drawShell(ctx, px + cell * 0.22, py + cell * 0.8, cell * 0.12);
      if (state.deadEndsMarked.has(y * maze.cols + x)) {
        ctx.strokeStyle = 'rgba(255, 214, 150, 0.5)';
        ctx.lineWidth = Math.max(1.6, cell * 0.045);
        const r = cell * 0.16;
        const cx = px + cell / 2;
        const cy = py + cell / 2;
        ctx.beginPath();
        ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
        ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
        ctx.stroke();
      }
    }
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt);
  const g = clamp(((n >> 8) & 255) + amt);
  const b = clamp((n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

function drawStarfish(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawShell(ctx, cx, cy, r) {
  ctx.strokeStyle = 'rgba(255, 230, 200, 0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * (1 - i * 0.28), Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
  }
}

function drawWalls(ctx, state, geo) {
  const { maze } = state;
  const pal = maze.level.palette;
  const { cell } = geo;
  const thick = Math.max(5, cell * 0.2);
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const w = maze.walls[y * maze.cols + x];
      const px = geo.x + x * cell;
      const py = geo.y + y * cell;
      if (w & 1) segments.push([px, py, px + cell, py]);
      if (w & 8) segments.push([px, py, px, py + cell]);
      if (x === maze.cols - 1 && (w & 2)) segments.push([px + cell, py, px + cell, py + cell]);
      if (y === maze.rows - 1 && (w & 4)) segments.push([px, py + cell, px + cell, py + cell]);
    }
  }
  ctx.lineCap = 'round';
  // Dark under-stroke, sea-glass body, then a pale top edge for the glassy read.
  const passes = [
    { width: thick + 4, color: pal.wallDark, dy: 0 },
    { width: thick, color: pal.wall, dy: 0 },
    { width: Math.max(2, thick * 0.34), color: 'rgba(230, 255, 248, 0.5)', dy: -thick * 0.2 },
  ];
  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1 + pass.dy);
      ctx.lineTo(x2, y2 + pass.dy);
    }
    ctx.stroke();
  }
  // Barnacle posts where walls meet.
  ctx.fillStyle = shade(pal.wall, 26);
  for (let gy = 0; gy <= maze.rows; gy++) {
    for (let gx = 0; gx <= maze.cols; gx++) {
      if (cellNoise(gx, gy, 41) < 0.55) continue;
      ctx.beginPath();
      ctx.arc(geo.x + gx * cell, geo.y + gy * cell, thick * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function cellCenter(geo, x, y) {
  return { cx: geo.x + (x + 0.5) * geo.cell, cy: geo.y + (y + 0.5) * geo.cell };
}

function drawExitGate(ctx, state, geo, t) {
  const { maze } = state;
  const { cx, cy } = cellCenter(geo, maze.exit.x, maze.exit.y);
  const cell = geo.cell;
  const open = state.keysHeld >= maze.keys.length;
  const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
  const glowR = cell * (open ? 1.5 : 1.05) * pulse;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
  glow.addColorStop(0, open ? 'rgba(255, 214, 130, 0.55)' : 'rgba(255, 122, 89, 0.4)');
  glow.addColorStop(1, 'rgba(255, 122, 89, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - glowR, cy - glowR, glowR * 2, glowR * 2);

  const w = cell * 0.78;
  const h = cell * 0.92;
  const x = cx - w / 2;
  const y = cy - h / 2;
  // Arch frame.
  roundRect(ctx, x, y, w, h, w * 0.48);
  ctx.fillStyle = open ? '#ffe9b8' : '#274b5c';
  ctx.fill();
  ctx.lineWidth = Math.max(3, cell * 0.09);
  ctx.strokeStyle = CORAL;
  ctx.stroke();
  if (open) {
    // Light spilling out, with rising motes.
    roundRect(ctx, x + w * 0.14, y + h * 0.12, w * 0.72, h * 0.8, w * 0.36);
    ctx.fillStyle = '#fff6d8';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 170, 80, 0.8)';
    for (let i = 0; i < 6; i++) {
      const my = y + h * (0.85 - ((t * 0.35 + i / 6) % 0.75));
      const mx = cx + Math.sin(t * 2 + i * 2.4) * w * 0.22;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.6, cell * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Barred door with a brass lock plate.
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.85)';
    ctx.lineWidth = Math.max(2.4, cell * 0.07);
    for (const fx of [0.3, 0.5, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(x + w * fx, y + h * 0.14);
      ctx.lineTo(x + w * fx, y + h * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    ctx.arc(cx, cy + h * 0.06, cell * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3d10';
    ctx.beginPath();
    ctx.arc(cx, cy + h * 0.03, cell * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - cell * 0.028, cy + h * 0.05, cell * 0.056, cell * 0.11);
  }
  text(ctx, 'EXIT', cx, y - Math.max(11, cell * 0.3), {
    size: Math.max(12, cell * 0.34), color: open ? GOLD : '#ffb59d', align: 'center', weight: 800, spacing: 2,
  });
}

export function drawKeyShape(ctx, cx, cy, r, angle = -0.6) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = '#e8b84b';
  ctx.fillStyle = '#e8b84b';
  ctx.lineWidth = r * 0.34;
  ctx.beginPath();
  ctx.arc(-r * 0.55, 0, r * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, 0);
  ctx.lineTo(r * 1.05, 0);
  ctx.stroke();
  ctx.fillRect(r * 0.62, 0, r * 0.3, r * 0.52);
  ctx.fillRect(r * 0.95, 0, r * 0.28, r * 0.72);
  ctx.restore();
}

function drawPickups(ctx, state, geo, t) {
  const { maze } = state;
  const cell = geo.cell;
  for (const pearl of maze.pearls) {
    if (pearl.taken) continue;
    const { cx, cy } = cellCenter(geo, pearl.x, pearl.y);
    const bob = Math.sin(t * 2.4 + pearl.x * 1.3 + pearl.y) * cell * 0.04;
    const r = cell * 0.17;
    const glow = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, r * 2.6);
    glow.addColorStop(0, 'rgba(255, 220, 235, 0.5)');
    glow.addColorStop(1, 'rgba(255, 220, 235, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - r * 2.6, cy + bob - r * 2.6, r * 5.2, r * 5.2);
    const body = ctx.createRadialGradient(cx - r * 0.35, cy + bob - r * 0.4, r * 0.1, cx, cy + bob, r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.55, '#ffd9e8');
    body.addColorStop(1, '#d98bb4');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const key of maze.keys) {
    if (key.taken) continue;
    const { cx, cy } = cellCenter(geo, key.x, key.y);
    const bob = Math.sin(t * 2 + key.x) * cell * 0.05;
    const glow = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, cell * 0.62);
    glow.addColorStop(0, 'rgba(255, 205, 90, 0.5)');
    glow.addColorStop(1, 'rgba(255, 205, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cell * 0.62, cy + bob - cell * 0.62, cell * 1.24, cell * 1.24);
    drawKeyShape(ctx, cx, cy + bob, cell * 0.3, -0.6 + Math.sin(t * 1.6 + key.y) * 0.16);
  }
  const portalColors = ['#4dd8ff', '#c792ff', '#7dffb0'];
  maze.portals.forEach((portal, i) => {
    for (const end of [portal.a, portal.b]) {
      const { cx, cy } = cellCenter(geo, end.x, end.y);
      const color = portalColors[i % portalColors.length];
      for (let ring = 0; ring < 3; ring++) {
        const r = cell * (0.16 + ring * 0.11);
        const start = t * (2.2 - ring * 0.5) + ring * 1.1;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.9 - ring * 0.24;
        ctx.lineWidth = Math.max(2.2, cell * 0.055);
        ctx.beginPath();
        ctx.arc(cx, cy, r, start, start + Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#eafcff';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, cell * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function drawEchoPath(ctx, state, geo, t) {
  if (!state.echoPath || state.echoUntil <= state.elapsed) return;
  const fade = Math.min(1, (state.echoUntil - state.elapsed) / 0.6);
  state.echoPath.forEach((cellPos, i) => {
    if (i === 0) return;
    const { cx, cy } = cellCenter(geo, cellPos.x, cellPos.y);
    const wave = 0.55 + 0.45 * Math.sin(t * 6 - i * 0.55);
    ctx.fillStyle = `rgba(127, 231, 210, ${(0.75 * fade * wave).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2.4, geo.cell * 0.1 * wave + 1.5), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawCrab(ctx, crab, geo, t) {
  const cx = geo.x + (crab.px + 0.5) * geo.cell;
  const cy = geo.y + (crab.py + 0.5) * geo.cell;
  const s = geo.cell;
  const facing = crab.dir.dx !== 0 ? crab.dir.dx : 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(facing, 1);
  // Legs, scuttling.
  ctx.strokeStyle = '#c94f38';
  ctx.lineWidth = Math.max(2, s * 0.055);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const wiggle = Math.sin(t * 14 + i * 2.1 + crab.seed) * s * 0.05;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.16, s * 0.08 + i * s * 0.05);
      ctx.lineTo(side * s * 0.36, s * 0.2 + i * s * 0.07 + wiggle);
      ctx.stroke();
    }
  }
  // Claws.
  for (const side of [-1, 1]) {
    const snap = Math.sin(t * 5 + crab.seed + (side > 0 ? 0 : 2)) * 0.16;
    ctx.fillStyle = '#e85d3f';
    ctx.beginPath();
    ctx.arc(side * s * 0.34, -s * 0.16, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d3a47';
    ctx.beginPath();
    ctx.moveTo(side * s * 0.34, -s * 0.16);
    ctx.arc(side * s * 0.34, -s * 0.16, s * 0.15, -0.5 + snap, 0.5 + snap);
    ctx.closePath();
    ctx.fill();
  }
  // Shell.
  const shell = ctx.createRadialGradient(-s * 0.08, -s * 0.12, s * 0.05, 0, 0, s * 0.34);
  shell.addColorStop(0, '#ff9a76');
  shell.addColorStop(1, '#d94f30');
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.32, s * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 35, 18, 0.55)';
  ctx.lineWidth = Math.max(1.4, s * 0.035);
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.02, s * 0.2, s * 0.14, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  // Eye stalks.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#c94f38';
    ctx.lineWidth = Math.max(1.8, s * 0.045);
    ctx.beginPath();
    ctx.moveTo(side * s * 0.1, -s * 0.18);
    ctx.lineTo(side * s * 0.13, -s * 0.32);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(side * s * 0.13, -s * 0.34, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14202a';
    ctx.beginPath();
    ctx.arc(side * s * 0.15, -s * 0.34, s * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, state, geo, t) {
  const p = state.player;
  const cx = geo.x + (p.px + 0.5) * geo.cell;
  const cy = geo.y + (p.py + 0.5) * geo.cell;
  const s = geo.cell;
  const moving = p.moving;
  const bob = moving ? Math.abs(Math.sin(t * 13)) * s * 0.045 : Math.sin(t * 2.2) * s * 0.02;
  if (state.invulnerableUntil > state.elapsed && Math.floor(t * 12) % 2 === 0) ctx.globalAlpha = 0.45;

  // Lantern glow.
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 1.35);
  glow.addColorStop(0, 'rgba(255, 226, 160, 0.34)');
  glow.addColorStop(1, 'rgba(255, 226, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - s * 1.35, cy - s * 1.35, s * 2.7, s * 2.7);
  // Shadow.
  ctx.fillStyle = 'rgba(2, 18, 26, 0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.34, s * 0.27, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Scarf trailing behind the direction of travel.
  const backX = -p.face.dx;
  const backY = -p.face.dy;
  ctx.strokeStyle = CORAL;
  ctx.lineWidth = s * 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.1 - bob);
  ctx.quadraticCurveTo(
    cx + backX * s * 0.34 + Math.sin(t * 7) * s * 0.05,
    cy + backY * s * 0.34 + s * 0.16,
    cx + backX * s * 0.55 + Math.sin(t * 7 + 1.2) * s * 0.09,
    cy + backY * s * 0.55 + s * 0.24 + Math.cos(t * 6) * s * 0.04,
  );
  ctx.stroke();
  // Boots.
  ctx.fillStyle = '#7a4a21';
  const stepPhase = moving ? Math.sin(t * 13) * s * 0.11 : 0;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * s * 0.13, cy + s * 0.34 + (side > 0 ? stepPhase : -stepPhase) * 0.4, s * 0.1, s * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Suit body.
  ctx.fillStyle = '#e8dcc0';
  roundRect(ctx, cx - s * 0.2, cy + s * 0.02 - bob, s * 0.4, s * 0.34, s * 0.14);
  ctx.fill();
  ctx.fillStyle = '#b98a3e';
  ctx.fillRect(cx - s * 0.2, cy + s * 0.24 - bob, s * 0.4, s * 0.07);
  // Brass diving helmet.
  const helm = ctx.createRadialGradient(cx - s * 0.12, cy - s * 0.3, s * 0.06, cx, cy - s * 0.14, s * 0.36);
  helm.addColorStop(0, '#ffe1a0');
  helm.addColorStop(0.55, '#e0aa4e');
  helm.addColorStop(1, '#9c6d24');
  ctx.fillStyle = helm;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.14 - bob, s * 0.33, 0, Math.PI * 2);
  ctx.fill();
  // Glass visor, shifted toward the facing direction.
  const vx = cx + p.face.dx * s * 0.07;
  const vy = cy - s * 0.13 - bob + p.face.dy * s * 0.04;
  const glass = ctx.createRadialGradient(vx - s * 0.07, vy - s * 0.08, s * 0.03, vx, vy, s * 0.22);
  glass.addColorStop(0, '#bfeef2');
  glass.addColorStop(0.5, '#2c7d8f');
  glass.addColorStop(1, '#123f52');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.arc(vx, vy, s * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(2.4, s * 0.06);
  ctx.strokeStyle = '#8a5f1e';
  ctx.stroke();
  // Eyes behind the glass.
  ctx.fillStyle = '#10222c';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(vx + side * s * 0.075 + p.face.dx * s * 0.03, vy - s * 0.015, Math.max(1.8, s * 0.038), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(16, 34, 44, 0.85)';
  ctx.lineWidth = Math.max(1.6, s * 0.035);
  ctx.beginPath();
  ctx.arc(vx + p.face.dx * s * 0.03, vy + s * 0.045, s * 0.07, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // Helmet bolts and lamp.
  ctx.fillStyle = '#8a5f1e';
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * s * 0.3, cy - s * 0.14 - bob + Math.sin(ang) * s * 0.3, Math.max(1.6, s * 0.032), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.5 - bob, Math.max(2.4, s * 0.06), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, state, geo) {
  for (const part of state.particles) {
    const cx = geo.x + (part.x + 0.5) * geo.cell;
    const cy = geo.y + (part.y + 0.5) * geo.cell;
    const alpha = Math.max(0, 1 - part.age / part.life);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = part.color;
    ctx.beginPath();
    ctx.arc(cx, cy, part.r * geo.cell, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMinimap(ctx, state, x, y, w, h) {
  const { maze } = state;
  panelBox(ctx, x, y, w, h, 'rgba(5, 30, 42, 0.92)');
  const charted = Math.round((state.explored.size / (maze.cols * maze.rows)) * 100);
  text(ctx, 'CHART', x + 16, y + 22, { size: 14, color: GOLD, weight: 800, spacing: 3 });
  text(ctx, `${charted}% charted`, x + w - 16, y + 22, { size: 14, color: DIM, align: 'right' });
  const mapX = x + 14;
  const mapY = y + 40;
  const mapW = w - 28;
  const mapH = h - 56;
  const cw = mapW / maze.cols;
  const ch = mapH / maze.rows;
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const seen = state.explored.has(cy * maze.cols + cx);
      ctx.fillStyle = seen ? '#2b8a94' : 'rgba(70, 110, 120, 0.16)';
      ctx.fillRect(mapX + cx * cw + 0.5, mapY + cy * ch + 0.5, cw - 1, ch - 1);
    }
  }
  // Exit and unclaimed keys mark the chart once their cell is charted.
  const exitSeen = state.explored.has(maze.exit.y * maze.cols + maze.exit.x);
  ctx.fillStyle = exitSeen ? CORAL : 'rgba(255, 122, 89, 0.45)';
  ctx.fillRect(mapX + maze.exit.x * cw - 1, mapY + maze.exit.y * ch - 1, cw + 2, ch + 2);
  ctx.fillStyle = GOLD;
  for (const key of maze.keys) {
    if (key.taken || !state.explored.has(key.y * maze.cols + key.x)) continue;
    ctx.beginPath();
    ctx.arc(mapX + (key.x + 0.5) * cw, mapY + (key.y + 0.5) * ch, Math.max(2.4, cw * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }
  // The cartographer, a white pin with a gold ring.
  const px = mapX + (state.player.px + 0.5) * cw;
  const py = mapY + (state.player.py + 0.5) * ch;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(4.5, cw * 0.55), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.6, cw * 0.32), 0, Math.PI * 2);
  ctx.fill();
}

function statBlock(ctx, label, value, x, y, w, color = INK) {
  panelBox(ctx, x, y, w, 58, 'rgba(8, 48, 64, 0.85)');
  text(ctx, label, x + w / 2, y + 17, { size: 11.5, color: DIM, align: 'center', weight: 800, spacing: 2 });
  text(ctx, value, x + w / 2, y + 40, { size: 23, color, align: 'center', weight: 800 });
}

function drawSidebar(ctx, state, t) {
  const { maze } = state;
  const level = LEVELS[state.levelIndex];
  panelBox(ctx, SIDE.x, SIDE.y, SIDE.w, SIDE.h);
  const cx = SIDE.x + SIDE.w / 2;
  text(ctx, 'TIDEGLASS', cx, SIDE.y + 34, { size: 31, color: GOLD, align: 'center', weight: 700, font: 'serif', spacing: 4 });
  text(ctx, 'L A B Y R I N T H', cx, SIDE.y + 62, { size: 14, color: DIM, align: 'center', weight: 700 });
  text(ctx, `CHART ${state.levelIndex + 1} OF ${LEVELS.length} — ${level.name.toUpperCase()}`, cx, SIDE.y + 92, {
    size: 13.5, color: INK, align: 'center', weight: 800, spacing: 1,
  });

  // The two clocks: elapsed time, and the tide coming back.
  statBlock(ctx, 'TIME', formatTime(state.elapsed), SIDE.x + 18, SIDE.y + 112, 148);
  const tideLeft = Math.max(0, level.tideSeconds - state.elapsed);
  statBlock(ctx, 'TIDE RETURNS', formatTime(tideLeft), SIDE.x + 178, SIDE.y + 112, 148, tideLeft < 25 ? '#ff9d8a' : INK);
  const tideFrac = Math.max(0, Math.min(1, tideLeft / level.tideSeconds));
  roundRect(ctx, SIDE.x + 18, SIDE.y + 178, SIDE.w - 36, 12, 6);
  ctx.fillStyle = 'rgba(90, 140, 150, 0.3)';
  ctx.fill();
  if (tideFrac > 0) {
    roundRect(ctx, SIDE.x + 18, SIDE.y + 178, (SIDE.w - 36) * tideFrac, 12, 6);
    const tideGrad = ctx.createLinearGradient(SIDE.x, 0, SIDE.x + SIDE.w, 0);
    tideGrad.addColorStop(0, tideLeft < 25 ? '#ff7a59' : '#2bb3a3');
    tideGrad.addColorStop(1, tideLeft < 25 ? '#ffb59d' : '#7fe7d2');
    ctx.fillStyle = tideGrad;
    ctx.fill();
  }

  statBlock(ctx, 'STEPS', String(state.steps), SIDE.x + 18, SIDE.y + 202, 148);
  statBlock(ctx, 'SCORE', String(state.score), SIDE.x + 178, SIDE.y + 202, 148, GOLD);

  // Keys, pearls, echo charges.
  const rowY = SIDE.y + 282;
  text(ctx, 'BRASS KEYS', SIDE.x + 18, rowY, { size: 12, color: DIM, weight: 800, spacing: 2 });
  for (let i = 0; i < maze.keys.length; i++) {
    ctx.globalAlpha = i < state.keysHeld ? 1 : 0.28;
    drawKeyShape(ctx, SIDE.x + 128 + i * 44, rowY, 13, -0.5);
    ctx.globalAlpha = 1;
  }
  text(ctx, `${state.keysHeld}/${maze.keys.length}`, SIDE.x + SIDE.w - 18, rowY, { size: 16, color: GOLD, align: 'right', weight: 800 });

  const pearlY = rowY + 34;
  text(ctx, 'TIDE PEARLS', SIDE.x + 18, pearlY, { size: 12, color: DIM, weight: 800, spacing: 2 });
  const pearlBody = ctx.createRadialGradient(SIDE.x + 122, pearlY - 4, 1, SIDE.x + 126, pearlY, 9);
  pearlBody.addColorStop(0, '#ffffff');
  pearlBody.addColorStop(1, '#d98bb4');
  ctx.fillStyle = pearlBody;
  ctx.beginPath();
  ctx.arc(SIDE.x + 126, pearlY, 8.5, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, `${state.pearlsHeld}/${maze.pearls.length}`, SIDE.x + SIDE.w - 18, pearlY, { size: 16, color: '#ffd9e8', align: 'right', weight: 800 });

  const echoY = pearlY + 34;
  text(ctx, 'ECHO PULSES', SIDE.x + 18, echoY, { size: 12, color: DIM, weight: 800, spacing: 2 });
  for (let i = 0; i < level.echoCharges; i++) {
    ctx.strokeStyle = i < state.echoLeft ? '#7fe7d2' : 'rgba(127, 231, 210, 0.25)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(SIDE.x + 142 + i * 26, echoY, 8, -0.7, Math.PI * 1.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(SIDE.x + 142 + i * 26, echoY, 3.6, -0.7, Math.PI * 1.15);
    ctx.stroke();
  }
  text(ctx, String(state.echoLeft), SIDE.x + SIDE.w - 18, echoY, { size: 16, color: '#7fe7d2', align: 'right', weight: 800 });

  // Objective line: always says the next thing worth finding.
  const missing = maze.keys.length - state.keysHeld;
  const objective = missing > 0
    ? `Find ${missing} brass key${missing > 1 ? 's' : ''} to open the EXIT`
    : 'Gate open — reach the EXIT!';
  panelBox(ctx, SIDE.x + 18, echoY + 24, SIDE.w - 36, 44, missing > 0 ? 'rgba(64, 48, 18, 0.75)' : 'rgba(20, 74, 52, 0.8)');
  text(ctx, objective, cx, echoY + 46, { size: 15.5, color: missing > 0 ? GOLD : '#a9f0c2', align: 'center', weight: 700 });

  drawMinimap(ctx, state, SIDE.x + 18, echoY + 82, SIDE.w - 36, 196);

  for (const btn of SIDEBAR_BUTTONS) {
    const label = btn.id === 'sound' && state.muted ? 'MUTED  [M]' : btn.label;
    const hot = btn.id === 'echo' && state.echoLeft > 0;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fillStyle = hot ? 'rgba(23, 96, 104, 0.95)' : 'rgba(10, 54, 72, 0.9)';
    ctx.fill();
    ctx.strokeStyle = hot ? 'rgba(127, 231, 210, 0.75)' : 'rgba(159, 196, 189, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, { size: 13.5, color: INK, align: 'center', weight: 800, spacing: 1 });
  }
  void t;
}

function drawToast(ctx, state) {
  if (!state.toast || state.toastUntil <= state.elapsed) return;
  const fade = Math.min(1, (state.toastUntil - state.elapsed) / 0.4);
  ctx.globalAlpha = fade;
  const w = Math.max(300, state.toast.length * 10.5 + 60);
  const x = PANEL.x + (PANEL.w - w) / 2;
  panelBox(ctx, x, PANEL.y + PANEL.h - 60, w, 46, 'rgba(6, 34, 48, 0.92)');
  text(ctx, state.toast, PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 36, { size: 18, color: GOLD, align: 'center', weight: 700 });
  ctx.globalAlpha = 1;
}

function drawCompass(ctx, state, geo, t) {
  // A small brass compass in the maze corner, needle on the exit gate.
  const cx = PANEL.x + PANEL.w - 46;
  const cy = PANEL.y + 30;
  const { cx: ex, cy: ey } = cellCenter(geo, state.maze.exit.x, state.maze.exit.y);
  const px = geo.x + (state.player.px + 0.5) * geo.cell;
  const py = geo.y + (state.player.py + 0.5) * geo.cell;
  const ang = Math.atan2(ey - py, ex - px);
  ctx.fillStyle = 'rgba(6, 34, 48, 0.88)';
  ctx.beginPath();
  ctx.arc(cx, cy, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, 'N', cx, cy - 17, { size: 11, color: DIM, align: 'center', weight: 800 });
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang + Math.sin(t * 2.6) * 0.05);
  ctx.fillStyle = CORAL;
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9fc4bd';
  ctx.beginPath();
  ctx.moveTo(-15, 0); ctx.lineTo(-5, -4); ctx.lineTo(-5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
}

export function titleButtons() {
  const buttons = [{ id: 'start', x: 490, y: 300, w: 300, h: 58 }];
  LEVELS.forEach((level, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    buttons.push({ id: `level-${i}`, x: 196 + col * 228, y: 478 + row * 108, w: 208, h: 92 });
  });
  return buttons;
}

export function overlayButtons(screen) {
  if (screen === 'won') {
    return [
      { id: 'next', x: 440, y: 560, w: 190, h: 52 },
      { id: 'replay', x: 650, y: 560, w: 190, h: 52 },
      { id: 'title', x: 545, y: 626, w: 190, h: 46 },
    ];
  }
  if (screen === 'lost') {
    return [
      { id: 'retry', x: 440, y: 520, w: 190, h: 52 },
      { id: 'title', x: 650, y: 520, w: 190, h: 52 },
    ];
  }
  return [
    { id: 'resume', x: 440, y: 430, w: 190, h: 52 },
    { id: 'restart', x: 650, y: 430, w: 190, h: 52 },
    { id: 'title', x: 545, y: 496, w: 190, h: 46 },
  ];
}

function bigButton(ctx, btn, label, primary = false) {
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
  const grad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  if (primary) {
    grad.addColorStop(0, '#e8b84b');
    grad.addColorStop(1, '#c78f2a');
  } else {
    grad.addColorStop(0, 'rgba(23, 96, 116, 0.95)');
    grad.addColorStop(1, 'rgba(12, 62, 82, 0.95)');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = primary ? '#ffe1a0' : 'rgba(127, 231, 210, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, {
    size: 19, color: primary ? '#3d2a08' : INK, align: 'center', weight: 800, spacing: 1,
  });
}

function drawStars(ctx, cx, cy, earned, r = 17) {
  for (let i = 0; i < 3; i++) {
    drawStarfish(ctx, cx + (i - 1) * r * 2.5, cy, r, i < earned ? '#ffd696' : 'rgba(159, 196, 189, 0.3)');
  }
}

function drawTitle(ctx, state, t) {
  drawBackdrop(ctx, t);
  // A dim chart behind the title, so the first screen already shows a maze.
  if (state.previewMaze) {
    const preview = { ...state, maze: state.previewMaze, explored: state.previewExplored, deadEndsMarked: new Set() };
    const geo = { cell: 34, x: (VIEW.w - 34 * state.previewMaze.cols) / 2, y: 96, w: 34 * state.previewMaze.cols, h: 34 * state.previewMaze.rows };
    ctx.globalAlpha = 0.34;
    drawFloor(ctx, preview, geo);
    drawWalls(ctx, preview, geo);
    ctx.globalAlpha = 1;
  }
  text(ctx, 'TIDEGLASS', VIEW.w / 2, 118, { size: 84, color: GOLD, align: 'center', weight: 700, font: 'serif', spacing: 10 });
  text(ctx, 'L A B Y R I N T H', VIEW.w / 2, 172, { size: 30, color: INK, align: 'center', weight: 700 });
  text(ctx, 'Chart the drowned maze, steal its brass keys, and reach the EXIT before the tide returns.', VIEW.w / 2, 216, {
    size: 19, color: DIM, align: 'center', weight: 600,
  });
  text(ctx, 'Arrows / WASD or click a corridor to walk  ·  Space = echo pulse shows the way  ·  R restart  ·  P pause', VIEW.w / 2, 248, {
    size: 15.5, color: '#7fe7d2', align: 'center', weight: 600,
  });

  const buttons = titleButtons();
  const nextChart = Math.min(state.unlocked, LEVELS.length - 1);
  bigButton(ctx, buttons[0], state.unlocked > 0 ? `CONTINUE — CHART ${nextChart + 1}` : 'START CHARTING', true);

  text(ctx, 'CHOOSE A CHART', VIEW.w / 2, 448, { size: 14, color: DIM, align: 'center', weight: 800, spacing: 3 });
  LEVELS.forEach((level, i) => {
    const btn = buttons[i + 1];
    const locked = i > state.unlocked;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = locked ? 'rgba(10, 40, 54, 0.72)' : 'rgba(12, 62, 82, 0.92)';
    ctx.fill();
    ctx.strokeStyle = locked ? 'rgba(120, 150, 155, 0.3)' : level.palette.glow;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, `${i + 1}. ${level.name}`, btn.x + btn.w / 2, btn.y + 26, {
      size: 16.5, color: locked ? DIM : INK, align: 'center', weight: 800,
    });
    if (locked) {
      text(ctx, 'LOCKED', btn.x + btn.w / 2, btn.y + 58, { size: 13, color: DIM, align: 'center', weight: 800, spacing: 2 });
    } else {
      drawStars(ctx, btn.x + btn.w / 2, btn.y + 56, state.stars[i] || 0, 11);
      const best = state.bestTimes[i];
      text(ctx, best ? `best ${formatTime(best)}` : `${level.cols}×${level.rows} · ${level.keys} key${level.keys > 1 ? 's' : ''}`, btn.x + btn.w / 2, btn.y + 80, {
        size: 12.5, color: DIM, align: 'center',
      });
    }
  });
  text(ctx, 'Pearls buy time. Crabs steal it. Whirlpools fold the chart. Every corridor you walk fills the map.', VIEW.w / 2, 738, {
    size: 15.5, color: DIM, align: 'center',
  });
}

function drawOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(3, 22, 32, 0.68)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const level = LEVELS[state.levelIndex];
  if (state.screen === 'paused') {
    panelBox(ctx, 390, 250, 500, 330);
    text(ctx, 'PAUSED', VIEW.w / 2, 320, { size: 44, color: GOLD, align: 'center', weight: 700, font: 'serif', spacing: 4 });
    text(ctx, `${level.name} — ${formatTime(state.elapsed)} · ${state.steps} steps`, VIEW.w / 2, 372, { size: 17, color: DIM, align: 'center' });
    const [resume, restart, title] = overlayButtons('paused');
    bigButton(ctx, resume, 'RESUME  [P]', true);
    bigButton(ctx, restart, 'RESTART  [R]');
    bigButton(ctx, title, 'CHARTS');
    return;
  }
  if (state.screen === 'lost') {
    panelBox(ctx, 360, 210, 560, 400);
    text(ctx, 'THE TIDE TOOK THE CHART', VIEW.w / 2, 278, { size: 34, color: '#ff9d8a', align: 'center', weight: 700, font: 'serif' });
    text(ctx, `${level.name} flooded at ${formatTime(state.elapsed)} with ${state.steps} steps walked.`, VIEW.w / 2, 332, { size: 17, color: INK, align: 'center' });
    text(ctx, `Keys ${state.keysHeld}/${state.maze.keys.length} · Pearls ${state.pearlsHeld}/${state.maze.pearls.length} · Score ${state.score}`, VIEW.w / 2, 368, {
      size: 17, color: DIM, align: 'center',
    });
    text(ctx, 'Tip: an echo pulse (Space) always points at the next key — or the gate.', VIEW.w / 2, 420, { size: 15.5, color: '#7fe7d2', align: 'center' });
    const [retry, title] = overlayButtons('lost');
    bigButton(ctx, retry, 'TRY AGAIN  [R]', true);
    bigButton(ctx, title, 'CHARTS');
    return;
  }
  if (state.screen === 'won') {
    const r = state.result;
    panelBox(ctx, 340, 150, 600, 550);
    text(ctx, state.levelIndex === LEVELS.length - 1 ? 'EVERY CHART COMPLETE!' : 'CHART COMPLETE!', VIEW.w / 2, 214, {
      size: 40, color: GOLD, align: 'center', weight: 700, font: 'serif', spacing: 2,
    });
    text(ctx, level.name, VIEW.w / 2, 256, { size: 19, color: DIM, align: 'center', weight: 700 });
    drawStars(ctx, VIEW.w / 2, 308, r.stars, 24);
    const rows = [
      ['Time', formatTime(state.elapsed)],
      ['Steps', `${state.steps}  (par ${r.parSteps})`],
      ['Pearls', `${state.pearlsHeld}/${state.maze.pearls.length}`],
      ['Tide to spare', formatTime(r.tideLeft)],
      ['Chart filled', `${r.charted}%`],
      ['Score', String(state.score)],
    ];
    rows.forEach(([label, value], i) => {
      const y = 362 + i * 32;
      text(ctx, label, 480, y, { size: 17, color: DIM, weight: 700 });
      text(ctx, value, 800, y, { size: 17, color: i === rows.length - 1 ? GOLD : INK, align: 'right', weight: 800 });
    });
    const [next, replay, title] = overlayButtons('won');
    bigButton(ctx, next, state.levelIndex === LEVELS.length - 1 ? 'CHARTS' : 'NEXT CHART', true);
    bigButton(ctx, replay, 'REPLAY  [R]');
    bigButton(ctx, title, 'CHARTS');
  }
}

/** Draw one frame. `t` is wall-clock seconds for ambient animation. */
export function drawGame(ctx, state, t) {
  if (state.screen === 'title') {
    drawTitle(ctx, state, t);
    return;
  }
  drawBackdrop(ctx, t);
  panelBox(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 'rgba(5, 34, 48, 0.92)');
  const geo = mazeGeometry(state.maze);
  ctx.save();
  if (state.shakeUntil > state.elapsed) {
    const mag = 5 * Math.min(1, state.shakeUntil - state.elapsed);
    ctx.translate(Math.sin(t * 70) * mag, Math.cos(t * 83) * mag);
  }
  drawFloor(ctx, state, geo);
  drawEchoPath(ctx, state, geo, t);
  drawPickups(ctx, state, geo, t);
  drawExitGate(ctx, state, geo, t);
  for (const crab of state.crabs) drawCrab(ctx, crab, geo, t);
  drawPlayer(ctx, state, geo, t);
  drawWalls(ctx, state, geo);
  drawParticles(ctx, state, geo);
  ctx.restore();
  text(ctx, `CHART ${state.levelIndex + 1} — ${LEVELS[state.levelIndex].name.toUpperCase()}`, PANEL.x + 26, PANEL.y + 30, {
    size: 19, color: GOLD, weight: 700, font: 'serif', spacing: 2,
  });
  text(ctx, 'EXIT gate', PANEL.x + PANEL.w - 86, PANEL.y + 30, { size: 13, color: DIM, align: 'right', weight: 700 });
  drawCompass(ctx, state, geo, t);
  drawSidebar(ctx, state, t);
  drawToast(ctx, state);
  if (state.screen !== 'playing') drawOverlay(ctx, state);
}
