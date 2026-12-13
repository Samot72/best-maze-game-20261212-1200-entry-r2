// All drawing: neon maze board, fog of exploration, minimap that fills as you
// go, HUD (alarm clock, score, integrity, counters), and the menu screens.
import { VIEW, PALETTE as C } from './config.js';
import { laserOn, objectiveCell, exploredPercent } from './world.js';
import { bfs, pathTo } from './maze.js';

export function boardGeometry(floor) {
  const cell = Math.min(VIEW.boardW / floor.maze.cols, VIEW.boardH / floor.maze.rows);
  const w = cell * floor.maze.cols, h = cell * floor.maze.rows;
  return { cell, x: VIEW.boardX + (VIEW.boardW - w) / 2, y: VIEW.boardY + (VIEW.boardH - h) / 2, w, h };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = weight + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function draw(ctx, run, now) {
  ctx.save();
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawBackdrop(ctx, now);
  if (run.shake > 0) ctx.translate((Math.random() - 0.5) * 10 * run.shake, (Math.random() - 0.5) * 8 * run.shake);
  drawTopBar(ctx, run);
  if (run.floor) {
    drawBoard(ctx, run, now);
    drawPanel(ctx, run, now);
  }
  if (run.screen === 'title') drawTitle(ctx, run, now);
  if (run.screen === 'clear') drawClear(ctx, run, false);
  if (run.screen === 'victory') drawClear(ctx, run, true);
  if (run.screen === 'over') drawOver(ctx, run);
  if (run.screen === 'paused') drawPaused(ctx);
  if (run.flash > 0) { ctx.fillStyle = 'rgba(255,40,80,' + (run.flash * 0.28) + ')'; ctx.fillRect(0, 0, VIEW.w, VIEW.h); }
  ctx.restore();
}

function drawBackdrop(ctx, now) {
  const g = ctx.createRadialGradient(300, 80, 60, 300, 80, 760);
  g.addColorStop(0, 'rgba(255,46,136,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const g2 = ctx.createRadialGradient(1080, 680, 60, 1080, 680, 720);
  g2.addColorStop(0, 'rgba(0,229,255,.14)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.strokeStyle = 'rgba(90,120,220,.07)'; ctx.lineWidth = 1;
  for (let x = 0; x <= VIEW.w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VIEW.h); ctx.stroke(); }
  for (let y = 0; y <= VIEW.h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW.w, y); ctx.stroke(); }
  void now;
}

function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}

function drawTopBar(ctx, run) {
  const f = run.floor;
  ctx.fillStyle = 'rgba(8,10,30,.94)'; ctx.fillRect(0, 0, VIEW.w, 72);
  ctx.fillStyle = C.pink; ctx.fillRect(0, 72, VIEW.w, 3);
  text(ctx, 'NEON HEIST', 28, 30, 30, C.ink, 'left', 900);
  text(ctx, 'V A U L T   M A Z E', 30, 57, 13, C.wall, 'left', 700);
  if (!f) return;
  text(ctx, 'FLOOR ' + run.level + ' · ' + f.spec.name, 330, 28, 19, C.gold, 'left', 800);
  text(ctx, f.hasKey ? 'KEYCARD HELD → CRACK THE VAULT' : 'STEAL THE GOLD KEYCARD', 330, 55, 14, f.hasKey ? C.green : C.muted);
  // Alarm clock, big and counted, red under ten seconds.
  const danger = f.alarm <= 10;
  const pulse = danger && Math.floor(performance.now() / 280) % 2 === 0;
  rr(ctx, 700, 10, 150, 52, 10);
  ctx.fillStyle = danger ? 'rgba(255,51,85,.22)' : 'rgba(0,229,255,.10)'; ctx.fill();
  ctx.strokeStyle = danger ? C.red : C.wall; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '⏰ ' + fmtTime(f.alarm), 775, 37, 30, pulse ? '#ffffff' : (danger ? C.red : C.ink), 'center', 900);
  text(ctx, 'SCORE', 884, 22, 12, C.muted, 'left', 700);
  text(ctx, run.score.toLocaleString('en-US'), 884, 48, 26, C.ink, 'left', 900);
  text(ctx, 'INTEGRITY', 1030, 22, 12, C.muted, 'left', 700);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(1046 + i * 34, 48, 12, 0, Math.PI * 2);
    ctx.fillStyle = i < run.lives ? C.pink : 'rgba(255,46,136,.15)'; ctx.fill();
    ctx.strokeStyle = C.pink; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '♥', 1046 + i * 34, 49, 14, i < run.lives ? '#fff' : C.pink, 'center', 900);
  }
  text(ctx, 'CORES', 1162, 22, 12, C.muted, 'left', 700);
  text(ctx, f.coresGot + '/' + f.spec.cores, 1162, 48, 24, C.wall, 'left', 900);
}

