# SKYLANE — dawn patrol over the Lantern Islands

![Make the best flight game](https://make.fun/badge/best-flight-game-20261126-0057.svg)
![Rank](https://make.fun/badge/best-flight-game-20261126-0057/airdropjepe45-svg/flight-game/rank.svg)
![Reward](https://make.fun/badge/best-flight-game-20261126-0057/airdropjepe45-svg/flight-game/reward.svg)

SKYLANE is an original 3D flight game that runs in a desktop browser from its
own files — no network requests, no build step. It is an entry in
[Make the best flight game](https://make.fun/c/best-flight-game-20261126-0057)
on [make.fun](https://make.fun).

You fly a little prop plane over a dawn archipelago: a volcano island, sand
beaches, open ocean, and one short runway strip on the main island. The
instruments are lit — airspeed and altitude on round gauges, an artificial
horizon, a compass strip, throttle, fuel and hull on the HUD.

Three missions, three different days at the office:

- **Ring Runner** — thread a course of glowing rings against the clock.
- **Island Post** — carry cargo to drop zones on four different islands.
- **Home Strip** — take off, tour the volcano, and land back on the runway.

Fuel burns with throttle (land to refuel), hard arrivals bend the airframe,
and slow flight stalls — throttle and turn discipline decide how a sortie
ends.

## Controls

- Arrow keys / WASD — pitch and roll
- Q / E — rudder
- Shift / Ctrl — throttle up / down (the mouse wheel works too)
- Mouse drag — look around from the cockpit
- C — chase / cockpit camera
- F — drop cargo (Island Post)
- P or Esc — pause

## Running it

Serve the `game/` folder with any static HTTP server and open
`game/index.html` in desktop Chrome. Everything the game loads is a file
under `game/` (the Three.js library is vendored at
`game/vendor/three.min.js`).

## Handing it in

`main.ts` at the repository root copies `game/` and `screenshots/` to the
output folder and writes `dossier.json` with the vendored make.fun library:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
