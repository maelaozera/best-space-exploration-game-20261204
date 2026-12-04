// world.js — procedural generation of the star sector.
// Builds planets, the derelict station, the asteroid belt, fuel caches,
// relics, the parallax starfield and nebulae from a single seed, so the
// same seed always yields the same sector for screenshots and replays.

import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  makeRng,
  pick,
} from './config.js';

// Fixed planet roster: name, colour, size, kind and home position.
// Positions are hand-placed so the map always reads as a spread of places
// worth reaching, while small details (moons, rings) vary with the seed.
const PLANET_ROSTER = [
  { name: 'Vireo', kind: 'jungle world', color: '#4fae5f', radius: 92, x: 850, y: 640 },
  { name: 'Kestrel', kind: 'desert world', color: '#e08a3c', radius: 70, x: 2150, y: 470 },
  { name: 'Thalassa', kind: 'ocean world', color: '#3f8fd2', radius: 112, x: 3350, y: 880 },
  { name: 'Morrow', kind: 'twilight world', color: '#8a5fc0', radius: 62, x: 640, y: 2150 },
  { name: 'Cinder', kind: 'volcanic world', color: '#d84a3a', radius: 82, x: 2450, y: 2350 },
  { name: 'Halcyon', kind: 'ice world', color: '#a8d8ea', radius: 76, x: 3650, y: 2450 },
];

const RELIC_NAMES = ['Star Chart of the First Cartographers', 'Choir Crystal', 'Anchor of the Lost Fleet'];

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    time: 0,
    stormTimer: 0,
    stormActive: false,
    planets: [],
    station: null,
    asteroids: [],
    fuelCaches: [],
    relics: [],
    stars: [],
    nebulae: [],
    particles: [],
    scanWaves: [],
  };

  for (const spec of PLANET_ROSTER) {
    world.planets.push({
      name: spec.name,
      kind: spec.kind,
      color: spec.color,
      radius: spec.radius,
      x: spec.x,
      y: spec.y,
      surveyed: 0, // 0..100 progress
      scanned: false,
      discovered: false,
      hasRing: rng() < 0.35,
      ringTilt: rng() * Math.PI,
      moonAngle: rng() * Math.PI * 2,
      moonDistance: spec.radius + 46 + rng() * 30,
      moonRadius: 8 + rng() * 7,
      spin: rng() * Math.PI * 2,
      detailSeed: rng(),
    });
  }

  // The derelict survey station Farlight, the mission's final site.
  world.station = {
    name: 'Farlight',
    kind: 'derelict station',
    x: 1850,
    y: 1480,
    radius: 46,
    surveyed: 0,
    scanned: false,
    discovered: false,
    spin: 0,
  };

  // Asteroid belt: a slow ring of rocks around the sector centre.
  const beltCenterX = WORLD_WIDTH / 2;
  const beltCenterY = WORLD_HEIGHT / 2;
  for (let i = 0; i < 46; i++) {
    const angle = rng() * Math.PI * 2;
    const orbit = 780 + rng() * 420;
    world.asteroids.push({
      angle,
      orbit,
      orbitSpeed: (0.02 + rng() * 0.03) * (rng() < 0.5 ? 1 : -1),
      radius: 10 + rng() * 22,
      spin: rng() * Math.PI * 2,
      spinSpeed: (rng() - 0.5) * 0.8,
      vertices: 7 + Math.floor(rng() * 4),
      wobble: 0.75 + rng() * 0.5,
    });
  }

  // Drifting fuel caches, placed away from planet surfaces.
  for (let i = 0; i < 10; i++) {
    let x = 0;
    let y = 0;
    let clear = false;
    while (!clear) {
      x = 260 + rng() * (WORLD_WIDTH - 520);
      y = 260 + rng() * (WORLD_HEIGHT - 520);
      clear = world.planets.every((p) => {
        const dx = p.x - x;
        const dy = p.y - y;
        return Math.sqrt(dx * dx + dy * dy) > p.radius + 220;
      });
    }
    world.fuelCaches.push({ x, y, radius: 16, taken: false, bob: rng() * Math.PI * 2 });
  }

  // Three relics hidden near the belt, a volcanic world and the far corner.
  const relicSpots = [
    { x: beltCenterX - 1080, y: beltCenterY - 420 },
    { x: 2620, y: 2620 },
    { x: 3500, y: 420 },
  ];
  relicSpots.forEach((spot, index) => {
    world.relics.push({
      name: RELIC_NAMES[index],
      x: spot.x,
      y: spot.y,
      radius: 18,
      taken: false,
      bob: rng() * Math.PI * 2,
    });
  });

  // Three parallax star layers plus soft nebula blobs for depth.
  for (let layer = 0; layer < 3; layer++) {
    const count = 90 - layer * 22;
    for (let i = 0; i < count; i++) {
      world.stars.push({
        x: rng() * WORLD_WIDTH,
        y: rng() * WORLD_HEIGHT,
        layer,
        size: 0.6 + rng() * (1.6 - layer * 0.4),
        twinkle: rng() * Math.PI * 2,
        color: pick(rng, ['#ffffff', '#cfe4ff', '#ffe9c4', '#ffb3a0']),
      });
    }
  }
  const nebulaColors = ['#1c2f6e', '#3a1c5e', '#0e4a4a', '#5e1c2e'];
  for (let i = 0; i < 7; i++) {
    world.nebulae.push({
      x: rng() * WORLD_WIDTH,
      y: rng() * WORLD_HEIGHT,
      radius: 420 + rng() * 420,
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  return world;
}

// Advance the sector clock: storm cycle, asteroid orbits, moon drift.
export function updateWorld(world, dt) {
  world.time += dt;
  world.stormTimer += dt;
  const cycle = world.stormTimer % 48;
  world.stormActive = cycle > 38 && cycle <= 48;
  for (const asteroid of world.asteroids) {
    asteroid.angle += asteroid.orbitSpeed * dt;
    asteroid.spin += asteroid.spinSpeed * dt;
  }
  for (const planet of world.planets) {
    planet.spin += dt * 0.02;
    planet.moonAngle += dt * 0.08;
  }
  world.station.spin += dt * 0.15;
  for (const cache of world.fuelCaches) cache.bob += dt * 1.4;
  for (const relic of world.relics) relic.bob += dt * 1.1;
}

// Asteroid world position from its orbit angle.
export function asteroidPosition(world, asteroid) {
  const beltCenterX = WORLD_WIDTH / 2;
  const beltCenterY = WORLD_HEIGHT / 2;
  return {
    x: beltCenterX + Math.cos(asteroid.angle) * asteroid.orbit,
    y: beltCenterY + Math.sin(asteroid.angle) * asteroid.orbit * 0.78,
  };
}

// Count helpers used by the HUD and the mission-complete check.
export function surveyedPlanetCount(world) {
  return world.planets.filter((planet) => planet.surveyed >= 100).length;
}

export function allPlanetsSurveyed(world) {
  return surveyedPlanetCount(world) === world.planets.length;
}

export function collectedRelicCount(world) {
  return world.relics.filter((relic) => relic.taken).length;
}
