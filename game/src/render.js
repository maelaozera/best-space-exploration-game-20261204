// render.js — all canvas drawing: the sector, the ship, the HUD, the
// discovery log, the minimap, and the title / pause / end screens.
// Drawing is split into small named helpers so each one does one job.

import {
  VIEW_WIDTH,
  VIEW_HEIGHT,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  SHIP_RADIUS,
  PALETTE,
  clamp,
  distance,
} from './config.js';
import { asteroidPosition, surveyedPlanetCount, allPlanetsSurveyed } from './world.js';

// Camera follows the ship, clamped so it never shows outside the sector.
export function cameraFor(ship) {
  const x = clamp(ship.x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH);
  const y = clamp(ship.y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT);
  return { x, y };
}

// Main frame render. `state` carries world, ship, log, ui flags and time.
export function renderFrame(ctx, state) {
  const { world, ship } = state;
  const camera = cameraFor(ship);
  drawSpaceBackground(ctx, world, camera);
  drawNebulae(ctx, world, camera);
  drawFuelCaches(ctx, world, camera);
  drawRelics(ctx, world, camera);
  drawPlanets(ctx, world, camera);
  drawStation(ctx, world, camera);
  drawAsteroids(ctx, world, camera);
  drawScanWaves(ctx, world, camera);
  drawParticles(ctx, world, camera);
  drawShip(ctx, ship, camera, state.time);
  drawHud(ctx, state);
  drawLogPanel(ctx, state);
  drawMinimap(ctx, state);
  if (state.screen === 'title') drawTitleScreen(ctx, state);
  if (state.screen === 'paused') drawPausedOverlay(ctx);
  if (state.screen === 'over') drawEndScreen(ctx, state, false);
  if (state.screen === 'win') drawEndScreen(ctx, state, true);
}

