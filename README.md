# Farlight Survey

[![Make.fun competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/maelaozera/best-space-exploration-game-20261204/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/maelaozera/best-space-exploration-game-20261204/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

**Farlight Survey** is a complete, original space exploration game that runs
offline in a desktop browser. You pilot the survey ship *Farlight-7* across
a procedurally generated star sector: six named planets to chart, three
ancient relics to recover, and the derelict station Farlight waiting at the
end of the run.

## How to play

- **WASD / arrow keys** — thrust. The ship flies with real inertia and drift,
  so every burn is a decision.
- **E or click a planet** — scan it to reveal what kind of world it is.
- **Fly close to a planet** — hold position to survey it and bank its data.
- **Space** — brake hard against drift.
- **P** — pause. **M** — mute. **Enter / R** — start again.

Fuel is finite. Thrust burns it, scanning costs it, and surveying drains it —
so the route you choose matters. Fuel caches drift through the sector, but
asteroid belts bite and solar storms shove the ship sideways. Survey all six
planets, then reach and survey the derelict station Farlight before the tanks
run dry. Your score is data collected, plus bonuses for relics, speed, and
fuel left over.

## Run it locally

```sh
node serve.ts
```

Then open <http://localhost:8080> in desktop Chrome. No build step, no
network requests: the game is static files under `game/`, and all art is
drawn on canvas while all sound is synthesized with WebAudio.

## Structure

- `game/src/config.js` — constants, seeded RNG and math helpers
- `game/src/input.js` — keyboard and mouse state
- `game/src/audio.js` — synthesized sound effects and ambient drone
- `game/src/world.js` — procedural sector generation
- `game/src/physics.js` — thrust, gravity, collisions and survey rules
- `game/src/render.js` — canvas drawing, HUD, log, minimap and screens
- `game/src/shots.js` — deterministic screenshot modes (`?shot=start|play|end`)
- `game/src/main.js` — game state, main loop and the shared simulation step

## License

MIT — see [LICENSE](LICENSE).