function drawBoard(ctx, run, now) {
  const f = run.floor, geo = boardGeometry(f), s = geo.cell;
  const cx = gx => geo.x + (gx + 0.5) * s, cy = gy => geo.y + (gy + 0.5) * s;
  // Floor tiles, explored brighter than the unknown.
  for (const c of f.maze.cells) {
    const seen = f.explored.has(c);
    ctx.fillStyle = seen ? ((c.x + c.y) % 2 ? '#12163c' : '#0e1233') : '#080a20';
    ctx.fillRect(geo.x + c.x * s, geo.y + c.y * s, s, s);
  }
  // Click-route breadcrumbs.
  ctx.fillStyle = 'rgba(255,210,63,.75)';
  for (const c of f.clickPath) { ctx.beginPath(); ctx.arc(cx(c.x), cy(c.y), s * 0.09, 0, Math.PI * 2); ctx.fill(); }
  drawObjective(ctx, run, geo, now);
  for (const c of f.cores) drawCore(ctx, cx(c.x), cy(c.y), s, now, f.explored.has(c));
  if (!f.hasKey) drawKeycard(ctx, cx(f.key.x), cy(f.key.y), s, now, f.key.y === 0);
  for (const laser of f.lasers) drawLaser(ctx, laser, cx(laser.cell.x), cy(laser.cell.y), s, f.elapsed);
  // Neon walls: explored corridors blaze, unexplored stay dim but readable.
  ctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    for (const c of f.maze.cells) {
      const seen = f.explored.has(c);
      if ((pass === 1) !== seen) continue;
      ctx.strokeStyle = seen ? C.wall : C.wallDim;
      ctx.lineWidth = seen ? Math.max(3, s * 0.11) : Math.max(2, s * 0.07);
      ctx.shadowColor = seen ? C.wallGlow : 'transparent';
      ctx.shadowBlur = seen ? 9 : 0;
      const x0 = geo.x + c.x * s, y0 = geo.y + c.y * s, x1 = x0 + s, y1 = y0 + s;
      ctx.beginPath();
      if (c.n) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
      if (c.w) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
      if (c.x === f.maze.cols - 1 && c.e) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
      if (c.y === f.maze.rows - 1 && c.s) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
      ctx.stroke();
    }
  }
  ctx.shadowBlur = 0;
  for (const drone of f.drones) drawDrone(ctx, cx(drone.px), cy(drone.py), s, drone, now);
  drawThief(ctx, run, cx(f.player.px), cy(f.player.py), s, now);
  for (const p of run.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.8); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(cx(p.x), cy(p.y), 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const fl of run.floaters) {
    ctx.globalAlpha = Math.min(1, fl.life);
    text(ctx, fl.text, cx(fl.x), cy(fl.y) - s * 0.4, 17, fl.color, 'center', 900);
  }
  ctx.globalAlpha = 1;
  // Objective beacon arrow at the thief, pointing the true maze route's first step.
  drawBeacon(ctx, run, cx(f.player.px), cy(f.player.py), s);
  if (run.messageT > 0 && run.screen === 'playing') {
    rr(ctx, geo.x + 14, geo.y + geo.h - 46, Math.min(geo.w - 28, 640), 34, 9);
    ctx.fillStyle = 'rgba(6,8,26,.88)'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,229,255,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, run.message, geo.x + 30, geo.y + geo.h - 28, 15.5, C.ink);
  }
}

