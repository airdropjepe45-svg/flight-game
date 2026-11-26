// The Lantern archipelago as a height function: one analytic height(x, z)
// builds the terrain mesh and answers the flight model's ground questions,
// so what you see is exactly what you can land on.
//
// Shape: each island is a smooth cosine dome with a little seeded noise;
// Mount Cinder is a steep cone with a crater bowl; the sea floor falls away
// below zero; the home runway is a flattened bench blended into Home Isle.

import { ISLANDS, RUNWAY, VOLCANO, WORLD, clamp, lerp } from './config.js';
import { createNoise2D } from './random.js';

const noiseA = createNoise2D(1013, 24);
const noiseB = createNoise2D(7703, 48);

/** Height of the runway bench; the strip sits on Home Isle's shoulder. */
export const RUNWAY_ELEVATION = 14;

function islandDome(island, x, z) {
  const dx = x - island.x;
  const dz = z - island.z;
  const d = Math.sqrt(dx * dx + dz * dz) / island.radius;
  if (d >= 1) return 0;
  const falloff = 0.5 + 0.5 * Math.cos(Math.PI * d); // 1 at centre, 0 at shore
  return island.height * Math.pow(falloff, 1.35);
}

function volcanoCone(x, z) {
  const dx = x - VOLCANO.x;
  const dz = z - VOLCANO.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d >= VOLCANO.radius) return 0;
  const t = d / VOLCANO.radius;
  let h = VOLCANO.height * Math.pow(1 - t, 1.5);
  // Crater: a bowl cut into the summit.
  if (d < VOLCANO.craterRadius) {
    const bowl = 1 - d / VOLCANO.craterRadius;
    h -= VOLCANO.craterDepth * bowl * bowl;
  }
  return h;
}

/** Distance from a point to the runway rectangle (0 when inside it). */
export function runwayDistance(x, z) {
  const dx = Math.max(Math.abs(x - RUNWAY.x) - RUNWAY.length / 2, 0);
  const dz = Math.max(Math.abs(z - RUNWAY.z) - RUNWAY.width / 2, 0);
  return Math.sqrt(dx * dx + dz * dz);
}

/** True when the point is over the runway strip itself. */
export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.length / 2 && Math.abs(z - RUNWAY.z) <= RUNWAY.width / 2;
}

/** Ground height in metres at world (x, z); negative under the sea. */
export function terrainHeight(x, z) {
  let h = -26; // sea floor
  for (let i = 0; i < ISLANDS.length; i += 1) h += islandDome(ISLANDS[i], x, z);
  h += volcanoCone(x, z);

  // Rolling detail, only where land rises out of the sea.
  if (h > -4) {
    const u = x / WORLD.size + 0.5;
    const v = z / WORLD.size + 0.5;
    const detail = (noiseA.sample(u, v) - 0.5) * 7 + (noiseB.sample(u, v) - 0.5) * 2.6;
    h += detail * clamp((h + 4) / 14, 0, 1);
  }

  // Blend the runway bench flat.
  const rd = runwayDistance(x, z);
  if (rd < 190) {
    const t = clamp(rd / 190, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    h = lerp(RUNWAY_ELEVATION, h, smooth);
  }
  return h;
}

/** Ground height under a point, clamped so the sea surface counts as 0. */
export function groundHeight(x, z) {
  return Math.max(terrainHeight(x, z), WORLD.seaLevel);
}

/** Slope steepness at a point (rise over run), for landing judgement. */
export function groundSlope(x, z) {
  const e = 6;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.sqrt(dx * dx + dz * dz) / (2 * e);
}
