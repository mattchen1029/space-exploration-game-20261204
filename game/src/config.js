// Astra Surveyor — tuning, palette and catalogue data.
// One job: every number the rest of the game reads, in one place.

export const GAME_TITLE = 'ASTRA SURVEYOR';
export const GAME_SUBTITLE = 'a survey of the Meridian system';

// Canvas is sized to the window at runtime; the world itself is far larger
// than any screen, so the camera follows the ship through it.
export const WORLD_RADIUS = 5200;
export const STAR_RADIUS = 260;

// Ship handling.
export const SHIP_THRUST = 260; // px/s^2 while a thrust key is held
export const SHIP_MAX_SPEED = 340;
export const SHIP_DRAG = 0.35; // per second, gentle drift decay
export const SHIP_RADIUS = 14;
export const FUEL_BURN_PER_SECOND = 1.6; // while thrusting
export const FUEL_MAX = 100;
export const FUEL_LOW_WARNING = 25;

// Scanning and harvesting.
export const SCAN_RANGE = 260; // px from a body's edge
export const SCAN_DURATION = 2.2; // seconds of holding the beam
export const HARVEST_AMOUNT = 18; // fuel scooped from a gas giant, per pass
export const MINERAL_VALUE = 12; // credits per mineral haul

// The survey catalogue: every body and anomaly the log must record to win.
export const PLANET_DEFS = [
  { id: 'thalos', name: 'Thalos', kind: 'lava', orbit: 900, radius: 74, speed: 0.020, startAngle: 0.6, tint: '#ff7a3c', blurb: 'a lava world, rivers of molten rock under black basalt' },
  { id: 'vesk', name: 'Vesk', kind: 'desert', orbit: 1350, radius: 58, speed: -0.016, startAngle: 2.4, tint: '#d9a05b', blurb: 'a desert world, dune seas and buried riverbeds' },
  { id: 'nyx', name: 'Nyx', kind: 'ice', orbit: 1850, radius: 66, speed: 0.012, startAngle: 4.1, tint: '#9fd8ff', blurb: 'an ice world, cryovolcanoes venting into the dark' },
  { id: 'orun', name: 'Orun', kind: 'gas', orbit: 2450, radius: 118, speed: -0.009, startAngle: 1.2, tint: '#e8b96a', blurb: 'a banded gas giant, storms wider than moons' },
  { id: 'selene', name: 'Selene', kind: 'ocean', orbit: 3050, radius: 62, speed: 0.007, startAngle: 5.3, tint: '#4fa8e0', blurb: 'an ocean world, one endless sea under thin cloud' },
  { id: 'karn', name: 'Karn', kind: 'ringed', orbit: 3650, radius: 82, speed: -0.006, startAngle: 3.0, tint: '#c9b18a', blurb: 'a ringed world, ice shards glittering in its bands' },
];

export const ANOMALY_DEFS = [
  { id: 'wreck', name: 'Derelict Freighter', kind: 'wreck', x: 1500, y: -1250, radius: 26 },
  { id: 'monolith', name: 'Black Monolith', kind: 'monolith', x: -2100, y: 900, radius: 30 },
  { id: 'vent', name: 'Fuel Vent', kind: 'vent', x: 700, y: 2400, radius: 24 },
  { id: 'signal', name: 'Unknown Signal', kind: 'signal', x: -2900, y: -1900, radius: 24 },
];

// Asteroid belts: rings of drifting rock that damage the hull on impact.
export const ASTEROID_BELTS = [
  { orbit: 1600, count: 46, width: 180 },
  { orbit: 2750, count: 60, width: 220 },
];

export const HULL_MAX = 100;
export const ASTEROID_HIT_DAMAGE = 9;

// Solar flares: the star periodically throws a wave that drains fuel if you are close.
export const FLARE_INTERVAL = 55; // seconds between flares
export const FLARE_WARNING = 6; // seconds of warning before the wave hits
export const FLARE_DANGER_RADIUS = 1500; // inside this, the flare bites

// Palette.
export const COLORS = {
  spaceTop: '#050914',
  spaceBottom: '#0b1026',
  hudPanel: 'rgba(8, 16, 34, 0.78)',
  hudBorder: 'rgba(120, 180, 255, 0.35)',
  hudText: '#cfe6ff',
  hudDim: '#7fa3c8',
  accent: '#ffd166',
  fuelGood: '#6ee7a0',
  fuelLow: '#ff6b6b',
  scanBeam: '#7df9ff',
  logNew: '#ffe9a8',
};