function drawObjective(ctx, run, geo, now) {
  const f = run.floor, s = geo.cell;
  const x = geo.x + f.exit.x * s, y = geo.y + f.exit.y * s;
  const open = f.hasKey;
  const pulse = 0.65 + 0.35 * Math.sin(now / 260);
  ctx.save();
  ctx.shadowColor = open ? C.green : C.red; ctx.shadowBlur = 22 * pulse;
  rr(ctx, x + 3, y + 3, s - 6, s - 6, 8);
  ctx.fillStyle = open ? 'rgba(46,255,143,.30)' : 'rgba(255,51,85,.24)'; ctx.fill();
  ctx.strokeStyle = open ? C.green : C.red; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
  text(ctx, open ? 'EXIT' : '🔒', x + s / 2, y + s / 2 - 2, open ? Math.max(11, s * 0.34) : s * 0.5, '#fff', 'center', 900);
  text(ctx, 'VAULT', x + s / 2, f.exit.y === 0 ? y + s + 12 : y - 11, 12, open ? C.green : C.red, 'center', 900);
}

function drawCore(ctx, x, y, s, now, seen) {
  const bob = Math.sin(now / 300 + x) * s * 0.05, r = s * 0.24;
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(Math.PI / 4);
  ctx.shadowColor = C.wall; ctx.shadowBlur = seen ? 14 : 4;
  ctx.fillStyle = seen ? C.wall : '#2a5a8a';
  ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.fillStyle = '#eaffff'; ctx.fillRect(-r / 3, -r / 3, r / 1.5, r / 1.5);
  ctx.restore();
}

function drawKeycard(ctx, x, y, s, now, labelBelow = false) {
  const bob = Math.sin(now / 240) * s * 0.07;
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(-0.18);
  ctx.shadowColor = C.gold; ctx.shadowBlur = 20;
  rr(ctx, -s * 0.34, -s * 0.23, s * 0.68, s * 0.46, 5);
  ctx.fillStyle = C.gold; ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#7a5200'; ctx.fillRect(-s * 0.34, -s * 0.08, s * 0.68, s * 0.11);
  text(ctx, 'KEY', 0, s * 0.13, Math.max(9, s * 0.2), '#5c3d00', 'center', 900);
  ctx.restore();
  text(ctx, 'KEYCARD', Math.max(52, Math.min(880, x)), labelBelow ? y + s * 0.62 : y - s * 0.52, 12, C.gold, 'center', 900);
}

