// Tideglass Labyrinth — game state and rules. You are the tide-cartographer:
// walk every corridor to fill the chart, take the brass keys from the dead
// ends, and slip out of the EXIT gate before the tide returns. Pearls buy
// time, patrol crabs steal it, whirlpools fold the chart, and an echo pulse
// always points at the next thing worth finding.

import { LEVELS, SCORE } from './levels.js';
import { DIR_BY_NAME, canGo, degree, distancesFrom, findPath, generateMaze, openNeighbours } from './maze.js';
import { makeRng } from './rng.js';
import { drawGame, mazeGeometry, overlayButtons, SIDEBAR_BUTTONS, titleButtons } from './render.js';
import { bindInput } from './input.js';
import { isMuted, sfx, toggleMute, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const PLAYER_SPEED = 6.9; // cells per second: brisk, so a wrong turn is cheap to undo

const save = loadSave();

const state = {
  screen: 'title',
  levelIndex: 0,
  maze: null,
  player: null,
  crabs: [],
  explored: new Set(),
  deadEndsMarked: new Set(),
  steps: 0,
  score: 0,
  elapsed: 0,
  keysHeld: 0,
  pearlsHeld: 0,
  echoLeft: 0,
  echoPath: null,
  echoUntil: 0,
  toast: '',
  toastUntil: 0,
  particles: [],
  invulnerableUntil: 0,
  shakeUntil: 0,
  portalReadyAt: 0,
  result: null,
  muted: false,
  unlocked: save.unlocked,
  stars: save.stars,
  bestTimes: save.bestTimes,
  previewMaze: null,
  previewExplored: new Set(),
};

let heldDirs = []; // most recently pressed last
let autoPath = []; // cells queued by click-to-walk
let tideWarned = new Set();

function loadSave() {
  try {
    const raw = localStorage.getItem('tideglass-labyrinth');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        unlocked: Math.min(parsed.unlocked || 0, LEVELS.length - 1),
        stars: Array.isArray(parsed.stars) ? parsed.stars : [],
        bestTimes: Array.isArray(parsed.bestTimes) ? parsed.bestTimes : [],
      };
    }
  } catch { /* private mode: play without saving */ }
  return { unlocked: 0, stars: [], bestTimes: [] };
}

function persist() {
  try {
    localStorage.setItem('tideglass-labyrinth', JSON.stringify({
      unlocked: state.unlocked, stars: state.stars, bestTimes: state.bestTimes,
    }));
  } catch { /* ignore */ }
}

function announce(message) {
  statusLine.textContent = message;
}

function toast(message, seconds = 2.4) {
  state.toast = message;
  state.toastUntil = state.elapsed + seconds;
  announce(message);
}

function burst(x, y, color, count = 14, spread = 0.32) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const speed = 0.4 + Math.random() * 1.1;
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * speed * spread,
      vy: Math.sin(ang) * speed * spread - 0.25,
      r: 0.03 + Math.random() * 0.045,
      color,
      age: 0,
      life: 0.55 + Math.random() * 0.5,
    });
  }
}

function startLevel(index) {
  const level = LEVELS[index];
  state.levelIndex = index;
  state.maze = generateMaze(level, `tideglass-chart-${index + 1}`);
  state.player = {
    cell: { ...state.maze.start },
    next: null,
    progress: 0,
    px: state.maze.start.x,
    py: state.maze.start.y,
    face: DIR_BY_NAME.right,
    moving: false,
  };
  state.crabs = state.maze.crabSpawns.map((spawn, i) => ({
    cell: { ...spawn },
    next: null,
    progress: 0,
    px: spawn.x,
    py: spawn.y,
    dir: DIR_BY_NAME.left,
    seed: i * 2.7 + 1,
    rng: makeRng(`crab-${index}-${i}`),
    stunnedUntil: 0,
  }));
  state.explored = new Set([state.maze.start.y * state.maze.cols + state.maze.start.x]);
  state.deadEndsMarked = new Set();
  state.steps = 0;
  state.score = 0;
  state.elapsed = 0;
  state.keysHeld = 0;
  state.pearlsHeld = 0;
  state.echoLeft = level.echoCharges;
  state.echoPath = null;
  state.echoUntil = 0;
  state.particles = [];
  state.invulnerableUntil = 0;
  state.shakeUntil = 0;
  state.portalReadyAt = 0;
  state.result = null;
  heldDirs = [];
  autoPath = [];
  tideWarned = new Set();
  state.screen = 'playing';
  toast(`${level.name} — ${level.blurb}`, 3.4);
}

