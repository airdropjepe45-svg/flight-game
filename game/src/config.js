// SKYLANE tuning: every number and colour the game runs on, in one place.
// Distances are metres, speeds metres per second, angles radians unless a
// name says otherwise. The HUD converts to knots and feet for display.

export const STEP = 1 / 60; // fixed simulation step, seconds

export const WORLD = {
  size: 6400, // terrain square edge, metres
  grid: 150, // heightfield segments per side
  seaLevel: 0,
  fogNear: 1300,
  fogFar: 6400,
  sunAzimuth: 0.42, // radians east of north-ish; low dawn sun
  sunElevation: 0.13,
};

// Islands of the Lantern archipelago: centre, radius, peak height.
// The volcano is its own entry because it is a cone with a crater.
export const ISLANDS = [
  { name: 'Home Isle', x: -1150, z: -850, radius: 780, height: 46 },
  { name: 'Palm Cay', x: 350, z: 1150, radius: 520, height: 30 },
  { name: 'Gull Rock', x: -1750, z: 950, radius: 430, height: 38 },
  { name: 'Turtle Atoll', x: 1750, z: 350, radius: 560, height: 24 },
  { name: 'Ember Isle', x: 650, z: -2050, radius: 470, height: 34 },
  { name: 'Far Shoal', x: -450, z: 2350, radius: 640, height: 20 },
];

export const VOLCANO = { name: 'Mount Cinder', x: 1250, z: -1250, radius: 950, height: 430, craterRadius: 150, craterDepth: 70 };

// The home runway lies along the x axis on Home Isle, heading east (090).
export const RUNWAY = {
  x: -1150,
  z: -850,
  length: 520,
  width: 34,
  heading: Math.PI / 2, // yaw of the strip's long axis, east
};

export const PLANE = {
  maxSpeed: 68, // m/s at full throttle, level
  cruiseSpeed: 42,
  stallSpeed: 17,
  rotateSpeed: 24, // speed at which the nose can lift off the ground
  gearHeight: 1.35, // fuselage origin height above ground when parked
  pitchRate: 0.85, // rad/s at full authority
  rollRate: 2.4, // rad/s toward the target bank
  maxBank: 1.15, // rad
  turnRate: 0.62, // rad/s of yaw at full bank and cruise speed
  rudderRate: 0.35,
  gravity: 9.81,
  fuelCapacity: 100,
  fuelBurn: 0.62, // per second at full throttle, scaled by throttle^1.5
  refuelRate: 30, // per second while parked
  repairRate: 6, // hull per second while parked on the runway
};

export const TOUCHDOWN = {
  gentleSink: 1.6, // m/s — a greased landing
  firmSink: 3.4, // m/s — firm but fine
  hardSink: 6.0, // m/s — damage and a bounce
  maxBank: 0.22, // rad of bank allowed at touchdown
  maxSpeed: 46, // m/s — faster than this on the ground is a crash risk
};

export const RING = { radius: 26, tube: 2.1 };

export const CRATE = { gravity: 9.81, count: 4 };

export const PALETTE = {
  skyTop: '#2b3a6e',
  skyMid: '#7a5f9e',
  skyLow: '#e88a5a',
  skyHorizon: '#ffd9a0',
  fog: '#e8a06a',
  sun: '#ffd9a0',
  sea: '#256a8c',
  seaDeep: '#1d4e68',
  sand: '#e3c184',
  grass: '#4a8f3f',
  grassDry: '#7d9b45',
  forest: '#256b34',
  rock: '#77685c',
  ash: '#463d36',
  lava: '#ff6a2a',
  runway: '#3a3f47',
  runwayMark: '#f2ead8',
  planeBody: '#f4ead2',
  planeTrim: '#e8641e',
  planeDark: '#26303c',
  ring: '#ffb02e',
  ringNext: '#ffd23e',
  zone: '#3ee6c4',
  hudInk: '#ffe9c4',
  hudDim: '#c9a87a',
  hudPanel: 'rgba(24, 18, 14, 0.72)',
  hudAccent: '#ffb02e',
  warn: '#ff5040',
  ok: '#7ee787',
};

export const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
export const GAUGE_FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

export const BEST_KEY = 'skylane.best';

/** Knots from metres per second, for the airspeed gauge. */
export function toKnots(ms) { return ms * 1.94384; }

/** Feet from metres, for the altimeter. */
export function toFeet(m) { return m * 3.28084; }

/** Clamp a number between two bounds. */
export function clamp(value, lo, hi) { return value < lo ? lo : value > hi ? hi : value; }

/** Linear interpolation. */
export function lerp(a, b, t) { return a + (b - a) * t; }

/** Shortest signed difference between two angles, in radians. */
export function angleDelta(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
