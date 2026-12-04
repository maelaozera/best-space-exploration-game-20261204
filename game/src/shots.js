// shots.js — deterministic screenshot modes driven by the URL query.
// ?shot=start shows the title screen, ?shot=play plays a real autopilot
// run from a fresh seeded world and freezes mid-mission, and ?shot=end
// plays the autopilot all the way to mission complete. Every frame is
// genuine gameplay from the same rules the player uses.

import { SCAN_RANGE, SURVEY_RANGE } from './config.js';
import { createWorld, updateWorld, surveyedPlanetCount, allPlanetsSurveyed } from './world.js';
import { createShip, applyThrust, applyGravityAndDrag, collideWithPlanets, updateSurvey } from './physics.js';
import { createGameState, simulateStep, scanNearestBody, collectPickups } from './main.js';

const FIXED_DT = 1 / 60;

// Read the shot mode from the URL; null when the player just opens the game.
export function readShotMode() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot !== 'start' && shot !== 'play' && shot !== 'end') return null;
  const seed = Number.parseInt(params.get('seed') || '1', 10);
  return { shot, seed: Number.isFinite(seed) ? seed : 1 };
}

// Build the frozen state for a screenshot mode. The autopilot steers the
// ship toward the nearest unsurveyed planet, scans when in range, surveys
// on arrival, grabs fuel and relics on the way, and heads for Farlight
// once every planet is charted.
export function buildShotState(mode) {
  const world = createWorld(mode.seed);
  const ship = createShip();
  const state = createGameState(world, ship);
  state.screen = 'title';

  if (mode.shot === 'start') {
    // Title screen over a live sector: park the ship near Vireo so the
    // cover shows a planet, the ship and the starfield behind the title.
    ship.x = world.planets[0].x + 260;
    ship.y = world.planets[0].y + 150;
    ship.angle = -Math.PI * 0.6;
    return state;
  }

  state.screen = 'play';
  const maxSteps = mode.shot === 'play' ? 60 * 95 : 60 * 60 * 14;
  for (let step = 0; step < maxSteps; step++) {
    const direction = autopilotDirection(state);
    simulateStep(state, direction, FIXED_DT, true);
    if (mode.shot === 'play' && surveyedPlanetCount(world) >= 2 && ship.data > 0) {
      // Freeze mid-mission: two planets charted, log filled, ship near a
      // third planet with the HUD, log and sector map all visible.
      if (nearestUnsurveyedPlanet(state)) break;
    }
    if (state.screen === 'win' || state.screen === 'over') break;
  }
  // The frozen frame is rendered, never updated again.
  state.frozen = true;
  return state;
}

// Autopilot: pick the current goal, steer toward it, scan in range.
function autopilotDirection(state) {
  const { world, ship } = state;
  const target = autopilotTarget(state);
  if (!target) return { x: 0, y: 0 };
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
  const stopDistance = target.radius ? target.radius + SURVEY_RANGE * 0.55 : 60;
  if (distanceToTarget < stopDistance) {
    // Hold position near the target so the survey bar fills.
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (speed < 40) return { x: 0, y: 0 };
    return { x: -ship.vx / speed, y: -ship.vy / speed };
  }
  // Scan anything scannable that comes into range on the way.
  if (distanceToTarget < SCAN_RANGE) scanNearestBody(state);
  return { x: dx / distanceToTarget, y: dy / distanceToTarget };
}

// Current autopilot goal: nearest unsurveyed planet, then Farlight,
// detouring to a fuel cache when fuel runs low, or to a relic that lies
// close to the ship's path.
function autopilotTarget(state) {
  const { world, ship } = state;
  if (ship.fuel < 35) {
    const cache = nearestFuelCache(state);
    if (cache) return cache;
  }
  for (const relic of world.relics) {
    if (relic.taken) continue;
    if (Math.hypot(relic.x - ship.x, relic.y - ship.y) < 700) return relic;
  }
  const planet = nearestUnsurveyedPlanet(state);
  if (planet) return planet;
  if (allPlanetsSurveyed(world)) return world.station;
  return null;
}

function nearestUnsurveyedPlanet(state) {
  const { world, ship } = state;
  let best = null;
  let bestDistance = Infinity;
  for (const planet of world.planets) {
    if (planet.surveyed >= 100) continue;
    const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    if (d < bestDistance) {
      best = planet;
      bestDistance = d;
    }
  }
  return best;
}

function nearestFuelCache(state) {
  const { world, ship } = state;
  let best = null;
  let bestDistance = Infinity;
  for (const cache of world.fuelCaches) {
    if (cache.taken) continue;
    const d = Math.hypot(cache.x - ship.x, cache.y - ship.y);
    if (d < bestDistance) {
      best = cache;
      bestDistance = d;
    }
  }
  return best;
}

// Re-exported so main.js can share the same helpers with the live game.
export { applyThrust, applyGravityAndDrag, collideWithPlanets, updateSurvey, updateWorld, collectPickups };
