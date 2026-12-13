// NEON HEIST: Vault Maze — boot, game loop, screen flow, and screenshot poses.
// ?shot=1..4 stages deterministic scenes for the dossier screenshots.
import { newRun, startFloor, update, queueDirection, queueClickPath, explore } from './world.js';
import { draw, boardGeometry } from './render.js';
import { attachInput } from './input.js';
import { bfs, pathTo } from './maze.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261213);

let run = newRun(seed);
startFloor(run, 1);
run.screen = 'title';

function freshRun() {
  run = newRun((Math.random() * 1e9) | 0);
  startFloor(run, 1);
  run.screen = 'playing';
  sfx.click();
}

function confirm() {
  if (run.screen === 'title' || run.screen === 'over') freshRun();
  else if (run.screen === 'clear' || run.screen === 'victory') {
    startFloor(run, run.level + 1);
    run.screen = 'playing';
    sfx.click();
  } else if (run.screen === 'paused') run.screen = 'playing';
}

attachInput(canvas, {
  onDirection(dx, dy) {
    if (run.screen !== 'playing') return;
    if (dx === 0 && dy === 0) { run.floor.wantDir = null; return; }
    queueDirection(run, dx, dy);
  },
  onConfirm: confirm,
  onPause() {
    if (run.screen === 'playing') run.screen = 'paused';
    else if (run.screen === 'paused') run.screen = 'playing';
  },
  onRestart() { if (run.screen !== 'title') freshRun(); },
  onMute() { setMuted(!isMuted()); },
  onClick(x, y) {
    if (run.screen !== 'playing') { confirm(); return; }
    const geo = boardGeometry(run.floor);
    const gx = Math.floor((x - geo.x) / geo.cell), gy = Math.floor((y - geo.y) / geo.cell);
    const cell = run.floor.maze.at(gx, gy);
    if (cell) { queueClickPath(run, cell); sfx.click(); }
  },
});

// Walk the thief part-way along the true route so a pose shows a map already
// filling in, cores looted, and drones mid-patrol — a heist in motion.
function stagePose(level, routeFraction, opts = {}) {
  run = newRun(seed + level * 977);
  startFloor(run, level);
  run.screen = 'playing';
  run.score = opts.score ?? 1750;
  run.lives = opts.lives ?? 3;
  const f = run.floor;
  const toKey = pathTo(bfs(f.maze, f.start), f.key);
  const toExit = pathTo(bfs(f.maze, f.key), f.exit);
  const route = opts.hasKey ? toKey.concat(toExit.slice(1)) : toKey;
  const stop = Math.max(2, Math.floor(route.length * routeFraction));
  for (let i = 1; i <= stop && i < route.length; i++) {
    const c = route[i];
    f.player.cell = f.player.from = f.player.to = c;
    f.player.px = c.x; f.player.py = c.y; f.player.t = 1;
    f.steps++; run.stepsTotal++;
    if (f.cores.has(c)) { f.cores.delete(c); f.coresGot++; run.coresTotal++; }
    explore(run);
  }
  if (opts.hasKey) { f.hasKey = true; }
  if (opts.coresGot) {
    const loot = [...f.cores].slice(0, opts.coresGot);
    for (const c of loot) f.cores.delete(c);
    f.coresGot = opts.coresGot; run.coresTotal = opts.coresGot;
  }
  if (opts.message) run.message = opts.message;
  if (opts.alarm != null) f.alarm = opts.alarm;
  f.elapsed = opts.elapsed ?? 26;
  run.timeTotal = f.elapsed + (level - 1) * 70;
  // Park one drone near the thief so the threat reads in the frame.
  if (f.drones.length) {
    const near = pathTo(bfs(f.maze, f.player.cell), f.exit);
    const spot = near[Math.min(4, near.length - 1)] || f.exit;
    const d = f.drones[0];
    d.cell = d.from = d.to = spot; d.px = spot.x; d.py = spot.y; d.t = 1; d.alert = true;
  }
  run.messageT = 4;
  return run;
}

if (shot === '1') stagePose(2, 0.82, { hasKey: true, score: 3425, alarm: 41, elapsed: 34, coresGot: 5, message: 'KEYCARD stolen — the VAULT EXIT is open. Run!' });
else if (shot === '2') { stagePose(1, 0.4, { score: 0, alarm: 75 }); run.screen = 'title'; run.messageT = 0; }
else if (shot === '3') stagePose(4, 0.55, { score: 6910, lives: 2, alarm: 9, elapsed: 88, coresGot: 6, message: 'Alarm at 0:09 — grab a data core for +4s or get caught!' });
else if (shot === '4') {
  stagePose(5, 1, { hasKey: true, score: 9840, alarm: 23, elapsed: 92, coresGot: 11 });
  const f = run.floor;
  f.player.cell = f.player.from = f.player.to = f.exit;
  f.player.px = f.exit.x; f.player.py = f.exit.y;
  explore(run);
  run.lastClear = { level: 5, bonus: 1460, cores: 11, coresMax: 13, steps: f.steps, time: 92, alarmLeft: 23 };
  run.screen = 'victory';
}

// Losing the tab mid-heist must not burn the alarm clock: auto-pause.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run.screen === 'playing') run.screen = 'paused';
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(run, dt);
  else { run.particles = run.particles.filter(p => (p.life -= dt) > 0); }
  draw(ctx, run, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__neonHeist = { get run() { return run; } };
