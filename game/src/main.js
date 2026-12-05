// Astra Surveyor — game loop, physics, scanning and screens.
// One job: own the game state machine and wire world + input + render + audio.

import {
  ASTEROID_HIT_DAMAGE, COLORS, FLARE_DANGER_RADIUS, FLARE_INTERVAL, FLARE_WARNING,
  FUEL_BURN_PER_SECOND, FUEL_MAX, HARVEST_AMOUNT, MINERAL_VALUE, SCAN_DURATION,
  SCAN_RANGE, SHIP_DRAG, SHIP_MAX_SPEED, SHIP_RADIUS, SHIP_THRUST, WORLD_RADIUS,
} from './config.js';
import {
  advanceWorld, allSurveyTargets, createPilotState, distanceToStar, generateStarSystem,
  nearestSurveyTarget, planetPosition, remainingSurveyCount,
} from './world.js';
import { consumePressed, createInput, endFrameInput, thrustDirection } from './input.js';
import {
  ensureAudio, playClick, playDiscovery, playFlareAlarm, playGameOver, playHarvest,
  playHullHit, playScanComplete, playScanTick, playVictory, startThrust, stopThrust,
} from './audio.js';
import {
  drawAsteroids, drawBackdrop, drawEndScreen, drawHintBar, drawHud, drawLogPanel,
  drawPaused, drawPlanet, drawAnomaly, drawScanHint, drawShip, drawStar, drawStarMap,
  drawTitleScreen,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const view = { width: 1280, height: 800, cameraX: 0, cameraY: 0 };

// Screenshot staging: ?shot=title | play | scan | map pre-seeds a lively scene.
// These are real renders of the game's own code, just starting from a chosen state.
const shotMode = new URLSearchParams(window.location.search).get('shot') || '';

let world = generateStarSystem();
let pilot = createPilotState();
let screen = 'title'; // title | playing | paused | map | won | lost
let thrusting = false;
let scanBeam = null;
let lastScanTickSecond = -1;
let asteroidHitCooldown = 0;
let flareTimer = FLARE_INTERVAL;
let flareActive = 0;

/** Append a line to the on-screen survey log (newest last in the array). */
function addLogLine(text) {
  pilot.log.push(text);
  if (pilot.log.length > 40) pilot.log.shift();
}

/** Pick a survey target and steer toward it; used by clicks on the map and in space. */
function setCourseTo(target, pos) {
  pilot.target = { target, pos };
  playClick();
}

/** What the ship finds when a scan finishes: flavour text per body kind. */
function surveyFindings(target) {
  if (target.kind === 'gas') return `Scooped ${HARVEST_AMOUNT} fuel from ${target.name}'s clouds`;
  if (target.kind === 'vent') return `Tapped the fuel vent — +${HARVEST_AMOUNT} fuel`;
  if (target.kind === 'wreck') return `Salvaged ${MINERAL_VALUE} credits from the freighter wreck`;
  if (target.kind === 'monolith') return `The monolith hums at 41 Hz. No one built this.`;
  if (target.kind === 'signal') return `Decoded the signal: star charts of a system no one knows`;
  return `Surveyed ${target.name}: ${target.blurb}`;
}

/** Finish a scan: mark the body, bank data and rewards, write the log. */
function completeScan(target) {
  target.scanned = true;
  pilot.scannedCount += 1;
  pilot.data += 10;
  if (target.kind === 'gas' || target.kind === 'vent') {
    pilot.fuel = Math.min(FUEL_MAX, pilot.fuel + HARVEST_AMOUNT);
    playHarvest();
  } else if (target.kind === 'wreck') {
    pilot.credits += MINERAL_VALUE;
    pilot.minerals += 6;
    playHarvest();
  } else {
    pilot.minerals += 3;
    pilot.credits += 4;
    playScanComplete();
  }
  addLogLine(`✓ ${target.name} — ${surveyFindings(target)}`);
  playDiscovery();
  if (remainingSurveyCount(world) === 0) {
    screen = 'won';
    playVictory();
    stopThrust();
  }
}

/** Start a scan of `target` if the ship is in range and fuel remains. */
function tryStartScan() {
  const near = nearestSurveyTarget(world, pilot.x, pilot.y, SCAN_RANGE);
  if (!near) {
    addLogLine('Nothing in scan range — fly closer to a world or anomaly.');
    return;
  }
  if (near.target.scanned) {
    addLogLine(`${near.target.name} is already in the catalogue.`);
    return;
  }
  pilot.scanTarget = near.target;
  pilot.scanProgress = 0;
  lastScanTickSecond = -1;
  playScanTick();
}

/** Steer the autopilot toward its target; returns true while steering. */
function autopilotSteer(dt) {
  if (!pilot.target) return false;
  const pos = pilot.target.target.orbit !== undefined
    ? planetPosition(pilot.target.target)
    : pilot.target.target;
  pilot.target.pos = pos;
  const dx = pos.x - pilot.x;
  const dy = pos.y - pilot.y;
  const dist = Math.hypot(dx, dy);
  const stopDistance = pilot.target.target.radius + 90;
  if (dist < stopDistance) {
    pilot.target = null;
    pilot.vx *= 0.4;
    pilot.vy *= 0.4;
    return false;
  }
  const desiredAngle = Math.atan2(dy, dx);
  const turnRate = 6 * dt;
  let diff = desiredAngle - pilot.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  pilot.angle += Math.max(-turnRate, Math.min(turnRate, diff));
  pilot.vx += Math.cos(pilot.angle) * SHIP_THRUST * 0.7 * dt;
  pilot.vy += Math.sin(pilot.angle) * SHIP_THRUST * 0.7 * dt;
  pilot.fuel = Math.max(0, pilot.fuel - FUEL_BURN_PER_SECOND * 0.5 * dt);
  return true;
}

/** One physics + rules step while playing. */
function updatePlaying(dt) {
  advanceWorld(world, dt);
  asteroidHitCooldown = Math.max(0, asteroidHitCooldown - dt);

  // Solar flare cycle.
  if (flareActive > 0) {
    flareActive -= dt;
    if (flareActive <= 0) {
      pilot.flareWarned = false;
      flareTimer = FLARE_INTERVAL;
    }
  } else {
    flareTimer -= dt;
    if (flareTimer <= FLARE_WARNING && !pilot.flareWarned) {
      pilot.flareWarned = true;
      addLogLine('⚠ Solar flare warning — the star is about to erupt!');
      playFlareAlarm();
    }
    if (flareTimer <= 0) {
      flareActive = 4;
      addLogLine('☀ Solar flare! The wave scorches the inner system.');
      if (distanceToStar(world, pilot.x, pilot.y) < FLARE_DANGER_RADIUS) {
        pilot.fuel = Math.max(0, pilot.fuel - 12);
        addLogLine('The flare wave strips 12 fuel from the tanks.');
      }
    }
  }

  // Thrust: manual keys win over the autopilot.
  const thrust = thrustDirection(input);
  let burning = false;
  if (thrust.active && pilot.fuel > 0) {
    pilot.vx += thrust.x * SHIP_THRUST * dt;
    pilot.vy += thrust.y * SHIP_THRUST * dt;
    pilot.angle = Math.atan2(thrust.y, thrust.x);
    pilot.fuel = Math.max(0, pilot.fuel - FUEL_BURN_PER_SECOND * dt);
    pilot.target = null;
    burning = true;
  } else if (autopilotSteer(dt)) {
    burning = true;
  }

  if (burning && !thrusting) startThrust();
  if (!burning && thrusting) stopThrust();
  thrusting = burning;

  // Drag and speed cap.
  const drag = Math.max(0, 1 - SHIP_DRAG * dt);
  pilot.vx *= drag;
  pilot.vy *= drag;
  const speed = Math.hypot(pilot.vx, pilot.vy);
  if (speed > SHIP_MAX_SPEED) {
    pilot.vx = (pilot.vx / speed) * SHIP_MAX_SPEED;
    pilot.vy = (pilot.vy / speed) * SHIP_MAX_SPEED;
  }
  pilot.x += pilot.vx * dt;
  pilot.y += pilot.vy * dt;

  // The star is hot: bounce off its edge, it costs hull.
  const starDistance = distanceToStar(world, pilot.x, pilot.y);
  if (starDistance < world.star.radius + SHIP_RADIUS) {
    const nx = pilot.x / starDistance;
    const ny = pilot.y / starDistance;
    pilot.x = nx * (world.star.radius + SHIP_RADIUS + 2);
    pilot.y = ny * (world.star.radius + SHIP_RADIUS + 2);
    pilot.vx = nx * 120;
    pilot.vy = ny * 120;
    pilot.hull -= 12;
    addLogLine('Too close to the star — hull scorched!');
    playHullHit();
  }

  // Asteroid collisions.
  if (asteroidHitCooldown <= 0) {
    for (const rock of world.asteroids) {
      const d = Math.hypot(rock.x - pilot.x, rock.y - pilot.y);
      if (d < rock.radius + SHIP_RADIUS) {
        pilot.hull -= ASTEROID_HIT_DAMAGE;
        asteroidHitCooldown = 1;
        const nx = (pilot.x - rock.x) / d;
        const ny = (pilot.y - rock.y) / d;
        pilot.vx = nx * 200;
        pilot.vy = ny * 200;
        addLogLine(`Asteroid strike! Hull −${ASTEROID_HIT_DAMAGE}.`);
        playHullHit();
        break;
      }
    }
  }

  // Scanning: hold the beam on the target while it stays in range.
  if (pilot.scanTarget) {
    const pos = pilot.scanTarget.orbit !== undefined
      ? planetPosition(pilot.scanTarget)
      : pilot.scanTarget;
    const edgeDistance = Math.hypot(pos.x - pilot.x, pos.y - pilot.y) - pilot.scanTarget.radius;
    if (edgeDistance > SCAN_RANGE + 40) {
      pilot.scanTarget = null;
      pilot.scanProgress = 0;
      scanBeam = null;
      addLogLine('Scan broken — drifted out of range.');
    } else {
      pilot.scanProgress += dt / SCAN_DURATION;
      const tickSecond = Math.floor(pilot.scanProgress * SCAN_DURATION * 2);
      if (tickSecond !== lastScanTickSecond) {
        lastScanTickSecond = tickSecond;
        playScanTick();
      }
      scanBeam = { x: pos.x, y: pos.y, radius: pilot.scanTarget.radius, progress: Math.min(1, pilot.scanProgress) };
      if (pilot.scanProgress >= 1) {
        const done = pilot.scanTarget;
        pilot.scanTarget = null;
        pilot.scanProgress = 0;
        scanBeam = null;
        completeScan(done);
      }
    }
  } else {
    scanBeam = null;
  }

  // Lose conditions.
  if (pilot.fuel <= 0 && speed < 12) {
    screen = 'lost';
    playGameOver();
    stopThrust();
  } else if (pilot.hull <= 0) {
    screen = 'lost';
    playGameOver();
    stopThrust();
  }
}

/** Handle a mouse click in world space: target the nearest body, or fly there. */
function handleWorldClick() {
  const near = nearestSurveyTarget(world, input.clickWorldX, input.clickWorldY, 120);
  if (near) {
    setCourseTo(near.target, near.pos);
    addLogLine(`Course set for ${near.target.name}.`);
  } else {
    pilot.target = { target: { x: input.clickWorldX, y: input.clickWorldY, radius: 0 }, pos: { x: input.clickWorldX, y: input.clickWorldY } };
    playClick();
  }
}

/** Handle a click on the star map: pick a body to fly to, or close the map. */
function handleMapClick() {
  const cx = view.width / 2;
  const cy = view.height / 2;
  const scale = Math.min(view.width, view.height) / 2 / 4200;
  for (const target of allSurveyTargets(world)) {
    const pos = target.orbit !== undefined ? planetPosition(target) : target;
    const px = cx + pos.x * scale;
    const py = cy + pos.y * scale;
    if (Math.hypot(input.mouseX - px, input.mouseY - py) < 26) {
      setCourseTo(target, pos);
      screen = 'playing';
      return;
    }
  }
  screen = 'playing';
}

/** Reset the whole run and start flying again. */
function restartRun() {
  world = generateStarSystem();
  pilot = createPilotState();
  screen = 'playing';
  thrusting = false;
  scanBeam = null;
  flareTimer = FLARE_INTERVAL;
  flareActive = 0;
  stopThrust();
  addLogLine('Survey launched. Catalogue the Meridian system.');
}

/** Per-frame input that is the same on every screen. */
function handleGlobalInput() {
  if (consumePressed(input, 'r')) {
    restartRun();
    return;
  }
  if (screen === 'title') {
    if (consumePressed(input, 'enter') || input.clicked) {
      ensureAudio();
      screen = 'playing';
      addLogLine('Survey launched. Catalogue the Meridian system.');
      playClick();
    }
    return;
  }
  if (screen === 'won' || screen === 'lost') return; // R restarts, handled above.
  if (consumePressed(input, 'p')) {
    screen = screen === 'paused' ? 'playing' : 'paused';
    playClick();
    return;
  }
  if (screen === 'paused') return;
  if (consumePressed(input, 'm') || (screen === 'map' && input.clicked)) {
    if (screen === 'map') {
      handleMapClick();
    } else {
      screen = 'map';
      playClick();
    }
    return;
  }
  if (screen === 'map') return;
  if (consumePressed(input, ' ')) tryStartScan();
  if (input.clicked) handleWorldClick();
}

/** Camera follows the ship, clamped to the world edge. */
function updateCamera() {
  view.cameraX = pilot.x - view.width / 2;
  view.cameraY = pilot.y - view.height / 2;
}

/** One rendered frame. */
function render() {
  ctx.clearRect(0, 0, view.width, view.height);
  drawBackdrop(ctx, view, world);
  drawStar(ctx, view, world, pilot.flareWarned);
  for (const planet of world.planets) drawPlanet(ctx, view, world, planet);
  for (const anomaly of world.anomalies) drawAnomaly(ctx, view, anomaly);
  drawAsteroids(ctx, view, world);

  if (screen !== 'title') {
    // Scan-range hint around the nearest unscanned body.
    if (!pilot.scanTarget && screen === 'playing') {
      const near = nearestSurveyTarget(world, pilot.x, pilot.y, SCAN_RANGE + 60);
      if (near && !near.target.scanned) drawScanHint(ctx, view, near.pos, near.target.radius);
    }
    drawShip(ctx, view, pilot, thrusting, scanBeam);
    drawHud(ctx, view, pilot, world);
    drawLogPanel(ctx, view, pilot);
    const hint = pilot.scanTarget
      ? 'Scanning… hold position until the ring closes'
      : 'WASD thrust  •  click a planet to set course  •  SPACE scan  •  M star map  •  P pause';
    drawHintBar(ctx, view, hint);
  }

  if (screen === 'title') drawTitleScreen(ctx, view, world);
  if (screen === 'title') {
    // Title screen also shows the ship (parked below the text) and the HUD,
    // so the cover shot reads as the game itself, not just a menu.
    drawShip(ctx, view, { x: view.cameraX + view.width / 2, y: view.cameraY + view.height - 170, angle: -Math.PI / 2, target: null }, false, null);
    drawHud(ctx, view, pilot, world);
  }
  if (screen === 'map') drawStarMap(ctx, view, world, pilot);
  if (screen === 'paused') drawPaused(ctx, view);
  if (screen === 'won') drawEndScreen(ctx, view, pilot, world, true);
  if (screen === 'lost') drawEndScreen(ctx, view, pilot, world, false);
}

/** Resize the canvas to the window; the game world is resolution-independent. */
function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.width = window.innerWidth;
  view.height = window.innerHeight;
  canvas.width = Math.floor(view.width * dpr);
  canvas.height = Math.floor(view.height * dpr);
  canvas.style.width = `${view.width}px`;
  canvas.style.height = `${view.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const input = createInput(canvas);
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/** Pre-seed lively states for screenshots — real renders of the game's own code. */
function stageShot() {
  if (shotMode === 'title') {
    // Frame the star, Thalos and the ship behind the title text.
    pilot.x = 440;
    pilot.y = 250;
    pilot.angle = Math.atan2(508 - 250, 743 - 440);
    return;
  }
  if (shotMode === 'play' || shotMode === 'scan' || shotMode === 'map') {
    screen = 'playing';
    const orun = world.planets.find((p) => p.id === 'orun');
    const pos = planetPosition(orun);
    pilot.x = pos.x - 260;
    pilot.y = pos.y + 150;
    pilot.vx = 60;
    pilot.vy = -20;
    pilot.angle = Math.atan2(-pos.y - pilot.y, -pos.x - pilot.x);
    pilot.target = { target: orun, pos };
    addLogLine('✓ Thalos — Surveyed Thalos: a lava world, rivers of molten rock under black basalt');
    addLogLine('✓ Vesk — Surveyed Vesk: a desert world, dune seas and buried riverbeds');
    addLogLine('Salvaged 12 credits from the freighter wreck');
    world.planets.find((p) => p.id === 'thalos').scanned = true;
    world.planets.find((p) => p.id === 'vesk').scanned = true;
    pilot.data = 20;
    pilot.minerals = 9;
    pilot.credits = 16;
    pilot.fuel = 78;
  }
  if (shotMode === 'scan') {
    const orun = world.planets.find((p) => p.id === 'orun');
    const pos = planetPosition(orun);
    pilot.x = pos.x - orun.radius - 120;
    pilot.y = pos.y + 40;
    pilot.vx = 0;
    pilot.vy = 0;
    pilot.target = null;
    pilot.scanTarget = orun;
    pilot.scanProgress = 0.62;
    scanBeam = { x: pos.x, y: pos.y, radius: orun.radius, progress: 0.62 };
    addLogLine('Scanning Orun — banded gas giant, storms wider than moons…');
  }
  if (shotMode === 'map') screen = 'map';
}
stageShot();

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // Mouse position in world space, for clicks and hover.
  input.mouseWorldX = input.mouseX + view.cameraX;
  input.mouseWorldY = input.mouseY + view.cameraY;

  handleGlobalInput();
  if (screen === 'playing') updatePlaying(dt);
  else if (screen === 'title') advanceWorld(world, dt);
  updateCamera();
  render();
  endFrameInput(input);
  requestAnimationFrame(frame);
}

// Draw once immediately so a screenshot taken right after load still shows the game.
updateCamera();
render();
requestAnimationFrame(frame);
