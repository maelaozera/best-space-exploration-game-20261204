// physics.js — ship movement, gravity, collisions and survey rules.
// The ship flies with thrust and drift: velocity persists, so every route
// is a decision about where momentum carries you next.

import {
  SHIP_THRUST,
  SHIP_MAX_SPEED,
  SHIP_DRAG,
  SHIP_RADIUS,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  FUEL_BURN_PER_SECOND,
  FUEL_SURVEY_DRAIN,
  SURVEY_RANGE,
  SURVEY_RATE,
  ASTEROID_DAMAGE_SPEED,
  STORM_PUSH,
  clamp,
  distance,
  angleTo,
} from './config.js';
import { asteroidPosition } from './world.js';

export function createShip() {
  return {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT - 260,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // nose points up at launch
    thrusting: false,
    fuel: 100,
    hull: 100,
    data: 0,
    relics: 0,
    scanCooldown: 0,
    surveyTarget: null, // planet or station currently being surveyed
    surveyFlash: 0,
    invulnerable: 0, // seconds of grace after an asteroid hit
  };
}

// Apply thrust in the given unit direction, drain fuel and integrate motion.
export function applyThrust(ship, direction, dt, stormActive) {
  ship.thrusting = false;
  if (ship.fuel <= 0) return;
  if (direction.x !== 0 || direction.y !== 0) {
    ship.vx += direction.x * SHIP_THRUST * dt;
    ship.vy += direction.y * SHIP_THRUST * dt;
    ship.angle = angleTo(0, 0, direction.x, direction.y);
    ship.fuel = Math.max(0, ship.fuel - FUEL_BURN_PER_SECOND * dt);
    ship.thrusting = true;
  }
  if (stormActive) {
    // A solar storm shoves the ship sideways while it lasts.
    ship.vx += Math.cos(ship.angle + Math.PI / 2) * STORM_PUSH * dt * 0.4;
    ship.vy += Math.sin(ship.angle + Math.PI / 2) * STORM_PUSH * dt * 0.4;
  }
}

// Gentle gravity wells around the big planets, plus drag and speed cap.
export function applyGravityAndDrag(ship, world, dt) {
  for (const planet of world.planets) {
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    const pullRange = planet.radius + 380;
    if (d < pullRange && d > planet.radius + 10) {
      const strength = 26 * (1 - d / pullRange) * planet.radius / 80;
      const ax = (planet.x - ship.x) / d;
      const ay = (planet.y - ship.y) / d;
      ship.vx += ax * strength * dt;
      ship.vy += ay * strength * dt;
    }
  }
  const dragFactor = Math.max(0, 1 - SHIP_DRAG * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = clamp(ship.x, 40, WORLD_WIDTH - 40);
  ship.y = clamp(ship.y, 40, WORLD_HEIGHT - 40);
}

// Bounce off a planet's surface instead of passing through it.
export function collideWithPlanets(ship, world) {
  for (const planet of world.planets) {
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    const minDistance = planet.radius + SHIP_RADIUS;
    if (d < minDistance && d > 0.01) {
      const nx = (ship.x - planet.x) / d;
      const ny = (ship.y - planet.y) / d;
      ship.x = planet.x + nx * minDistance;
      ship.y = planet.y + ny * minDistance;
      const toward = ship.vx * nx + ship.vy * ny;
      if (toward < 0) {
        ship.vx -= 1.6 * toward * nx;
        ship.vy -= 1.6 * toward * ny;
      }
    }
  }
}

// Asteroid impacts cost hull and bounce the ship away; returns true on hit.
export function collideWithAsteroids(ship, world) {
  if (ship.invulnerable > 0) return false;
  for (const asteroid of world.asteroids) {
    const pos = asteroidPosition(world, asteroid);
    const d = distance(ship.x, ship.y, pos.x, pos.y);
    if (d < asteroid.radius + SHIP_RADIUS) {
      const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
      const nx = d > 0.01 ? (ship.x - pos.x) / d : 1;
      const ny = d > 0.01 ? (ship.y - pos.y) / d : 0;
      ship.x = pos.x + nx * (asteroid.radius + SHIP_RADIUS + 2);
      ship.y = pos.y + ny * (asteroid.radius + SHIP_RADIUS + 2);
      ship.vx = nx * 220;
      ship.vy = ny * 220;
      if (speed > ASTEROID_DAMAGE_SPEED) {
        ship.hull = Math.max(0, ship.hull - 18);
      }
      ship.invulnerable = 1.2;
      return true;
    }
  }
  return false;
}

// Survey progress: standing close to a planet or the station fills its
// survey bar. Returns the body being surveyed, or null.
export function updateSurvey(ship, world, dt) {
  ship.surveyTarget = null;
  if (ship.fuel <= 0) return null;
  const bodies = [...world.planets, world.station];
  for (const body of bodies) {
    const d = distance(ship.x, ship.y, body.x, body.y);
    if (d < body.radius + SURVEY_RANGE && body.surveyed < 100) {
      body.surveyed = Math.min(100, body.surveyed + SURVEY_RATE * dt);
      ship.fuel = Math.max(0, ship.fuel - FUEL_SURVEY_DRAIN * dt);
      ship.surveyTarget = body;
      return body;
    }
  }
  return null;
}

// Nearest body inside scan range, for the scan action and mouse clicks.
export function nearestScannableBody(ship, world, range) {
  let best = null;
  let bestDistance = range;
  for (const body of [...world.planets, world.station]) {
    if (body.scanned) continue;
    const d = distance(ship.x, ship.y, body.x, body.y);
    if (d < bestDistance) {
      best = body;
      bestDistance = d;
    }
  }
  return best;
}

// Speed in px/s, for the HUD velocity readout.
export function shipSpeed(ship) {
  return Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
}