function drawLaser(ctx, laser, x, y, s, elapsed) {
  const on = laserOn(laser, elapsed);
  ctx.save();
  ctx.fillStyle = '#2a0d1c';
  ctx.beginPath(); ctx.arc(x - s / 2 + 4, y, 4.5, 0, Math.PI * 2); ctx.arc(x + s / 2 - 4, y, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.stroke();
  if (on) {
    ctx.shadowColor = C.red; ctx.shadowBlur = 13;
    ctx.strokeStyle = '#ff5577'; ctx.lineWidth = 3.4;
    for (const off of [-s * 0.18, 0, s * 0.18]) {
      ctx.beginPath(); ctx.moveTo(x - s / 2 + 4, y + off); ctx.lineTo(x + s / 2 - 4, y + off); ctx.stroke();
    }
  } else {
    ctx.strokeStyle = 'rgba(255,85,119,.28)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(x - s / 2 + 4, y); ctx.lineTo(x + s / 2 - 4, y); ctx.stroke();
  }
  ctx.restore();
}

function drawDrone(ctx, x, y, s, drone, now) {
  const r = s * 0.34, hover = Math.sin(now / 180 + x) * 2;
  ctx.save(); ctx.translate(x, y + hover);
  if (drone.alert) {
    ctx.beginPath(); ctx.arc(0, 0, r * 1.55 + Math.sin(now / 120) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,51,85,.65)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '!', 0, -r - 13, 20, C.red, 'center', 900);
  }
  ctx.shadowColor = C.red; ctx.shadowBlur = 15;
  ctx.fillStyle = '#3d0f24';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = C.red; ctx.lineWidth = 3; ctx.stroke(); ctx.shadowBlur = 0;
  for (const a of [0.7, 2.4, 4.1, 5.8]) {
    const rx = Math.cos(a + now / 90) * r * 1.18, ry = Math.sin(a + now / 90) * r * 0.55;
    ctx.strokeStyle = 'rgba(255,120,150,.8)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(rx - 7, ry); ctx.lineTo(rx + 7, ry); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fillStyle = C.red; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.restore();
}

function drawThief(ctx, run, x, y, s, now) {
  const f = run.floor, p = f.player;
  if (f.invuln > 0 && Math.floor(now / 110) % 2 === 0) ctx.globalAlpha = 0.35;
  const r = s * 0.36;
  ctx.save(); ctx.translate(x, y);
  ctx.shadowColor = C.pink; ctx.shadowBlur = 19;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#2b0f2e'; ctx.fill();
  ctx.strokeStyle = C.pink; ctx.lineWidth = 3.4; ctx.stroke(); ctx.shadowBlur = 0;
  // Hood + visor, turned toward travel direction.
  const ang = Math.atan2(p.dir.dy, p.dir.dx);
  ctx.rotate(ang);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.78, -2.25, 2.25); ctx.strokeStyle = C.violet; ctx.lineWidth = r * 0.34; ctx.stroke();
  rr(ctx, r * 0.05, -r * 0.34, r * 0.72, r * 0.68, r * 0.3);
  ctx.fillStyle = C.wall; ctx.fill();
  ctx.fillStyle = '#062a3a'; ctx.fillRect(r * 0.42, -r * 0.34, r * 0.16, r * 0.68);
  ctx.restore();
  ctx.globalAlpha = 1;
  if (f.hasKey) text(ctx, '🗝', x + r, y - r, 17, C.gold, 'center', 900);
}

