// Maze growing and route-finding. A chart is a grid of cells; each cell
// carries a wall bitmask (N=1, E=2, S=4, W=8). The maze is carved with an
// iterative depth-first walk, then "braided": a share of dead-end walls is
// knocked through so later charts loop back on themselves and a wrong turn
// is a detour rather than a full retreat.

import { makeRng, pick, randInt, shuffle } from './rng.js';

export const DIRS = [
  { name: 'up', dx: 0, dy: -1, bit: 1, opposite: 4 },
  { name: 'right', dx: 1, dy: 0, bit: 2, opposite: 8 },
  { name: 'down', dx: 0, dy: 1, bit: 4, opposite: 1 },
  { name: 'left', dx: -1, dy: 0, bit: 8, opposite: 2 },
];
export const DIR_BY_NAME = Object.fromEntries(DIRS.map((d) => [d.name, d]));

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

/** Can the cartographer step from (x, y) in direction dir? */
export function canGo(maze, x, y, dir) {
  if (!inBounds(maze, x + dir.dx, y + dir.dy)) return false;
  return (maze.walls[cellIndex(maze, x, y)] & dir.bit) === 0;
}

/** Open neighbours of a cell, as {x, y, dir} records. */
export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    if (canGo(maze, x, y, dir)) out.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return out;
}

/** How many ways out of a cell (1 means dead end). */
export function degree(maze, x, y) {
  return openNeighbours(maze, x, y).length;
}

/** Breadth-first distances from a cell; -1 where unreachable. */
export function distancesFrom(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[cellIndex(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const n of openNeighbours(maze, x, y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (dist[i] === -1) {
        dist[i] = dist[cellIndex(maze, x, y)] + 1;
        queue.push([n.x, n.y]);
      }
    }
  }
  return dist;
}

/** Shortest route from (sx, sy) to (tx, ty) as a list of cells, or null. */
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [[sx, sy]];
  prev[cellIndex(maze, sx, sy)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const n of openNeighbours(maze, x, y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (prev[i] === -2) {
        prev[i] = cellIndex(maze, x, y);
        queue.push([n.x, n.y]);
      }
    }
  }
  const target = cellIndex(maze, tx, ty);
  if (prev[target] === -2) return null;
  const path = [];
  for (let i = target; i !== -1; i = prev[i]) {
    path.push({ x: i % maze.cols, y: Math.floor(i / maze.cols) });
  }
  return path.reverse();
}

/**
 * Grow one chart for a level definition. Placement rules keep the run fair:
 * the exit gate sits at the farthest cell from the start, brass keys hide in
 * distant dead ends spread apart from each other, pearls reward detours,
 * whirlpool pairs land far apart, and crabs spawn away from the start.
 */