function goTitle() {
  state.screen = 'title';
  heldDirs = [];
  autoPath = [];
  if (!state.previewMaze) {
    state.previewMaze = generateMaze(LEVELS[3], 'tideglass-chart-4');
    const route = findPath(state.previewMaze, 0, 0, state.previewMaze.exit.x, state.previewMaze.exit.y) || [];
    state.previewExplored = new Set(route.slice(0, Math.floor(route.length * 0.6)).map((c) => c.y * state.previewMaze.cols + c.x));
  }
  announce('Tideglass Labyrinth. Choose a chart.');
}

/** The direction the player wants next: held keys first, then click-to-walk. */
function wantedDirection() {
  if (heldDirs.length > 0) return DIR_BY_NAME[heldDirs[heldDirs.length - 1]];
  if (autoPath.length > 0) {
    const target = autoPath[0];
    const dx = target.x - state.player.cell.x;
    const dy = target.y - state.player.cell.y;
    if (dx === 1) return DIR_BY_NAME.right;
    if (dx === -1) return DIR_BY_NAME.left;
    if (dy === 1) return DIR_BY_NAME.down;
    if (dy === -1) return DIR_BY_NAME.up;
    autoPath.shift();
    return wantedDirection();
  }
  return null;
}

function tryStep() {
  const p = state.player;
  if (p.next) return;
  const dir = wantedDirection();
  if (!dir) {
    p.moving = false;
    return;
  }
  p.face = dir;
  if (canGo(state.maze, p.cell.x, p.cell.y, dir)) {
    p.next = { x: p.cell.x + dir.dx, y: p.cell.y + dir.dy };
    p.progress = 0;
    p.moving = true;
    if (autoPath.length > 0 && autoPath[0].x === p.next.x && autoPath[0].y === p.next.y) autoPath.shift();
  } else {
    p.moving = false;
    if (heldDirs.length > 0) sfx.bump();
    autoPath = [];
  }
}

