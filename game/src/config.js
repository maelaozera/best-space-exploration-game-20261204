// config.js — constants, seeded random generator and small math helpers.
// Every tunable number of FARLIGHT SURVEY lives here so the rest of the
// code can stay focused on behaviour, not magic numbers.

// Canvas size of the play field (the game is fixed at 1280x720).
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

// Size of the star sector the ship explores, in world pixels.
export const WORLD_WIDTH = 4200;
export const WORLD_HEIGHT = 3000;

// Ship handling.
export const SHIP_THRUST = 300; // px per second squared
export const SHIP_MAX_SPEED = 330; // px per second
export const SHIP_DRAG = 0.25; // velocity damping per second
export const SHIP_RADIUS = 14;

// Fuel economy: thrust burns fuel, scanning costs a flat amount.
export const FUEL_START = 100;
export const FUEL_BURN_PER_SECOND = 2.2;
export const FUEL_SCAN_COST = 2;
export const FUEL_CACHE_VALUE = 30;
export const FUEL_SURVEY_DRAIN = 0.4; // per second while surveying

// Survey and scan ranges, in world pixels.
export const SCAN_RANGE = 720;
export const SURVEY_RANGE = 170; // measured from the planet surface
export const SURVEY_RATE = 26; // progress points per second
export const SCAN_COOLDOWN = 1.0; // seconds

// Scoring.
export const DATA_PER_PLANET = 100;
export const DATA_PER_RELIC = 150;
export const DATA_PER_STATION = 200;
export const TIME_BONUS_PER_SECOND = 2; // bonus for finishing fast
export const FUEL_BONUS_MULTIPLIER = 5; // points per fuel unit left

// Hazards.
export const STORM_PERIOD = 48; // seconds between solar storms
export const STORM_DURATION = 10; // seconds a storm lasts
export const STORM_PUSH = 90; // px per second squared during a storm
export const ASTEROID_DAMAGE_SPEED = 240; // impact speed that hurts

// Palette for the sector, shared by world generation and rendering.
export const PALETTE = {
  spaceTop: '#050914',
  spaceBottom: '#0b1030',
  hudPanel: 'rgba(8, 18, 38, 0.82)',
  hudBorder: '#2e5f8a',
  hudText: '#cfe8ff',
  hudDim: '#7fa8c9',
  fuelFull: '#59d67a',
  fuelLow: '#ff5a4e',
  dataGold: '#ffd166',
  relicViolet: '#c77dff',
  scanWave: '#7ef0ff',
};

// Deterministic random generator (mulberry32) so screenshot modes and
// replays with the same seed build the exact same sector.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Clamp a value into [min, max].
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

// Euclidean distance between two points.
export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

// Angle from point A to point B, in radians.
export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

// Shortest signed difference between two angles, in [-PI, PI].
export function angleDifference(from, to) {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// Pick an element from an array with the seeded generator.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
