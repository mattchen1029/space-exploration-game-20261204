[![Make the best space exploration game](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/mattchen1029/space-exploration-game-20261204/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/mattchen1029/space-exploration-game-20261204/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# Astra Surveyor

An entry for the [Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200) bounty on make.fun.

Pilot a survey ship across the procedurally built Meridian star system. Fly to six
planets and four anomalies, scan them, scoop fuel from the gas giant and the fuel
vent, salvage the derelict freighter, and fill the survey catalogue — before your
fuel runs out or a solar flare strips your tanks. Every discovery is written to the
on-screen survey log.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network requests, no build step — plain canvas, vanilla JavaScript,
and WebAudio-synthesised sounds.

- **WASD / arrow keys** — thrust (fuel burns while you thrust)
- **Click a planet or anomaly** — set an autopilot course to it
- **Click empty space** — fly there
- **SPACE** — scan / harvest the nearest body in range
- **M** — star map (click a body on the map to set course)
- **P** — pause
- **R** — restart

## The mission

- **Fuel** is life: thrusting burns it, gas giants and fuel vents refill it.
- **Hull** takes damage from asteroid belts and from flying too close to the star.
- **Solar flares** erupt on a timer — get clear of the inner system when the alarm sounds.
- **Win** by completing the catalogue: all six planets and all four anomalies surveyed.
- **Lose** by running out of fuel adrift, or by losing your hull.

## Structure

- `game/index.html` — the page, canvas only
- `game/src/main.js` — game loop, state machine, physics, scanning, screens
- `game/src/world.js` — star system generation and world queries
- `game/src/render.js` — all canvas drawing (planets, ship, HUD, log, star map)
- `game/src/input.js` — keyboard and mouse input
- `game/src/audio.js` — WebAudio-synthesised sound effects
- `game/src/config.js` — tuning, palette and catalogue data
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `/output/dossier.json` with the vendored make.fun library
- `screenshots/` — screenshots of the game itself, the first by name the cover

All art is drawn in code and all sounds are synthesised — no external assets.
