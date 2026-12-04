// main.js — game state, the main loop, and the shared simulation step.
// The same simulateStep drives the live game and the deterministic
// screenshot autopilot in shots.js, so every screenshot is real gameplay.

import {
  VIEW_WIDTH,
  VIEW_HEIGHT,
  FUEL_START,
  FUEL_SCAN_COST,
  FUEL_CACHE_VALUE,
  SCAN_RANGE,
  DATA_PER_PLANET,
  DATA_PER_RELIC,
  DATA_PER_STATION,
  clamp,
  distance,
} from './config.js';
import { createWorld, updateWorld, allPlanetsSurveyed } from './world.js';
import {
  createShip,
  applyThrust,
  applyGravityAndDrag,
  collideWithPlanets,
  collideWithAsteroids,
  updateSurvey,
  nearestScannableBody,
} from './physics.js';
import { createInput, thrustDirection, wasPressed, consumePresses } from './input.js';
import {
  createAudio,
  ensureAudio,
  toggleMute,
  playScanPing,
  playDiscoveryChime,
  playImpactThud,
  playPickupBlip,
  startThrustSound,
  stopThrustSound,
  startAmbientDrone,
} from './audio.js';
import { renderFrame, endStats, cameraFor } from './render.js';
import { readShotMode, buildShotState } from './shots.js';

// One game state object, shared by the loop, the renderer and the shots.
export function createGameState(world, ship) {
  return {
    world,
    ship,
    screen: 'title', // title | play | paused | over | win
    log: [],
    elapsed: 0,
    time: 0,
    frozen: false, // screenshot modes render but never advance
    bestScore: loadBestScore(),
    muted: false,
    stormAnnounced: false,
    audio: createAudio(),
  };
}

// Append a line to the discovery log (kept to the last 40 entries).
export function addLog(state, text, kind) {
  state.log.push({ text, kind: kind || 'info' });
  if (state.log.length > 40) state.log.shift();
}

// Scan the nearest unscanned body in range, or the body under a click.
// Reveals its kind, costs fuel, and writes the discovery into the log.
export function scanNearestBody(state) {
  const body = nearestScannableBody(state.ship, state.world, SCAN_RANGE);
  if (body) scanBody(state, body);
}

export function scanBody(state, body) {
  const { ship, world } = state;
  if (ship.scanCooldown > 0 || ship.fuel < FUEL_SCAN_COST || body.scanned) return false;
  body.scanned = true;
  ship.fuel = Math.max(0, ship.fuel - FUEL_SCAN_COST);
  ship.scanCooldown = 1.0;
  world.scanWaves.push({ x: body.x, y: body.y, range: SCAN_RANGE, life: 1.2, maxLife: 1.2 });
  addLog(state, `Scan: ${body.name} — ${body.kind}.`, 'info');
  if (!state.frozen) playScanPing(state.audio);
  return true;
}

// Pick up fuel caches and relics the ship drifts over.
export function collectPickups(state) {
  const { world, ship } = state;
  for (const cache of world.fuelCaches) {
    if (cache.taken) continue;
    if (distance(ship.x, ship.y, cache.x, cache.y) < 42) {
      cache.taken = true;
      ship.fuel = Math.min(100, ship.fuel + FUEL_CACHE_VALUE);
      addLog(state, `Fuel cache secured: +${FUEL_CACHE_VALUE} fuel.`, 'info');
      if (!state.frozen) playPickupBlip(state.audio);
    }
  }
  for (const relic of world.relics) {
    if (relic.taken) continue;
    if (distance(ship.x, ship.y, relic.x, relic.y) < 44) {
      relic.taken = true;
      ship.relics += 1;
      ship.data += DATA_PER_RELIC;
      addLog(state, `Relic recovered: ${relic.name} (+${DATA_PER_RELIC} data).`, 'relic');
      if (!state.frozen) playDiscoveryChime(state.audio);
    }
  }
}

// One fixed simulation step. `direction` is a unit thrust vector (or zero
// for coasting). `silent` skips audio, for the screenshot autopilot.
export function simulateStep(state, direction, dt, silent) {
  const { world, ship } = state;
  state.time += dt;
  if (state.screen === 'play') state.elapsed += dt;
  updateWorld(world, dt);

  applyThrust(ship, direction, dt, world.stormActive);
  applyGravityAndDrag(ship, world, dt);
  collideWithPlanets(ship, world);
  if (collideWithAsteroids(ship, world)) {
    addLog(state, 'Hull impact — asteroid strike!', 'warn');
    if (!silent) playImpactThud(state.audio);
  }

  // Survey progress; a completed survey pays out data and logs the find.
  const surveyed = updateSurvey(ship, world, dt);
  if (surveyed && surveyed.surveyed >= 100 && !surveyed.discovered) {
    surveyed.discovered = true;
    const isStation = surveyed === world.station;
    const reward = isStation ? DATA_PER_STATION : DATA_PER_PLANET;
    ship.data += reward;
    addLog(
      state,
      isStation
        ? `Farlight station charted (+${reward} data). Mission complete!`
        : `${surveyed.name} fully surveyed (+${reward} data).`,
      'info',
    );
    if (!silent) playDiscoveryChime(state.audio);
  }

  collectPickups(state);

  // Thruster particles trail behind the ship while it burns.
  if (ship.thrusting) {
    for (let i = 0; i < 2; i++) {
      world.particles.push({
        x: ship.x - Math.cos(ship.angle) * 16 + (Math.random() - 0.5) * 8,
        y: ship.y - Math.sin(ship.angle) * 16 + (Math.random() - 0.5) * 8,
        vx: -Math.cos(ship.angle) * 60,
        vy: -Math.sin(ship.angle) * 60,
        life: 0.5,
        maxLife: 0.5,
        size: 2 + Math.random() * 2,
        color: Math.random() < 0.5 ? '#ffd166' : '#ff8a5a',
      });
    }
  }
  updateParticles(world, dt);
  updateScanWaves(world, dt);

  // Solar storm warning, once per storm.
  if (world.stormActive && !state.stormAnnounced) {
    state.stormAnnounced = true;
    addLog(state, 'Solar storm! Radiation surge pushing the ship.', 'warn');
  }
  if (!world.stormActive) state.stormAnnounced = false;

  ship.scanCooldown = Math.max(0, ship.scanCooldown - dt);
  ship.invulnerable = Math.max(0, ship.invulnerable - dt);

  // Mission complete: every planet charted and Farlight surveyed.
  if (world.station.surveyed >= 100 && state.screen === 'play') {
    state.screen = 'win';
    saveBestScore(state);
    return;
  }
  // Out of fuel or hull: the run ends.
  if ((ship.fuel <= 0 || ship.hull <= 0) && state.screen === 'play') {
    state.screen = 'over';
    saveBestScore(state);
  }
}

function updateParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const particle = world.particles[i];
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    if (particle.life <= 0) world.particles.splice(i, 1);
  }
  if (world.particles.length > 400) world.particles.splice(0, world.particles.length - 400);
}

function updateScanWaves(world, dt) {
  for (let i = world.scanWaves.length - 1; i >= 0; i--) {
    world.scanWaves[i].life -= dt;
    if (world.scanWaves[i].life <= 0) world.scanWaves.splice(i, 1);
  }
}

// --- persistence of the best score (guarded; the game works without it) ---

function loadBestScore() {
  try {
    return Number.parseInt(window.localStorage.getItem('farlight-best') || '0', 10) || 0;
  } catch (error) {
    return 0;
  }
}

function saveBestScore(state) {
  const score = endStats(state).score;
  if (score <= state.bestScore) return;
  state.bestScore = score;
  try {
    window.localStorage.setItem('farlight-best', String(score));
  } catch (error) {
    // Storage unavailable; the score still shows on the end screen.
  }
}

// --- live game boot (only in a browser) -----------------------------------

function boot() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const ctx = canvas.getContext('2d');
  const input = createInput(canvas);

  const shotMode = readShotMode();
  let state;
  if (shotMode) {
    state = buildShotState(shotMode);
  } else {
    const seed = (Date.now() % 2147483647) || 1;
    state = createGameState(createWorld(seed), createShip());
    addLog(state, 'Survey ship Farlight-7 launched. Chart the sector.', 'info');
  }

  let lastTime = performance.now();

  function frame(now) {
    const dt = clamp((now - lastTime) / 1000, 0, 0.05);
    lastTime = now;
    if (!state.frozen) updateLiveGame(state, input, dt);
    renderFrame(ctx, state);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

function updateLiveGame(state, input, dt) {
  const { ship } = state;
  ensureAudio(state.audio);

  if (state.screen === 'title') {
    if (wasPressed(input, 'Enter')) {
      state.screen = 'play';
      startAmbientDrone(state.audio);
      addLog(state, 'Survey run started. Find all 6 planets, then Farlight.', 'info');
    }
    consumePresses(input);
    return;
  }

  if (state.screen === 'over' || state.screen === 'win') {
    if (wasPressed(input, 'Enter') || wasPressed(input, 'KeyR')) restartGame(state);
    consumePresses(input);
    return;
  }

  if (wasPressed(input, 'KeyP')) {
    state.screen = state.screen === 'paused' ? 'play' : 'paused';
  }
  if (wasPressed(input, 'KeyM')) {
    state.muted = toggleMute(state.audio);
    addLog(state, state.muted ? 'Audio muted.' : 'Audio on.', 'info');
  }
  if (wasPressed(input, 'KeyR')) restartGame(state);
  if (state.screen === 'paused') {
    stopThrustSound(state.audio);
    consumePresses(input);
    return;
  }

  // Thrust from keys; Space brakes hard against drift.
  let direction = thrustDirection(input);
  if (wasPressed(input, 'KeyE')) scanNearestBody(state);
  if (input.keys.has('Space')) {
    const brake = Math.max(0, 1 - 3.2 * dt);
    ship.vx *= brake;
    ship.vy *= brake;
    direction = { x: 0, y: 0 };
  }
  // Click a body to scan it (click position is in screen pixels).
  if (input.clicked) {
    const camera = cameraFor(ship);
    const worldX = input.clickX + camera.x;
    const worldY = input.clickY + camera.y;
    for (const body of [...state.world.planets, state.world.station]) {
      if (distance(worldX, worldY, body.x, body.y) < body.radius + 60) {
        scanBody(state, body);
        break;
      }
    }
  }

  simulateStep(state, direction, dt, false);
  if (ship.thrusting) startThrustSound(state.audio);
  else stopThrustSound(state.audio);
  consumePresses(input);
}

function restartGame(state) {
  const seed = (Date.now() % 2147483647) || 1;
  const fresh = createGameState(createWorld(seed), createShip());
  fresh.bestScore = state.bestScore;
  fresh.screen = 'play';
  Object.assign(state, fresh);
  state.audio = fresh.audio;
  addLog(state, 'New survey run started. Chart the sector.', 'info');
}

// Boot only where a document exists, so the simulation stays importable
// from Node for headless checks of the screenshot autopilot.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  boot();
}