function drawSpaceBackground(ctx, world, camera) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  gradient.addColorStop(0, PALETTE.spaceTop);
  gradient.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  for (const star of world.stars) {
    const parallax = 1 - star.layer * 0.22;
    const sx = star.x * parallax - camera.x * parallax;
    const sy = star.y * parallax - camera.y * parallax;
    if (sx < -4 || sx > VIEW_WIDTH + 4 || sy < -4 || sy > VIEW_HEIGHT + 4) continue;
    const twinkle = 0.55 + 0.45 * Math.sin(world.time * 1.6 + star.twinkle);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = star.color;
    ctx.fillRect(sx, sy, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawNebulae(ctx, world, camera) {
  for (const nebula of world.nebulae) {
    const sx = nebula.x - camera.x;
    const sy = nebula.y - camera.y;
    if (sx < -nebula.radius || sx > VIEW_WIDTH + nebula.radius) continue;
    if (sy < -nebula.radius || sy > VIEW_HEIGHT + nebula.radius) continue;
    const gradient = ctx.createRadialGradient(sx, sy, 0, sx, sy, nebula.radius);
    gradient.addColorStop(0, nebula.color + '55');
    gradient.addColorStop(1, nebula.color + '00');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(sx, sy, nebula.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlanets(ctx, world, camera) {
  for (const planet of world.planets) {
    const sx = planet.x - camera.x;
    const sy = planet.y - camera.y;
    if (sx < -planet.radius - 160 || sx > VIEW_WIDTH + planet.radius + 160) continue;
    if (sy < -planet.radius - 160 || sy > VIEW_HEIGHT + planet.radius + 160) continue;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, planet.radius * 0.7, sx, sy, planet.radius * 1.5);
    glow.addColorStop(0, planet.color + '44');
    glow.addColorStop(1, planet.color + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius * 1.5, 0, Math.PI * 2);
    ctx.fill();
    // Body with a light-side gradient and a dark limb.
    const body = ctx.createRadialGradient(
      sx - planet.radius * 0.35, sy - planet.radius * 0.4, planet.radius * 0.1,
      sx, sy, planet.radius,
    );
    body.addColorStop(0, lighten(planet.color));
    body.addColorStop(0.55, planet.color);
    body.addColorStop(1, '#0a0e1e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface bands that drift slowly with the planet's spin.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    for (let band = 0; band < 3; band++) {
      const offset = ((planet.spin * 12 + band * 47) % (planet.radius * 2)) - planet.radius;
      ctx.beginPath();
      ctx.moveTo(sx - planet.radius, sy + offset * 0.5);
      ctx.bezierCurveTo(sx - planet.radius * 0.3, sy + offset * 0.5 - 18, sx + planet.radius * 0.3, sy + offset * 0.5 + 18, sx + planet.radius, sy + offset * 0.5);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // Ring for ringed worlds.
    if (planet.hasRing) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(planet.ringTilt);
      ctx.strokeStyle = planet.color + 'aa';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, planet.radius * 1.7, planet.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Orbiting moon.
    const moonX = sx + Math.cos(planet.moonAngle) * planet.moonDistance;
    const moonY = sy + Math.sin(planet.moonAngle) * planet.moonDistance;
    ctx.fillStyle = '#b8c4d4';
    ctx.beginPath();
    ctx.arc(moonX, moonY, planet.moonRadius, 0, Math.PI * 2);
    ctx.fill();
    drawPlanetLabel(ctx, planet, sx, sy);
    drawSurveyRing(ctx, planet, sx, sy);
  }
}

function drawPlanetLabel(ctx, planet, sx, sy) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = planet.surveyed >= 100 ? '#8dff9e' : '#ffffff';
  ctx.fillText(planet.name.toUpperCase(), sx, sy - planet.radius - 34);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3e2';
  const status = planet.surveyed >= 100 ? 'SURVEYED 100%' : planet.scanned ? `${planet.kind} — ${Math.floor(planet.surveyed)}% surveyed` : 'UNKNOWN — press E to scan';
  ctx.fillText(status, sx, sy - planet.radius - 16);
}

function drawSurveyRing(ctx, body, sx, sy) {
  if (body.surveyed <= 0 || body.surveyed >= 100) return;
  ctx.strokeStyle = '#7ef0ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sx, sy, body.radius + 12, -Math.PI / 2, -Math.PI / 2 + (body.surveyed / 100) * Math.PI * 2);
  ctx.stroke();
}

function drawStation(ctx, world, camera) {
  const station = world.station;
  const sx = station.x - camera.x;
  const sy = station.y - camera.y;
  if (sx < -120 || sx > VIEW_WIDTH + 120 || sy < -120 || sy > VIEW_HEIGHT + 120) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(station.spin);
  ctx.strokeStyle = '#d8b25a';
  ctx.lineWidth = 3;
  ctx.strokeRect(-34, -10, 68, 20);
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.lineTo(-58, -22);
  ctx.moveTo(-34, 0);
  ctx.lineTo(-58, 22);
  ctx.moveTo(34, 0);
  ctx.lineTo(58, -18);
  ctx.moveTo(34, 0);
  ctx.lineTo(58, 18);
  ctx.stroke();
  ctx.fillStyle = '#ff5a4e';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = station.surveyed >= 100 ? '#8dff9e' : '#ffd166';
  ctx.fillText('FARLIGHT STATION', sx, sy - 72);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3e2';
  ctx.fillText(station.scanned ? 'derelict station — survey to finish the mission' : 'DERELICT — press E to scan', sx, sy - 54);
  drawSurveyRing(ctx, station, sx, sy);
}

function drawAsteroids(ctx, world, camera) {
  ctx.fillStyle = '#8d97a8';
  ctx.strokeStyle = '#5c6675';
  ctx.lineWidth = 2;
  for (const asteroid of world.asteroids) {
    const pos = asteroidPosition(world, asteroid);
    const sx = pos.x - camera.x;
    const sy = pos.y - camera.y;
    if (sx < -60 || sx > VIEW_WIDTH + 60 || sy < -60 || sy > VIEW_HEIGHT + 60) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(asteroid.spin);
    ctx.beginPath();
    for (let v = 0; v < asteroid.vertices; v++) {
      const angle = (v / asteroid.vertices) * Math.PI * 2;
      const r = asteroid.radius * (0.8 + 0.35 * Math.abs(Math.sin(v * 2.7 + asteroid.wobble)));
      if (v === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawFuelCaches(ctx, world, camera) {
  for (const cache of world.fuelCaches) {
    if (cache.taken) continue;
    const sx = cache.x - camera.x;
    const sy = cache.y - camera.y + Math.sin(cache.bob) * 4;
    if (sx < -40 || sx > VIEW_WIDTH + 40 || sy < -40 || sy > VIEW_HEIGHT + 40) continue;
    ctx.fillStyle = '#59d67a';
    ctx.beginPath();
    ctx.arc(sx, sy, cache.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b2a16';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('F', sx, sy + 5);
    ctx.strokeStyle = '#59d67a88';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, cache.radius + 6 + Math.sin(cache.bob * 2) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRelics(ctx, world, camera) {
  for (const relic of world.relics) {
    if (relic.taken) continue;
    const sx = relic.x - camera.x;
    const sy = relic.y - camera.y + Math.sin(relic.bob) * 5;
    if (sx < -40 || sx > VIEW_WIDTH + 40 || sy < -40 || sy > VIEW_HEIGHT + 40) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(relic.bob * 0.7) * 0.3);
    ctx.fillStyle = '#c77dff';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawScanWaves(ctx, world, camera) {
  for (const wave of world.scanWaves) {
    const sx = wave.x - camera.x;
    const sy = wave.y - camera.y;
    const progress = 1 - wave.life / wave.maxLife;
    ctx.strokeStyle = `rgba(126, 240, 255, ${0.8 * (1 - progress)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 20 + progress * wave.range, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticles(ctx, world, camera) {
  for (const particle of world.particles) {
    const sx = particle.x - camera.x;
    const sy = particle.y - camera.y;
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(sx, sy, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawShip(ctx, ship, camera, time) {
  const sx = ship.x - camera.x;
  const sy = ship.y - camera.y;
  const blink = ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
  if (blink) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  // Thruster flame.
  if (ship.thrusting) {
    const flame = 16 + Math.random() * 10;
    const gradient = ctx.createLinearGradient(0, 10, 0, 10 + flame);
    gradient.addColorStop(0, '#ffd166');
    gradient.addColorStop(1, '#ff5a4e00');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(0, 10 + flame);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a survey-ship silhouette with a gold stripe and glass canopy.
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(11, 12);
  ctx.lineTo(5, 8);
  ctx.lineTo(0, 12);
  ctx.lineTo(-5, 8);
  ctx.lineTo(-11, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2e5f8a';
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, 6);
  ctx.lineTo(8, 6);
  ctx.stroke();
  ctx.restore();
  // Soft engine glow under the ship.
  ctx.fillStyle = 'rgba(126, 240, 255, 0.18)';
  ctx.beginPath();
  ctx.arc(sx, sy, SHIP_RADIUS + 10, 0, Math.PI * 2);
  ctx.fill();
}

// --- HUD, log, minimap and screens ---------------------------------------

function drawHud(ctx, state) {
  const { ship, world } = state;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  roundRect(ctx, 12, 12, 460, 96, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('FARLIGHT SURVEY', 26, 36);
  // Fuel gauge.
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('FUEL', 26, 58);
  const fuelWidth = 220;
  ctx.fillStyle = '#12263f';
  ctx.fillRect(78, 46, fuelWidth, 14);
  ctx.fillStyle = ship.fuel > 25 ? PALETTE.fuelFull : PALETTE.fuelLow;
  ctx.fillRect(78, 46, fuelWidth * (ship.fuel / 100), 14);
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.strokeRect(78, 46, fuelWidth, 14);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(ship.fuel)}`, 306, 59);
  // Data and relics, big and readable.
  ctx.fillStyle = PALETTE.dataGold;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`DATA  ${ship.data}`, 26, 88);
  ctx.fillStyle = PALETTE.relicViolet;
  ctx.fillText(`RELICS  ${ship.relics}/3`, 170, 88);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`PLANETS  ${surveyedPlanetCount(world)}/6`, 300, 88);
  // Hull + velocity + clock, top centre.
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, 500, 12, 280, 44, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const speed = Math.round(Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy));
  ctx.fillText(`HULL ${Math.ceil(ship.hull)}%   SPEED ${speed}   TIME ${formatTime(state.elapsed)}`, 640, 40);
  // Storm warning banner.
  if (world.stormActive) {
    ctx.fillStyle = 'rgba(255, 90, 78, 0.9)';
    roundRect(ctx, 500, 64, 280, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('SOLAR STORM — HOLD ON', 640, 84);
  }
  // Mission objective line, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 14px system-ui, sans-serif';
  const objective = state.screen === 'win'
    ? 'MISSION COMPLETE'
    : allPlanetsSurveyed(world)
      ? 'ALL PLANETS SURVEYED — REACH FARLIGHT'
      : `SURVEY ${6 - surveyedPlanetCount(world)} MORE PLANET${surveyedPlanetCount(world) === 5 ? '' : 'S'}, THEN FARLIGHT`;
  ctx.fillText(`MISSION: ${objective}`, VIEW_WIDTH - 24, 34);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('WASD thrust · E scan · Space brake · P pause · M mute', VIEW_WIDTH - 24, 54);
  // Survey progress bar while surveying.
  if (ship.surveyTarget) {
    const body = ship.surveyTarget;
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, VIEW_WIDTH / 2 - 190, VIEW_HEIGHT - 84, 380, 52, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SURVEYING ${body.name.toUpperCase()} — ${Math.floor(body.surveyed)}%`, VIEW_WIDTH / 2, VIEW_HEIGHT - 62);
    ctx.fillStyle = '#12263f';
    ctx.fillRect(VIEW_WIDTH / 2 - 170, VIEW_HEIGHT - 50, 340, 10);
    ctx.fillStyle = '#7ef0ff';
    ctx.fillRect(VIEW_WIDTH / 2 - 170, VIEW_HEIGHT - 50, 340 * (body.surveyed / 100), 10);
  }
}

function drawLogPanel(ctx, state) {
  const panelX = VIEW_WIDTH - 296;
  const panelY = 76;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudBorder;
  roundRect(ctx, panelX, panelY, 272, 210, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dataGold;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('DISCOVERY LOG', panelX + 14, panelY + 22);
  ctx.font = '12px system-ui, sans-serif';
  const entries = state.log.slice(-7);
  entries.forEach((entry, index) => {
    ctx.fillStyle = entry.kind === 'relic' ? PALETTE.relicViolet : entry.kind === 'warn' ? '#ff8a7a' : PALETTE.hudText;
    ctx.fillText(truncate(entry.text, 40), panelX + 14, panelY + 46 + index * 22);
  });
  if (entries.length === 0) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('No discoveries yet. Scan a planet!', panelX + 14, panelY + 46);
  }
}

function drawMinimap(ctx, state) {
  const { world, ship } = state;
  const mapX = VIEW_WIDTH - 296;
  const mapY = VIEW_HEIGHT - 176;
  const mapW = 272;
  const mapH = 152;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudBorder;
  roundRect(ctx, mapX, mapY, mapW, mapH, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR MAP', mapX + 10, mapY + 16);
  const scaleX = (mapW - 20) / WORLD_WIDTH;
  const scaleY = (mapH - 30) / WORLD_HEIGHT;
  const toMap = (x, y) => ({ x: mapX + 10 + x * scaleX, y: mapY + 22 + y * scaleY });
  for (const planet of world.planets) {
    const pos = toMap(planet.x, planet.y);
    ctx.fillStyle = planet.surveyed >= 100 ? '#8dff9e' : planet.color;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.surveyed >= 100 ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const stationPos = toMap(world.station.x, world.station.y);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(stationPos.x - 4, stationPos.y - 4, 8, 8);
  for (const relic of world.relics) {
    if (relic.taken) continue;
    const pos = toMap(relic.x, relic.y);
    ctx.fillStyle = '#c77dff';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const shipPos = toMap(ship.x, ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(shipPos.x, shipPos.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(shipPos.x, shipPos.y, 7, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTitleScreen(ctx, state) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('FARLIGHT', VIEW_WIDTH / 2, 218);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('SURVEY', VIEW_WIDTH / 2, 288);
  ctx.fillStyle = '#9fc3e2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('A solo survey run across a living star sector', VIEW_WIDTH / 2, 330);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Survey all 6 planets, recover 3 relics, and reach the derelict station Farlight', VIEW_WIDTH / 2, 372);
  ctx.fillText('before your fuel runs out. Asteroids bite. Solar storms shove. Choose your route.', VIEW_WIDTH / 2, 398);
  ctx.fillStyle = '#7ef0ff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press ENTER to launch  ·  WASD to thrust  ·  E to scan', VIEW_WIDTH / 2, 470);
  ctx.fillStyle = '#7fa8c9';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Fuel is finite — every burn is a decision. Space brake: Space. Pause: P. Mute: M.', VIEW_WIDTH / 2, 510);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`BEST SURVEY SO FAR: ${state.bestScore} DATA`, VIEW_WIDTH / 2, 556);
}

function drawPausedOverlay(ctx) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.6)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 10);
  ctx.fillStyle = '#9fc3e2';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press P to resume', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 30);
}

function drawEndScreen(ctx, state, won) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.66)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#8dff9e' : '#ff8a7a';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(won ? 'MISSION COMPLETE' : 'OUT OF FUEL', VIEW_WIDTH / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(
    won
      ? 'Farlight answers. The sector is charted — every planet, every relic, every secret.'
      : 'The survey ship drifts dark. The sector keeps its secrets — for now.',
    VIEW_WIDTH / 2, 236,
  );
  const stats = endStats(state);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`FINAL SCORE  ${stats.score}`, VIEW_WIDTH / 2, 300);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(`Data ${stats.data}  ·  Relics ${stats.relics}/3  ·  Planets ${stats.planets}/6`, VIEW_WIDTH / 2, 344);
  ctx.fillText(`Time ${formatTime(state.elapsed)}  ·  Fuel left ${Math.ceil(state.ship.fuel)}  ·  Hull ${Math.ceil(state.ship.hull)}%`, VIEW_WIDTH / 2, 376);
  ctx.fillStyle = '#7ef0ff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press ENTER or R to fly again', VIEW_WIDTH / 2, 440);
}

// Final score breakdown, shared by the end screen and the shot mode.
export function endStats(state) {
  const planets = surveyedPlanetCount(state.world);
  const timeBonus = state.screen === 'win' ? Math.max(0, Math.round((900 - state.elapsed) * 2)) : 0;
  const fuelBonus = state.screen === 'win' ? Math.round(state.ship.fuel * 5) : 0;
  const score = state.ship.data + timeBonus + fuelBonus;
  return { score, data: state.ship.data, relics: state.ship.relics, planets, timeBonus, fuelBonus };
}

// --- small helpers ---------------------------------------------------------

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

function truncate(text, maxLength) {
  return text.length > maxLength ? text.slice(0, maxLength - 1) + '…' : text;
}

// Lighten a hex colour toward white for the sunlit side of a planet.
function lighten(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const mix = (value) => Math.min(255, Math.round(value + (255 - value) * 0.55));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

// Distance helper kept local so render.js never imports physics.
export function distanceBetween(ax, ay, bx, by) {
  return distance(ax, ay, bx, by);
}