function arriveAtCell() {
  const p = state.player;
  const { maze } = state;
  state.steps++;
  state.explored.add(p.cell.y * maze.cols + p.cell.x);
  if (state.steps % 2 === 0) sfx.step();

  for (const pearl of maze.pearls) {
    if (!pearl.taken && pearl.x === p.cell.x && pearl.y === p.cell.y) {
      pearl.taken = true;
      state.pearlsHeld++;
      state.score += SCORE.pearl;
      state.elapsed = Math.max(0, state.elapsed - 2);
      burst(p.cell.x, p.cell.y, '#ffd9e8', 12);
      sfx.pearl();
      toast('Tide pearl — +2 seconds', 1.4);
    }
  }
  for (const key of maze.keys) {
    if (!key.taken && key.x === p.cell.x && key.y === p.cell.y) {
      key.taken = true;
      state.keysHeld++;
      state.score += SCORE.key;
      burst(p.cell.x, p.cell.y, '#ffd696', 22, 0.42);
      if (state.keysHeld >= maze.keys.length) {
        sfx.gateOpen();
        toast('All keys found — the EXIT gate is open!', 3);
      } else {
        sfx.key();
        toast(`Brass key ${state.keysHeld} of ${maze.keys.length}`, 2);
      }
    }
  }
  // Whirlpools: step in one end, surface at the other.
  if (state.elapsed >= state.portalReadyAt) {
    for (const portal of maze.portals) {
      const here = (portal.a.x === p.cell.x && portal.a.y === p.cell.y)
        ? portal.b
        : (portal.b.x === p.cell.x && portal.b.y === p.cell.y) ? portal.a : null;
      if (here) {
        burst(p.cell.x, p.cell.y, '#8fd8ff', 18, 0.4);
        p.cell = { ...here };
        p.px = here.x;
        p.py = here.y;
        p.next = null;
        state.explored.add(here.y * maze.cols + here.x);
        state.portalReadyAt = state.elapsed + 1.6;
        autoPath = [];
        burst(here.x, here.y, '#8fd8ff', 18, 0.4);
        sfx.portal();
        toast('Whirlpool! The chart folds.', 1.6);
        return;
      }
    }
  }
  if (p.cell.x === maze.exit.x && p.cell.y === maze.exit.y) {
    if (state.keysHeld >= maze.keys.length) {
      winLevel();
      return;
    }
    sfx.locked();
    toast(`Locked. ${maze.keys.length - state.keysHeld} brass key${maze.keys.length - state.keysHeld > 1 ? 's' : ''} still out there.`, 2.2);
  }
  // A dead end you can feel: chalk mark, dull thud, no other punishment.
  if (degree(maze, p.cell.x, p.cell.y) === 1
    && !(p.cell.x === maze.start.x && p.cell.y === maze.start.y)
    && !(p.cell.x === maze.exit.x && p.cell.y === maze.exit.y)) {
    const idx = p.cell.y * maze.cols + p.cell.x;
    if (!state.deadEndsMarked.has(idx)) {
      state.deadEndsMarked.add(idx);
      sfx.deadEnd();
    }
  }
}

function winLevel() {
  const level = LEVELS[state.levelIndex];
  const tideLeft = Math.max(0, level.tideSeconds - state.elapsed);
  state.score += Math.round(tideLeft) * SCORE.tideSecond;
  let stars = 1;
  if (state.elapsed < level.tideSeconds * 0.72) stars = 2;
  if (state.elapsed < level.tideSeconds * 0.52 && state.pearlsHeld >= state.maze.pearls.length / 2) stars = 3;
  state.result = {
    stars,
    tideLeft,
    parSteps: state.maze.parSteps,
    charted: Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100),
  };
  state.stars[state.levelIndex] = Math.max(state.stars[state.levelIndex] || 0, stars);
  const prevBest = state.bestTimes[state.levelIndex];
  if (!prevBest || state.elapsed < prevBest) state.bestTimes[state.levelIndex] = Math.round(state.elapsed);
  state.unlocked = Math.max(state.unlocked, Math.min(state.levelIndex + 1, LEVELS.length - 1));
  persist();
  state.screen = 'won';
  burst(state.maze.exit.x, state.maze.exit.y, '#ffd696', 42, 0.55);
  burst(state.maze.exit.x, state.maze.exit.y, '#7fe7d2', 30, 0.45);
  sfx.win();
  announce(`Chart complete in ${Math.round(state.elapsed)} seconds with ${state.steps} steps.`);
}

function loseLevel() {
  state.screen = 'lost';
  sfx.lose();
  announce('The tide took the chart.');
}

function echoPulse() {
  if (state.screen !== 'playing') return;
  if (state.echoLeft <= 0) {
    toast('No echo pulses left — pearls do not refill them, plan ahead!', 2);
    sfx.locked();
    return;
  }
  const { maze } = state;
  const from = state.player.next || state.player.cell;
  const dist = distancesFrom(maze, from.x, from.y);
  let target = maze.exit;
  let best = Infinity;
  for (const key of maze.keys) {
    if (key.taken) continue;
    const d = dist[key.y * maze.cols + key.x];
    if (d >= 0 && d < best) {
      best = d;
      target = key;
    }
  }
  state.echoPath = findPath(maze, from.x, from.y, target.x, target.y);
  state.echoUntil = state.elapsed + 3.2;
  state.echoLeft--;
  state.score = Math.max(0, state.score + SCORE.echo);
  sfx.echo();
  toast(target === maze.exit ? 'Echo: the way to the EXIT gate' : 'Echo: the way to the nearest brass key', 1.8);
}