export function generateMaze(level, seedText) {
  const rng = makeRng(seedText);
  const { cols, rows } = level;
  const walls = new Uint8Array(cols * rows).fill(15);
  const maze = { cols, rows, walls, level };

  // Carve: iterative depth-first walk from the top-left cell.
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  visited[0] = 1;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS.filter(
      (d) => inBounds(maze, x + d.dx, y + d.dy) && !visited[cellIndex(maze, x + d.dx, y + d.dy)],
    );
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = pick(rng, options);
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    walls[cellIndex(maze, x, y)] &= ~dir.bit;
    walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push([nx, ny]);
  }

  // Braid: knock through some dead-end walls so the chart loops.
  const deadEnds = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (degree(maze, x, y) === 1) deadEnds.push([x, y]);
    }
  }
  shuffle(rng, deadEnds);
  const braidCount = Math.floor(deadEnds.length * level.braid);
  for (let i = 0; i < braidCount; i++) {
    const [x, y] = deadEnds[i];
    const closed = DIRS.filter(
      (d) => inBounds(maze, x + d.dx, y + d.dy) && (walls[cellIndex(maze, x, y)] & d.bit) !== 0,
    );
    if (closed.length === 0) continue;
    const dir = pick(rng, closed);
    walls[cellIndex(maze, x, y)] &= ~dir.bit;
    walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
  }

  const start = { x: 0, y: 0 };
  const fromStart = distancesFrom(maze, start.x, start.y);

  // Exit: the farthest cell by corridor distance, preferring a dead end.
  let exit = { x: cols - 1, y: rows - 1 };
  let bestScore = -1;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = fromStart[cellIndex(maze, x, y)];
      const score = d + (degree(maze, x, y) === 1 ? 6 : 0);
      if (score > bestScore) {
        bestScore = score;
        exit = { x, y };
      }
    }
  }
  maze.start = start;
  maze.exit = exit;
  maze.parSteps = fromStart[cellIndex(maze, exit.x, exit.y)];

  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y)]);
  const claim = (x, y) => taken.add(cellIndex(maze, x, y));
  const isFree = (x, y) => !taken.has(cellIndex(maze, x, y));

  // Keys: distant dead ends, each as far as possible from the ones before.
  maze.keys = [];
  const keyCandidates = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (isFree(x, y) && degree(maze, x, y) === 1 && fromStart[cellIndex(maze, x, y)] > maze.parSteps * 0.35) {
        keyCandidates.push({ x, y });
      }
    }
  }
  shuffle(rng, keyCandidates);
  for (let k = 0; k < level.keys; k++) {
    let chosen = null;
    let chosenScore = -1;
    for (const c of keyCandidates) {
      if (!isFree(c.x, c.y)) continue;
      let nearest = fromStart[cellIndex(maze, c.x, c.y)];
      for (const placed of maze.keys) {
        nearest = Math.min(nearest, Math.abs(c.x - placed.x) + Math.abs(c.y - placed.y));
      }
      if (nearest > chosenScore) {
        chosenScore = nearest;
        chosen = c;
      }
    }
    if (!chosen) break;
    maze.keys.push({ x: chosen.x, y: chosen.y, taken: false });
    claim(chosen.x, chosen.y);
  }

  // Pearls: mostly in dead ends and far corners, a few along the way.
  maze.pearls = [];
  const pearlSpots = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isFree(x, y)) continue;
      const d = fromStart[cellIndex(maze, x, y)];
      if (d < 4) continue;
      const weight = (degree(maze, x, y) === 1 ? 3 : 1) + (d > maze.parSteps * 0.6 ? 1 : 0);
      for (let w = 0; w < weight; w++) pearlSpots.push({ x, y });
    }
  }
  shuffle(rng, pearlSpots);
  for (const spot of pearlSpots) {
    if (maze.pearls.length >= level.pearls) break;
    if (!isFree(spot.x, spot.y)) continue;
    maze.pearls.push({ x: spot.x, y: spot.y, taken: false });
    claim(spot.x, spot.y);
  }

  // Whirlpools: pairs of cells far apart in corridor distance.
  maze.portals = [];
  for (let p = 0; p < level.portals; p++) {
    let a = null;
    let b = null;
    let bestGap = -1;
    for (let tries = 0; tries < 60; tries++) {
      const ax = randInt(rng, cols);
      const ay = randInt(rng, rows);
      const bx = randInt(rng, cols);
      const by = randInt(rng, rows);
      if (!isFree(ax, ay) || !isFree(bx, by)) continue;
      const gap = Math.abs(ax - bx) + Math.abs(ay - by);
      if (gap > bestGap && fromStart[cellIndex(maze, ax, ay)] > 5 && fromStart[cellIndex(maze, bx, by)] > 5) {
        bestGap = gap;
        a = { x: ax, y: ay };
        b = { x: bx, y: by };
      }
    }
    if (a && b) {
      maze.portals.push({ a, b, hue: p });
      claim(a.x, a.y);
      claim(b.x, b.y);
    }
  }

  // Crabs spawn in the far half of the chart, spread apart.
  maze.crabSpawns = [];
  const crabSpots = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (fromStart[cellIndex(maze, x, y)] > maze.parSteps * 0.55) crabSpots.push({ x, y });
    }
  }
  shuffle(rng, crabSpots);
  for (const spot of crabSpots) {
    if (maze.crabSpawns.length >= level.crabs) break;
    if (maze.crabSpawns.some((s) => Math.abs(s.x - spot.x) + Math.abs(s.y - spot.y) < 5)) continue;
    maze.crabSpawns.push({ x: spot.x, y: spot.y });
  }

  return maze;
}
