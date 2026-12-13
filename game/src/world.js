// World state for one heist run: floors, thief, patrol drones, laser gates,
// data cores, the keycard, the vault exit, the alarm clock, and the score.
import { levelSpec, SCORE, PLAYER_SPEED, DRONE_SPEED, SIGHT_RADIUS } from './config.js';
import { generateMaze, bfs, pathTo, deadEnds, mulberry32, DIRS } from './maze.js';
import { sfx } from './audio.js';

export function newRun(seed) {
  return {
    seed, rng: mulberry32(seed), level: 1, score: 0, lives: 3,
    coresTotal: 0, stepsTotal: 0, timeTotal: 0, screen: 'title',
    message: '', messageT: 0, shake: 0, flash: 0, particles: [], floaters: [],
  };
}

function mover(cell, speed) {
  return { cell, from: cell, to: cell, t: 1, speed, px: cell.x, py: cell.y, dir: { dx: 1, dy: 0 } };
}

export function startFloor(run, level) {
  const spec = levelSpec(level);
  const maze = generateMaze(spec.cols, spec.rows, run.rng);
  const start = maze.at(0, spec.rows - 1);
  const fromStart = bfs(maze, start);
  // Vault exit: the farthest cell from the entry. Keycard: far, but off that route.
  let exit = start, best = -1;
  for (const [cell, d] of fromStart.dist) if (d > best) { best = d; exit = cell; }
  const route = new Set(pathTo(fromStart, exit));
  let key = start; best = -1;
  for (const [cell, d] of fromStart.dist) {
    if (cell === exit || route.has(cell)) continue;
    const score = d + bfs(maze, cell).dist.get(exit) * 0.6;
    if (score > best) { best = score; key = cell; }
  }
  // Data cores hide in dead ends first, then anywhere off the start.
  const ends = deadEnds(maze).filter(c => c !== start && c !== exit && c !== key);
  shuffle(ends, run.rng);
  const cores = new Set(ends.slice(0, spec.cores));
  while (cores.size < spec.cores) {
    const c = maze.cells[Math.floor(run.rng() * maze.cells.length)];
    if (c !== start && c !== exit && c !== key) cores.add(c);
  }
  // Laser gates sit on corridor cells away from the entry, cycling on and off.
  const lasers = [];
  let guard = 0;
  while (lasers.length < spec.lasers && guard++ < 400) {
    const c = maze.cells[Math.floor(run.rng() * maze.cells.length)];
    if (fromStart.dist.get(c) < 5 || c === exit || c === key || cores.has(c)) continue;
    if (lasers.some(l => l.cell === c)) continue;
    lasers.push({ cell: c, phase: run.rng() * 3.2, period: 3.2, onFor: 1.9 });
  }
  // Patrol drones spawn far from the entry and hunt by BFS distance.
  const drones = [];
  guard = 0;
  while (drones.length < spec.drones && guard++ < 400) {
    const c = maze.cells[Math.floor(run.rng() * maze.cells.length)];
    if (fromStart.dist.get(c) < spec.cols * 0.7 || c === exit) continue;
    if (drones.some(d => d.cell === c)) continue;
    const d = mover(c, DRONE_SPEED + level * 0.12);
    d.path = []; d.repath = run.rng() * 0.5; d.alert = false;
    drones.push(d);
  }
  run.floor = {
    spec, maze, start, exit, key, cores, lasers, drones,
    player: mover(start, PLAYER_SPEED), hasKey: false, coresGot: 0,
    alarm: spec.alarm, steps: 0, elapsed: 0, explored: new Set(),
    clickPath: [], wantDir: null, invuln: 0, hint: null, hintT: 0,
  };
  run.level = level;
  explore(run);
  say(run, 'Floor ' + level + ' — ' + spec.name + ': steal the KEYCARD, then crack the VAULT.');
  return run.floor;
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function say(run, text) { run.message = text; run.messageT = 4.2; }

export function explore(run) {
  const f = run.floor; if (!f) return;
  const { px, py } = f.player;
  for (const c of f.maze.cells) {
    const dx = c.x - px, dy = c.y - py;
    if (dx * dx + dy * dy <= SIGHT_RADIUS * SIGHT_RADIUS) f.explored.add(c);
  }
}

export function laserOn(laser, elapsed) {
  return ((elapsed + laser.phase) % laser.period) < laser.onFor;
}

function burst(run, x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3;
    run.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.55, color });
  }
}

function floater(run, x, y, text, color) {
  run.floaters.push({ x, y, text, color, life: 1.1 });
}

// Advance one mover along its current step; returns true on arriving at a cell.
function advance(m, dt) {
  if (m.t >= 1) { m.px = m.cell.x; m.py = m.cell.y; return false; }
  m.t = Math.min(1, m.t + dt * m.speed);
  m.px = m.from.x + (m.to.x - m.from.x) * m.t;
  m.py = m.from.y + (m.to.y - m.from.y) * m.t;
  if (m.t >= 1) { m.cell = m.to; m.px = m.cell.x; m.py = m.cell.y; return true; }
  return false;
}

function stepTo(m, next) {
  m.from = m.cell; m.to = next; m.t = 0;
  m.dir = { dx: next.x - m.cell.x, dy: next.y - m.cell.y };
}

export function queueDirection(run, dx, dy) {
  run.floor.wantDir = { dx, dy };
  run.floor.clickPath = [];
}

export function queueClickPath(run, cell) {
  const f = run.floor;
  const path = pathTo(bfs(f.maze, f.player.cell), cell);
  f.clickPath = path.slice(1);
  f.wantDir = null;
}

