// Astra Surveyor — world generation and world state.
// One job: build the Meridian star system and answer questions about it
// (where is a body, what is near the ship, what is left to survey).

import {
  ANOMALY_DEFS, ASTEROID_BELTS, FUEL_MAX, HULL_MAX,
  PLANET_DEFS, STAR_RADIUS, WORLD_RADIUS,
} from './config.js';

/** Deterministic tiny PRNG so the same system is generated every load. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build a fresh star system: star, planets on orbits, anomalies, asteroid belts. */
export function generateStarSystem(seed = 20261204) {
  const rand = mulberry32(seed);

  const planets = PLANET_DEFS.map((def) => ({
    ...def,
    angle: def.startAngle,
    scanned: false,
    harvested: false,
    // Pre-baked surface detail so each planet keeps its own look.
    craters: Array.from({ length: 9 }, () => ({
      a: rand() * Math.PI * 2,
      d: rand() * 0.72,
      r: 0.06 + rand() * 0.12,
    })),
    bands: Array.from({ length: 6 }, (_, i) => ({
      y: -0.8 + i * 0.32,
      h: 0.10 + rand() * 0.14,
      shade: rand(),
    })),
  }));

  const anomalies = ANOMALY_DEFS.map((def) => ({ ...def, scanned: false }));

  const asteroids = [];
  for (const belt of ASTEROID_BELTS) {
    for (let i = 0; i < belt.count; i++) {
      const a = rand() * Math.PI * 2;
      const r = belt.orbit + (rand() - 0.5) * belt.width;
      asteroids.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        radius: 7 + rand() * 16,
        spin: (rand() - 0.5) * 1.4,
        angle: rand() * Math.PI * 2,
        drift: 0.004 + rand() * 0.01,
        orbitAngle: a,
        orbitRadius: r,
      });
    }
  }

  // Parallax starfield: three depths, fixed in world space, drawn relative to the camera.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 220; i++) {
      stars.push({
        x: (rand() - 0.5) * WORLD_RADIUS * 2.4,
        y: (rand() - 0.5) * WORLD_RADIUS * 2.4,
        size: 0.6 + rand() * (layer + 1) * 0.9,
        depth: 0.25 + layer * 0.3,
        twinkle: rand() * Math.PI * 2,
      });
    }
  }

  // Soft nebula clouds, placed once, tinted per cloud.
  const nebulae = Array.from({ length: 9 }, () => ({
    x: (rand() - 0.5) * WORLD_RADIUS * 1.8,
    y: (rand() - 0.5) * WORLD_RADIUS * 1.8,
    radius: 420 + rand() * 620,
    hue: [265, 205, 320, 180][Math.floor(rand() * 4)],
    alpha: 0.05 + rand() * 0.05,
  }));

  return {
    star: { x: 0, y: 0, radius: STAR_RADIUS },
    planets,
    anomalies,
    asteroids,
    stars,
    nebulae,
    time: 0,
  };
}

/** Fresh pilot state: ship, resources, catalogue progress, log. */
export function createPilotState() {
  return {
    x: 620,
    y: 520,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: FUEL_MAX,
    hull: HULL_MAX,
    minerals: 0,
    credits: 0,
    data: 0, // survey data points banked
    scannedCount: 0,
    log: [],
    target: null, // body the autopilot is steering toward
    scanTarget: null, // body currently being scanned
    scanProgress: 0,
    harvestCooldown: 0,
    flareTimer: 0, // counts down to the next solar flare
    flareActive: 0, // seconds left of the current flare wave
    flareWarned: false,
  };
}

/** Current world position of a planet on its orbit. */
export function planetPosition(planet) {
  return {
    x: Math.cos(planet.angle) * planet.orbit,
    y: Math.sin(planet.angle) * planet.orbit,
  };
}

/** Advance orbits and asteroid drift by dt seconds. */
export function advanceWorld(world, dt) {
  world.time += dt;
  for (const planet of world.planets) planet.angle += planet.speed * dt;
  for (const rock of world.asteroids) {
    rock.orbitAngle += rock.drift * dt;
    rock.x = Math.cos(rock.orbitAngle) * rock.orbitRadius;
    rock.y = Math.sin(rock.orbitAngle) * rock.orbitRadius;
    rock.angle += rock.spin * dt;
  }
}

/** Every scannable thing in the system, planets and anomalies together. */
export function allSurveyTargets(world) {
  return [...world.planets, ...world.anomalies];
}

/** How many catalogue entries are still unscanned. */
export function remainingSurveyCount(world) {
  return allSurveyTargets(world).filter((t) => !t.scanned).length;
}

/** Find the nearest scannable body within range of a point (edge to edge). */
export function nearestSurveyTarget(world, x, y, maxEdgeDistance) {
  let best = null;
  let bestDistance = Infinity;
  for (const target of allSurveyTargets(world)) {
    const pos = target.orbit !== undefined ? planetPosition(target) : target;
    const centerDistance = Math.hypot(pos.x - x, pos.y - y);
    const edgeDistance = centerDistance - target.radius;
    if (edgeDistance < bestDistance && edgeDistance <= maxEdgeDistance) {
      best = { target, pos, edgeDistance };
      bestDistance = edgeDistance;
    }
  }
  return best;
}

/** Is the ship close enough to the star to be in flare danger? */
export function distanceToStar(world, x, y) {
  return Math.hypot(x - world.star.x, y - world.star.y);
}
