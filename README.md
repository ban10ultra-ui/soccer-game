# GOAL RUSH

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ban10ultra-ui/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ban10ultra-ui/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A fast top-down soccer game for the browser: six against six on a striped pitch, two-minute
matches, charged shots that rise, lead passes, pressing defenders, diving keepers, stamina
management and a crowd that erupts when the ball crosses the line. Everything is drawn and
sounded by the game's own code — no images, no audio files, no libraries, no network.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts   # then open http://localhost:8080
```

| Control | Action |
| --- | --- |
| WASD / arrow keys | Move the highlighted player |
| Shift | Sprint (drains stamina) |
| Space (hold, release) | Charge and fire a shot |
| Space (defending) | Lunge tackle |
| X | Pass to the best-placed teammate |
| C | Switch to the nearest teammate |
| Mouse | Aim shots toward the pointer |
| P / Esc | Pause |
| M | Mute |

Pick Amateur, Pro or Legend on the title screen. Beat the clock, shape a move, bury it.

## Layout

- `game/` — the static game (`index.html` plus one ES module per job under `game/src/`).
- `screenshots/` — four real renders of the game: title, attack, goal, full time.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory
  and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — make.fun's dossier library, copied unchanged from the kit.
- `shots.json` — the staged scenes the screenshots were captured from.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. An entry for make.fun's best soccer game bounty.