export function update(run, dt) {
  if (run.messageT > 0) run.messageT -= dt;
  run.shake = Math.max(0, run.shake - dt * 3);
  run.flash = Math.max(0, run.flash - dt * 2.2);
  for (const p of run.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  run.particles = run.particles.filter(p => p.life > 0);
  for (const fl of run.floaters) { fl.y -= dt * 0.7; fl.life -= dt; }
  run.floaters = run.floaters.filter(fl => fl.life > 0);
  if (run.screen !== 'playing') return;

  const f = run.floor;
  f.elapsed += dt; run.timeTotal += dt;
  f.alarm -= dt; f.invuln = Math.max(0, f.invuln - dt);
  if (f.alarm <= 10.05 && f.alarm + dt > 10.05) sfx.alarm();
  if (f.alarm <= 0) return caught(run, 'The alarm clock ran out — security sealed the floor.');

  // --- thief movement: held direction first, else the clicked route ---
  const p = f.player;
  if (advance(p, dt)) onEnterCell(run, p.cell);
  if (run.screen !== 'playing') return;
  if (p.t >= 1 && run.screen === 'playing') {
    let next = null;
    if (f.wantDir) {
      const d = DIRS.find(dd => dd.dx === f.wantDir.dx && dd.dy === f.wantDir.dy);
      if (d && !p.cell[d.wall]) next = f.maze.at(p.cell.x + d.dx, p.cell.y + d.dy);
    }
    if (!next && f.clickPath.length) next = f.clickPath.shift();
    if (next) { stepTo(p, next); f.steps++; run.stepsTotal++; }
  }
  explore(run);

  // --- drones: chase inside hunting range, otherwise patrol a random cell ---
  const fromPlayer = bfs(f.maze, p.cell);
  for (const drone of f.drones) {
    drone.repath -= dt;
    const dist = fromPlayer.dist.get(drone.cell) ?? 99;
    drone.alert = dist <= 5;
    if (drone.t >= 1) {
      if (drone.repath <= 0 || !drone.path.length) {
        drone.repath = 0.45;
        const target = drone.alert ? p.cell
          : f.maze.cells[Math.floor(run.rng() * f.maze.cells.length)];
        drone.path = pathTo(bfs(f.maze, drone.cell), target).slice(1);
      }
      const next = drone.path.shift();
      if (next) stepTo(drone, next);
    }
    advance(drone, dt);
    const dx = drone.px - p.px, dy = drone.py - p.py;
    if (f.invuln <= 0 && dx * dx + dy * dy < 0.2) return hurt(run, 'A patrol drone tagged you!');
  }

  // --- laser gates burn on contact while lit ---
  for (const laser of f.lasers) {
    if (f.invuln <= 0 && laser.cell === p.cell && laserOn(laser, f.elapsed)) {
      sfx.laser();
      return hurt(run, 'You crossed a live laser gate!');
    }
  }
}

function onEnterCell(run, cell) {
  const f = run.floor;
  if (f.cores.has(cell)) {
    f.cores.delete(cell); f.coresGot++; run.coresTotal++;
    f.alarm += 4; run.score += SCORE.core;
    burst(run, cell.x, cell.y, '#00e5ff'); floater(run, cell.x, cell.y, '+250  +4s', '#00e5ff');
    sfx.core();
  }
  if (cell === f.key && !f.hasKey) {
    f.hasKey = true; run.score += SCORE.keycard;
    burst(run, cell.x, cell.y, '#ffd23f', 26); floater(run, cell.x, cell.y, 'KEYCARD +500', '#ffd23f');
    say(run, 'KEYCARD stolen — the VAULT EXIT is open. Run!');
    sfx.keycard();
  }
  if (cell === f.exit) {
    if (f.hasKey) return floorClear(run);
    say(run, 'VAULT LOCKED — you need the gold KEYCARD first.');
    sfx.locked();
  }
}

function hurt(run, why) {
  const f = run.floor;
  run.lives--; run.score = Math.max(0, run.score + SCORE.hit);
  run.shake = 1; run.flash = 1; sfx.hit();
  burst(run, f.player.px, f.player.py, '#ff3355', 24);
  if (run.lives <= 0) return caught(run, why + ' No integrity left.');
  say(run, why + ' Integrity ' + run.lives + '/3 — back to the entry.');
  const p = f.player;
  p.cell = p.from = p.to = f.start; p.t = 1; p.px = f.start.x; p.py = f.start.y;
  f.clickPath = []; f.invuln = 1.6;
  explore(run);
}

function floorClear(run) {
  const f = run.floor;
  const bonus = SCORE.floor + Math.floor(Math.max(0, f.alarm)) * SCORE.secondLeft;
  run.score += bonus;
  run.lastClear = { level: run.level, bonus, cores: f.coresGot, coresMax: f.spec.cores, steps: f.steps, time: f.elapsed, alarmLeft: Math.max(0, f.alarm) };
  run.screen = run.level >= 5 ? 'victory' : 'clear';
  burst(run, f.exit.x, f.exit.y, '#2eff8f', 42);
  sfx.clear();
}

function caught(run, why) {
  run.caughtWhy = why;
  run.screen = 'over';
  sfx.caught();
}

export function objectiveCell(run) {
  const f = run.floor;
  return f.hasKey ? f.exit : f.key;
}

export function exploredPercent(run) {
  const f = run.floor;
  return Math.round((f.explored.size / f.maze.cells.length) * 100);
}