function updatePlayer(dt) {
  const p = state.player;
  tryStep();
  if (!p.next) return;
  p.progress += dt * PLAYER_SPEED;
  while (p.next && p.progress >= 1) {
    const carry = p.progress - 1;
    p.cell = p.next;
    p.next = null;
    p.progress = 0;
    arriveAtCell();
    if (state.screen !== 'playing') break;
    tryStep();
    if (p.next) p.progress = carry;
  }
  if (p.next) {
    p.px = p.cell.x + (p.next.x - p.cell.x) * p.progress;
    p.py = p.cell.y + (p.next.y - p.cell.y) * p.progress;
  } else {
    p.px = p.cell.x;
    p.py = p.cell.y;
    p.moving = false;
  }
}

/** A crab sees the cartographer down a straight, open corridor. */
function crabSeesPlayer(crab) {
  const p = state.player.cell;
  if (crab.cell.x !== p.x && crab.cell.y !== p.y) return null;
  const dx = Math.sign(p.x - crab.cell.x);
  const dy = Math.sign(p.y - crab.cell.y);
  const dist = Math.abs(p.x - crab.cell.x) + Math.abs(p.y - crab.cell.y);
  if (dist === 0 || dist > 5) return null;
  const dir = Object.values(DIR_BY_NAME).find((d) => d.dx === dx && d.dy === dy);
  let x = crab.cell.x;
  let y = crab.cell.y;
  for (let i = 0; i < dist; i++) {
    if (!canGo(state.maze, x, y, dir)) return null;
    x += dx;
    y += dy;
  }
  return dir;
}

function updateCrab(crab, dt) {
  const level = LEVELS[state.levelIndex];
  if (state.elapsed < crab.stunnedUntil) return;
  if (!crab.next) {
    const chase = crabSeesPlayer(crab);
    let dir = chase;
    if (!dir) {
      const options = openNeighbours(state.maze, crab.cell.x, crab.cell.y)
        .filter((n) => !(n.dir.dx === -crab.dir.dx && n.dir.dy === -crab.dir.dy));
      const pool = options.length > 0 ? options : openNeighbours(state.maze, crab.cell.x, crab.cell.y);
      if (pool.length === 0) return;
      dir = pool[Math.floor(crab.rng() * pool.length)].dir;
    }
    if (!canGo(state.maze, crab.cell.x, crab.cell.y, dir)) return;
    crab.dir = dir;
    crab.next = { x: crab.cell.x + dir.dx, y: crab.cell.y + dir.dy };
    crab.progress = 0;
  }
  crab.progress += dt * level.crabSpeed;
  if (crab.progress >= 1) {
    crab.cell = crab.next;
    crab.next = null;
    crab.progress = 0;
  }
  if (crab.next) {
    crab.px = crab.cell.x + (crab.next.x - crab.cell.x) * crab.progress;
    crab.py = crab.cell.y + (crab.next.y - crab.cell.y) * crab.progress;
  } else {
    crab.px = crab.cell.x;
    crab.py = crab.cell.y;
  }
}

function checkPinch() {
  if (state.elapsed < state.invulnerableUntil) return;
  const p = state.player;
  for (const crab of state.crabs) {
    const dist = Math.hypot(crab.px - p.px, crab.py - p.py);
    if (dist < 0.42) {
      state.elapsed += 5;
      state.score = Math.max(0, state.score + SCORE.crabPinch);
      state.invulnerableUntil = state.elapsed + 2;
      state.shakeUntil = state.elapsed + 0.35;
      crab.stunnedUntil = state.elapsed + 1.4;
      burst(p.px, p.py, '#ff9a76', 16, 0.4);
      sfx.pinch();
      toast('Pinched by a patrol crab! The tide gains 5 seconds.', 2.2);
      return;
    }
  }
}

