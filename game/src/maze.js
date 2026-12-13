// Maze generation (recursive backtracker + loop knock-outs) and BFS pathfinding.
export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opp: 's' },
  { dx: 1, dy: 0, wall: 'e', opp: 'w' },
  { dx: 0, dy: 1, wall: 's', opp: 'n' },
  { dx: -1, dy: 0, wall: 'w', opp: 'e' },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    cells.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter(d => { const n = at(cur.x + d.dx, cur.y + d.dy); return n && !n.seen; });
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nxt = at(cur.x + d.dx, cur.y + d.dy);
    cur[d.wall] = false; nxt[d.opp] = false; nxt.seen = true;
    stack.push(nxt);
  }
  // Knock out extra walls so chases have escape loops, not only dead ends.
  const loops = Math.floor(cols * rows * 0.09);
  for (let i = 0; i < loops; i++) {
    const c = cells[Math.floor(rng() * cells.length)];
    const d = DIRS[Math.floor(rng() * 4)];
    const n = at(c.x + d.dx, c.y + d.dy);
    if (n) { c[d.wall] = false; n[d.opp] = false; }
  }
  return { cols, rows, cells, at };
}

export function neighbours(maze, cell) {
  const out = [];
  for (const d of DIRS) {
    if (cell[d.wall]) continue;
    const n = maze.at(cell.x + d.dx, cell.y + d.dy);
    if (n) out.push(n);
  }
  return out;
}

// Breadth-first distances + parents from a start cell; the workhorse for
// placing the vault/keycard, drone patrols, click-to-move, and the hint arrow.
export function bfs(maze, start) {
  const dist = new Map([[start, 0]]);
  const parent = new Map();
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const n of neighbours(maze, cur)) {
      if (!dist.has(n)) { dist.set(n, dist.get(cur) + 1); parent.set(n, cur); queue.push(n); }
    }
  }
  return { dist, parent };
}

export function pathTo(bfsResult, target) {
  if (!bfsResult.dist.has(target)) return [];
  const path = [target];
  let cur = target;
  while (bfsResult.parent.has(cur)) { cur = bfsResult.parent.get(cur); path.push(cur); }
  return path.reverse();
}

export function deadEnds(maze) {
  return maze.cells.filter(c => neighbours(maze, c).length === 1);
}
