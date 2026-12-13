# NEON HEIST: Vault Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Samot72/best-maze-game-20261212-1200-entry-r2/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Samot72/best-maze-game-20261212-1200-entry-r2/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A neon cyberpunk maze heist for the make.fun [best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).
Repository: https://github.com/Samot72/best-maze-game-20261212-1200-entry-r2

One thief, five vault floors, an alarm clock that never stops. Steal the gold
**KEYCARD**, loot **data cores** (+250 score, +4 seconds each), dodge **patrol
drones** that hunt you through the corridors and **laser gates** that cycle
live, then crack the **VAULT EXIT** before the alarm hits zero. The floor map
only inks in corridors you have actually explored, so it fills as you go.

## How to play

- **WASD / arrow keys** — run (hold to keep moving, turns queue at corners)
- **Click a corridor** — auto-route there along the maze
- **P** pause · **R** restart · **M** mute · **Enter** confirm
- Gold/green arrow at the thief points the true route to your objective.
- A drone tag or a live laser costs 1 of 3 integrity and sends you back to
  the entry; lose all 3, or let the alarm run out, and you are caught.
- Each floor is bigger, with more drones, more lasers, and more cores.
  Clearing floor 5 cracks the vault — keep descending for score.

## Run it

Static files, no build step, no network requests, all art and sound generated
in code (canvas + WebAudio synth):

```sh
node serve.ts        # then open http://localhost:8080
```

Hand-in check (writes the judge dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html`, `game/style.css` — stage shell
- `game/src/config.js` — level ladder, palette, scoring
- `game/src/maze.js` — maze generation (backtracker + escape loops), BFS
- `game/src/world.js` — run state: thief, drones, lasers, cores, alarm, score
- `game/src/render.js` — neon board, exploration fog, filling minimap, HUD, screens
- `game/src/input.js` — keyboard + click-to-route
- `game/src/audio.js` — WebAudio synth sound effects
- `game/src/main.js` — boot, loop, screen flow, screenshot poses (`?shot=1..4`)
- `main.ts` — dossier hand-in; `vendor/makefun-game.ts` — vendored make.fun library
- `screenshots/` — 1-heist (cover), 2-title, 3-laser-gallery, 4-vault-cracked

MIT licensed. Original idea, art, sounds, and names.