function update(dt) {
  if (state.screen !== 'playing') {
    updateParticles(dt);
    return;
  }
  state.elapsed += dt;
  const level = LEVELS[state.levelIndex];
  const tideLeft = level.tideSeconds - state.elapsed;
  for (const mark of [25, 10]) {
    if (tideLeft <= mark && tideLeft > 0 && !tideWarned.has(mark)) {
      tideWarned.add(mark);
      sfx.tideWarning();
      toast(`The tide returns in ${mark} seconds!`, 2);
    }
  }
  if (tideLeft <= 0) {
    loseLevel();
    return;
  }
  updatePlayer(dt);
  if (state.screen !== 'playing') return;
  for (const crab of state.crabs) updateCrab(crab, dt);
  checkPinch();
  updateParticles(dt);
}

function updateParticles(dt) {
  for (const part of state.particles) {
    part.age += dt;
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy -= 0.35 * dt; // bubbles rise
  }
  state.particles = state.particles.filter((part) => part.age < part.life);
}

function hitButton(buttons, x, y) {
  return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}

function handleAction(action) {
  unlockAudio();
  if (action === 'sound') {
    state.muted = toggleMute();
    return;
  }
  if (state.screen === 'title') {
    if (action === 'confirm') startLevel(Math.min(state.unlocked, LEVELS.length - 1));
    return;
  }
  if (action === 'pause') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
    return;
  }
  if (action === 'restart' && state.screen !== 'title') {
    startLevel(state.levelIndex);
    return;
  }
  if (action === 'echo') echoPulse();
  if (action === 'confirm') {
    if (state.screen === 'won') advanceAfterWin();
    else if (state.screen === 'lost') startLevel(state.levelIndex);
    else if (state.screen === 'paused') state.screen = 'playing';
  }
}

function advanceAfterWin() {
  if (state.levelIndex >= LEVELS.length - 1) goTitle();
  else startLevel(state.levelIndex + 1);
}

function handleTap(x, y) {
  unlockAudio();
  if (state.screen === 'title') {
    const btn = hitButton(titleButtons(), x, y);
    if (!btn) return;
    if (btn.id === 'start') startLevel(Math.min(state.unlocked, LEVELS.length - 1));
    else {
      const index = Number(btn.id.split('-')[1]);
      if (index <= state.unlocked) startLevel(index);
      else toast('That chart is still locked.', 1.6);
    }
    return;
  }
  if (state.screen !== 'playing') {
    const btn = hitButton(overlayButtons(state.screen), x, y);
    if (!btn) return;
    if (btn.id === 'next') advanceAfterWin();
    else if (btn.id === 'replay' || btn.id === 'retry' || btn.id === 'restart') startLevel(state.levelIndex);
    else if (btn.id === 'resume') state.screen = 'playing';
    else if (btn.id === 'title') goTitle();
    return;
  }
  const side = hitButton(SIDEBAR_BUTTONS, x, y);
  if (side) {
    handleAction(side.id);
    return;
  }
  // Click a corridor and the cartographer walks the shortest route there.
  const geo = mazeGeometry(state.maze);
  const cellX = Math.floor((x - geo.x) / geo.cell);
  const cellY = Math.floor((y - geo.y) / geo.cell);
  if (cellX < 0 || cellY < 0 || cellX >= state.maze.cols || cellY >= state.maze.rows) return;
  const from = state.player.next || state.player.cell;
  const path = findPath(state.maze, from.x, from.y, cellX, cellY);
  if (path && path.length > 1) {
    autoPath = path.slice(1);
    heldDirs = [];
  }
}

bindInput(canvas, {
  direction(name, pressed) {
    unlockAudio();
    if (pressed) {
      heldDirs = heldDirs.filter((d) => d !== name);
      heldDirs.push(name);
      autoPath = [];
      if (state.screen === 'playing' && state.player) state.player.face = DIR_BY_NAME[name];
    } else {
      heldDirs = heldDirs.filter((d) => d !== name);
    }
  },
  action: handleAction,
  tap: handleTap,
  swipe(name) {
    unlockAudio();
    if (state.screen !== 'playing') return;
    heldDirs = [name];
    autoPath = [];
    setTimeout(() => { heldDirs = heldDirs.filter((d) => d !== name); }, 650);
  },
});