function drawBeacon(ctx, run, x, y, s) {
  const f = run.floor;
  const path = pathTo(bfs(f.maze, f.player.cell), objectiveCell(run));
  if (path.length < 2) return;
  const nxt = path[1];
  const ang = Math.atan2(nxt.y - f.player.py, nxt.x - f.player.px);
  ctx.save(); ctx.translate(x + Math.cos(ang) * s * 0.62, y + Math.sin(ang) * s * 0.62); ctx.rotate(ang);
  ctx.fillStyle = f.hasKey ? C.green : C.gold;
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPanel(ctx, run, now) {
  const f = run.floor, x = VIEW.panelX, w = VIEW.w - x - 24;
  rr(ctx, x, 92, w, 596, 14);
  ctx.fillStyle = C.panel; ctx.fill();
  ctx.strokeStyle = 'rgba(0,229,255,.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, '◈ FLOOR MAP', x + 18, 118, 17, C.wall, 'left', 900);
  text(ctx, exploredPercent(run) + '% MAPPED', x + w - 18, 118, 14, C.gold, 'right', 900);
  drawMinimap(ctx, run, x + 16, 136, w - 32, 202);
  let y = 364;
  const row = (label, value, color = C.ink) => {
    text(ctx, label, x + 18, y, 14.5, C.muted); text(ctx, value, x + w - 18, y, 16, color, 'right', 900); y += 29;
  };
  row('Objective', f.hasKey ? 'VAULT EXIT →' : 'KEYCARD ◆', f.hasKey ? C.green : C.gold);
  row('Data cores', f.coresGot + ' / ' + f.spec.cores + '  (+4s each)', C.wall);
  row('Patrol drones', String(f.drones.length) + ' hunting', C.red);
  row('Laser gates', String(f.lasers.length) + ' cycling', '#ff7a95');
  row('Run time', fmtTime(run.timeTotal));
  row('Total steps', String(run.stepsTotal));
  y += 8;
  ctx.fillStyle = 'rgba(0,229,255,.14)'; ctx.fillRect(x + 16, y, w - 32, 2); y += 26;
  text(ctx, 'WASD / ←↑↓→  move', x + 18, y, 15, C.ink); y += 25;
  text(ctx, 'Click a corridor  auto-route', x + 18, y, 15, C.ink); y += 25;
  text(ctx, 'P pause · R restart · M mute', x + 18, y, 15, C.ink); y += 25;
  text(ctx, 'Gold arrow = route to objective', x + 18, y, 14, C.muted);
  void now;
}

// The minimap only inks cells the thief has actually seen — it fills as you go.
function drawMinimap(ctx, run, x, y, w, h) {
  const f = run.floor;
  const s = Math.min(w / f.maze.cols, h / f.maze.rows);
  const ox = x + (w - s * f.maze.cols) / 2, oy = y + (h - s * f.maze.rows) / 2;
  ctx.fillStyle = '#06081c'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(90,120,220,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
  for (const c of f.maze.cells) {
    if (!f.explored.has(c)) continue;
    ctx.fillStyle = 'rgba(0,229,255,.13)';
    ctx.fillRect(ox + c.x * s, oy + c.y * s, s, s);
    ctx.strokeStyle = 'rgba(0,229,255,.85)'; ctx.lineWidth = 1.3;
    const x0 = ox + c.x * s, y0 = oy + c.y * s;
    ctx.beginPath();
    if (c.n) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + s, y0); }
    if (c.w) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + s); }
    if (c.x === f.maze.cols - 1 && c.e) { ctx.moveTo(x0 + s, y0); ctx.lineTo(x0 + s, y0 + s); }
    if (c.y === f.maze.rows - 1 && c.s) { ctx.moveTo(x0, y0 + s); ctx.lineTo(x0 + s, y0 + s); }
    ctx.stroke();
  }
  const dot = (cell, color, r) => {
    ctx.beginPath(); ctx.arc(ox + (cell.x + 0.5) * s, oy + (cell.y + 0.5) * s, r, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  };
  for (const c of f.cores) if (f.explored.has(c)) dot(c, C.wall, 2.4);
  if (!f.hasKey) dot(f.key, C.gold, 4.4);
  dot(f.exit, f.hasKey ? C.green : C.red, 5);
  for (const d of f.drones) if (f.explored.has(d.cell)) dot(d.cell, C.red, 3.4);
  ctx.beginPath();
  ctx.arc(ox + (f.player.px + 0.5) * s, oy + (f.player.py + 0.5) * s, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = C.pink; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke();
}

function overlay(ctx, title, titleColor, lines, prompt) {
  ctx.fillStyle = 'rgba(4,5,18,.72)'; ctx.fillRect(0, 75, VIEW.w, VIEW.h - 75);
  rr(ctx, 300, 128, 680, 468, 20);
  ctx.fillStyle = 'rgba(9,11,34,.97)'; ctx.fill();
  ctx.strokeStyle = titleColor; ctx.lineWidth = 2.6; ctx.stroke();
  text(ctx, title, 640, 196, 52, titleColor, 'center', 900);
  let y = 262;
  for (const line of lines) { text(ctx, line, 640, y, 19, C.ink, 'center', 600); y += 33; }
  const blink = Math.floor(performance.now() / 520) % 2 === 0;
  text(ctx, prompt, 640, 548, 23, blink ? C.gold : C.ink, 'center', 900);
}

function drawTitle(ctx, run, now) {
  ctx.fillStyle = 'rgba(4,5,18,.58)'; ctx.fillRect(0, 75, VIEW.w, VIEW.h - 75);
  text(ctx, 'NEON HEIST', 640, 196, 96, C.ink, 'center', 900);
  ctx.save(); ctx.shadowColor = C.pink; ctx.shadowBlur = 26;
  text(ctx, 'V A U L T   M A Z E', 640, 262, 38, C.pink, 'center', 900); ctx.restore();
  text(ctx, 'One thief. Five neon vault floors. An alarm clock that never stops.', 640, 316, 21, C.wall, 'center', 700);
  const cards = [
    ['🗝 STEAL', 'the gold KEYCARD', C.gold],
    ['◆ LOOT', 'data cores: +250, +4s', C.wall],
    ['◎ DODGE', 'patrol drones + lasers', C.red],
    ['EXIT', 'crack the vault, escape', C.green],
  ];
  cards.forEach((card, i) => {
    const x = 212 + i * 222;
    rr(ctx, x, 356, 204, 104, 14);
    ctx.fillStyle = 'rgba(10,12,38,.94)'; ctx.fill();
    ctx.strokeStyle = card[2]; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, card[0], x + 102, 392, 24, card[2], 'center', 900);
    text(ctx, card[1], x + 102, 430, 15.5, C.ink, 'center', 600);
  });
  text(ctx, 'WASD / arrows to run · click a corridor to auto-route · map fills as you explore', 640, 506, 18, C.muted, 'center', 600);
  const blink = Math.floor(now / 520) % 2 === 0;
  rr(ctx, 470, 540, 340, 62, 14);
  ctx.fillStyle = blink ? C.pink : '#c2185b'; ctx.fill();
  text(ctx, '▶  START THE HEIST', 640, 572, 26, '#fff', 'center', 900);
  text(ctx, 'Enter / click to start · P pause · R restart · M mute', 640, 640, 15, C.muted, 'center', 600);
  void run;
}

