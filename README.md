# ASHFALL CUP — volcano-ash 3v3 soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/reslotoo/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/reslotoo/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

**ASHFALL CUP: volcano-ash 3v3 soccer — curl/chip/through-ball, stamina, ash-storm gusts, corners + free kicks + penalties, 8-rung league ladder, 24 drills**

A complete 3v3 soccer game played on a volcano-ash pitch under a glowing volcano, in a desktop browser from static files — no network, no build step. Ember FC vs Ash United, 3:00 matches with a golden-goal overtime, a crowd that erupts when the ball crosses the line.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open http://localhost:8080).

- **Move** — WASD (P1) / Arrow keys (P2 in 2P versus)
- **Pass** — J / `,`
- **Shoot** — hold K / `.` to charge, curl with A/D while charging
- **Through-ball** — L / `/`
- **Chip shot** — U (lobs the keeper)
- **Sprint** — Shift (drains stamina; low stamina slows you down)
- **Tackle** — X / M (clean steal, or a foul → free kick, or a penalty in the box)
- **Switch player** — C · **Pause** — Esc · **Restart** — R · **Mute** — M
- **Mouse** — click to shoot toward the cursor, or pass

## What is in the game

1. **Curl, chip and through-ball shooting** — hold-to-charge shots with curl, lofted chips over the keeper, and through-balls into the channel for a running mate. Every kick shows a follow-through swoosh.
2. **Give-and-go football** — the passer keeps running into space after releasing the ball; the supporting runner breaks into the channel when the carrier is pressed, so a pass-and-move creates a better chance than dribbling alone.
3. **Stamina that matters** — sprinting drains a per-player stamina bar; an exhausted player is slow until it recovers.
4. **Ash-storm gusts** — every ~45 seconds a wind storm bends every ball; the HUD warns 5 seconds ahead with the wind direction and a countdown, so you can plan the shot.
5. **Real set pieces** — throw-ins, corners, goal kicks, free kicks for fouls, and penalties for fouls in the box.
6. **Keepers that dive** — goalkeepers track the ball, rush loose balls, and dive at fast shots heading for their goal.
7. **8-rung league ladder** — win league matches to climb from Cinder Rookie to Ashfall Champion; every rung is a different opponent (Pebble Town … Ashfall Royal) with its own pressing and depth.
8. **24 drills** — shooting, passing and free-kick trials, 8 levels each, with targets to hit against the clock; from level 5 the targets move, so you must lead them.
9. **A living crowd** — stands that jump with excitement, a crowd meter, and a goal eruption with cheers.
10. **2-player local versus** — two humans on one keyboard, plus 3 CPU difficulties (Cinder / Ember / Magma).

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `game/index.html` — the page; `game/src/` — one file per job: `config`, `audio` (synthesized sounds), `input`, `physics` (ball, curl, wind), `ai` (CPU brains), `match` (state machine), `render` (canvas), `ui` (menus), `main` (boot + loop)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — 4 real renders of the game's own code

Built by Merisa (GitHub reslotoo, make.fun @aja-wei) for the make.fun best-soccer-game bounty.