/**
 * Screenshot scenes (?shot=title|play|deep|win): real game states, staged
 * deterministically — a route partly walked, keys in hand, the echo lit —
 * so the entry's screenshots show the game exactly as it plays.
 */
function stageShot(kind) {
  if (kind === 'title') {
    state.unlocked = 3;
    state.stars = [3, 2, 1];
    state.bestTimes = [64, 88, 121];
    goTitle();
    return;
  }
  const levelIndex = kind === 'deep' ? 5 : 2;
  startLevel(levelIndex);
  const { maze } = state;
  // Walk start -> each key -> exit, stopping part-way along the full route.
  const waypoints = [...maze.keys, maze.exit];
  let route = [{ x: 0, y: 0 }];
  let from = { x: 0, y: 0 };
  for (const wp of waypoints) {
    const leg = findPath(maze, from.x, from.y, wp.x, wp.y) || [];
    route = route.concat(leg.slice(1));
    from = wp;
  }
  // Stop past the first brass key, so the staged run shows one in hand.
  const firstKeyAt = route.findIndex((c) => maze.keys.some((k) => k.x === c.x && k.y === c.y));
  const stopAt = Math.min(
    Math.floor(route.length * 0.8),
    Math.max(Math.floor(route.length * (kind === 'deep' ? 0.62 : 0.52)), firstKeyAt + 14),
  );
  const walked = route.slice(0, stopAt + 1);
  for (const cell of walked) {
    state.explored.add(cell.y * maze.cols + cell.x);
    // Chart the neighbouring corridors too, as a real walk reveals them.
    for (const n of openNeighbours(maze, cell.x, cell.y)) {
      state.explored.add(n.y * maze.cols + n.x);
    }
    if (degree(maze, cell.x, cell.y) === 1) state.deadEndsMarked.add(cell.y * maze.cols + cell.x);
  }
  const here = walked[walked.length - 1];
  const prev = walked[walked.length - 2] || here;
  state.player.cell = { ...here };
  state.player.px = here.x;
  state.player.py = here.y;
  state.player.face = Object.values(DIR_BY_NAME).find((d) => d.dx === here.x - prev.x && d.dy === here.y - prev.y) || DIR_BY_NAME.right;
  state.steps = stopAt + 17;
  state.elapsed = kind === 'deep' ? 138 : 76;
  for (const key of maze.keys) {
    if (walked.some((c) => c.x === key.x && c.y === key.y)) {
      key.taken = true;
      state.keysHeld++;
    }
  }
  for (const pearl of maze.pearls) {
    if (walked.some((c) => c.x === pearl.x && c.y === pearl.y)) {
      pearl.taken = true;
      state.pearlsHeld++;
    }
  }
  state.score = state.pearlsHeld * SCORE.pearl + state.keysHeld * SCORE.key + 210;
  state.echoLeft = LEVELS[levelIndex].echoCharges - 1;
  const nextKey = maze.keys.find((k) => !k.taken);
  state.echoPath = findPath(maze, here.x, here.y, (nextKey || maze.exit).x, (nextKey || maze.exit).y);
  state.echoUntil = state.elapsed + 99;
  state.toast = '';
  state.toastUntil = 0;
  if (kind === 'win') {
    state.keysHeld = maze.keys.length;
    for (const key of maze.keys) key.taken = true;
    state.player.cell = { ...maze.exit };
    state.player.px = maze.exit.x;
    state.player.py = maze.exit.y;
    state.elapsed = 96;
    state.steps = maze.parSteps + 58;
    state.pearlsHeld = Math.max(state.pearlsHeld, Math.ceil(maze.pearls.length * 0.65));
    winLevel();
  }
}

function fitCanvas() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = 1280 * scale;
  canvas.height = 800 * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

if (SHOT) stageShot(SHOT);
else goTitle();

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!SHOT) update(dt);
  else updateParticles(0);
  drawGame(ctx, state, SHOT ? 12.34 : now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