function drawClear(ctx, run, victory) {
  const c = run.lastClear || { bonus: 0, cores: 0, coresMax: 0, steps: 0, time: 0, alarmLeft: 0 };
  overlay(ctx, victory ? '🏆 VAULT CRACKED!' : '✓ FLOOR CLEARED', C.green, [
    victory ? 'All five vault floors looted. The neon city never saw you.' : 'Floor ' + run.level + ' looted — the lift down is open.',
    '',
    'Floor bonus  +' + c.bonus.toLocaleString('en-US') + '   (alarm left ' + fmtTime(c.alarmLeft) + ')',
    'Data cores  ' + c.cores + ' / ' + c.coresMax + '      Steps  ' + c.steps + '      Time  ' + fmtTime(c.time),
    'Score  ' + run.score.toLocaleString('en-US') + '      Integrity  ' + run.lives + ' / 3',
  ], victory ? 'ENTER — keep looting deeper floors' : 'ENTER — descend to floor ' + (run.level + 1));
}

function drawOver(ctx, run) {
  overlay(ctx, '🚨 CAUGHT!', C.red, [
    run.caughtWhy || 'Security got you.',
    '',
    'Reached floor ' + run.level + ' · ' + (run.floor ? run.floor.spec.name : ''),
    'Score  ' + run.score.toLocaleString('en-US') + '      Cores looted  ' + run.coresTotal,
    'Run time  ' + fmtTime(run.timeTotal) + '      Steps  ' + run.stepsTotal + '      Map  ' + (run.floor ? exploredPercent(run) : 0) + '%',
  ], 'ENTER / R — run the heist again');
}

function drawPaused(ctx) {
  overlay(ctx, '⏸ PAUSED', C.wall, ['The alarm clock is holding its breath.'], 'P / ENTER — resume');
}
