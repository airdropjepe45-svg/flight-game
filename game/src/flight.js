// The flight model: an arcade-but-honest prop plane. Throttle sets a target
// speed, climbs bleed speed and dives gain it, banked wings turn the nose,
// slow flight stalls (nose drops, controls go mushy, the ground comes up),
// and arrivals are judged by sink rate, bank and slope: grease it, bounce
// it, or bend the airframe. Fuel burns with throttle; park to refuel.

import { PLANE, RUNWAY, TOUCHDOWN, angleDelta, clamp, lerp } from './config.js';
import { groundSlope, onRunway, terrainHeight } from './terrain.js';

const THREE = window.THREE;

export const EVENT_TAKEOFF = 1;
export const EVENT_TOUCHDOWN = 2;
export const EVENT_BOUNCE = 4;
export const EVENT_CRASH = 8;
export const EVENT_SPLASH = 16;
export const EVENT_STALL = 32;

const UP = new THREE.Vector3(0, 1, 0);

/** Fresh flight state, parked on the home runway facing east. */
export function createFlightState() {
  const state = {
    pos: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    hull: 100,
    onGround: true,
    engineOn: true,
    stalled: false,
    crashed: false,
    verticalSpeed: 0,
    altitude: 0,
    agl: 0,
    headingDeg: 90,
    touchdownSink: 0,
    touchdownQuality: '',
    distance: 0,
    time: 0,
    controls: { pitch: 0, roll: 0, rudder: 0, throttle: 0 },
    forward: new THREE.Vector3(1, 0, 0),
  };
  spawnOnRunway(state);
  return state;
}

/** Park at the west end of the home strip, facing east down the runway. */
export function spawnOnRunway(state) {
  state.pos.set(RUNWAY.x - RUNWAY.length / 2 + 46, 0, RUNWAY.z);
  state.pos.y = terrainHeight(state.pos.x, state.pos.z) + PLANE.gearHeight;
  state.yaw = -Math.PI / 2; // east
  state.pitch = 0;
  state.roll = 0;
  state.speed = 0;
  state.throttle = 0;
  state.onGround = true;
  state.crashed = false;
  state.stalled = false;
  state.verticalSpeed = 0;
  updateDerived(state);
}

/** Start airborne at a point, heading, speed and throttle. */
export function spawnAirborne(state, x, y, z, yaw, speed, throttle) {
  state.pos.set(x, y, z);
  state.yaw = yaw;
  state.pitch = 0;
  state.roll = 0;
  state.speed = speed;
  state.throttle = throttle;
  state.onGround = false;
  state.crashed = false;
  state.stalled = false;
  state.verticalSpeed = 0;
  updateDerived(state);
}

/** Recompute forward vector, altitude, height above ground and heading. */
export function updateDerived(state) {
  const cp = Math.cos(state.pitch);
  state.forward.set(-Math.sin(state.yaw) * cp, Math.sin(state.pitch), -Math.cos(state.yaw) * cp);
  state.altitude = state.pos.y;
  state.agl = state.pos.y - Math.max(terrainHeight(state.pos.x, state.pos.z), 0);
  const heading = Math.atan2(state.forward.x, -state.forward.z) * 180 / Math.PI;
  state.headingDeg = (heading + 360) % 360;
}

/** How much the controls bite at this speed: always some, full at cruise. */
function authority(state) {
  return clamp(state.speed / 30, 0.22, 1);
}

/** Advance the flight model one fixed step. Returns an event bitmask. */
export function stepFlight(state, input, dt) {
  let events = 0;
  if (state.crashed) return events;
  state.time += dt;
  state.controls.pitch = clamp(input.pitch, -1, 1);
  state.controls.roll = clamp(input.roll, -1, 1);
  state.controls.rudder = clamp(input.rudder, -1, 1);
  state.controls.throttle = clamp(input.throttle, -1, 1);

  // Throttle lever and fuel.
  state.throttle = clamp(state.throttle + state.controls.throttle * dt * 0.9, 0, 1);
  state.engineOn = state.fuel > 0;
  if (state.engineOn) {
    state.fuel = Math.max(0, state.fuel - Math.pow(state.throttle, 1.5) * PLANE.fuelBurn * dt);
  }

  const auth = authority(state);
  const wasStalled = state.stalled;
  state.stalled = !state.onGround && state.speed < PLANE.stallSpeed;
  if (state.stalled && !wasStalled) events |= EVENT_STALL;

  // Pitch: input pitches the nose; a stall drops it whatever you do.
  if (state.onGround) {
    const canRotate = state.speed > PLANE.rotateSpeed;
    const targetPitch = canRotate ? clamp(state.controls.pitch, 0, 1) * 0.32 : 0;
    state.pitch = lerp(state.pitch, targetPitch, Math.min(1, dt * 3));
    if (canRotate && state.pitch > 0.1) {
      state.onGround = false;
      events |= EVENT_TAKEOFF;
    }
  } else if (state.stalled) {
    state.pitch = lerp(state.pitch, -0.38, Math.min(1, dt * 2.2));
  } else {
    state.pitch += state.controls.pitch * PLANE.pitchRate * auth * dt;
    state.pitch = clamp(state.pitch, -1.05, 1.05);
  }

  // Roll: input sets a target bank (positive input = bank right = roll < 0
  // in three.js rotation terms); banked wings yaw the nose around.
  const targetRoll = state.onGround ? 0 : -state.controls.roll * PLANE.maxBank;
  const rollAuthority = state.stalled ? 0.4 : 1;
  state.roll = lerp(state.roll, targetRoll, Math.min(1, dt * PLANE.rollRate * rollAuthority));
  if (!state.onGround) {
    const turn = state.roll * PLANE.turnRate * clamp(state.speed / PLANE.cruiseSpeed, 0.3, 1.4);
    state.yaw += turn * dt;
    state.yaw += state.controls.rudder * PLANE.rudderRate * auth * dt;
  } else if (state.speed > 2) {
    // Nosewheel steering while rolling.
    state.yaw += (state.controls.rudder + state.controls.roll * 0.6) * 0.55 * dt * clamp(state.speed / 18, 0.2, 1);
  }

  // Speed: engine pulls toward the throttle's target, gravity trades
  // height for speed along the flight path.
  const engineTarget = state.engineOn ? state.throttle * PLANE.maxSpeed : 0;
  let accel = (engineTarget - state.speed) * 0.38 - Math.sin(state.pitch) * PLANE.gravity * 0.55;
  if (state.onGround) accel -= state.speed * 0.12; // rolling resistance
  state.speed = Math.max(0, state.speed + accel * dt);

  // Move.
  updateDerived(state);
  const prevY = state.pos.y;
  state.pos.addScaledVector(state.forward, state.speed * dt);
  if (state.stalled) {
    const sink = (PLANE.stallSpeed - state.speed) * 1.1 + 2.5;
    state.pos.y -= sink * dt;
    state.roll += Math.sin(state.time * 9) * 0.0016; // buffet
  }
  state.verticalSpeed = lerp(state.verticalSpeed, (state.pos.y - prevY) / dt, 0.35);
  state.distance += state.speed * dt;

  // Ground contact.
  const ground = terrainHeight(state.pos.x, state.pos.z);
  const floorY = Math.max(ground, 0) + PLANE.gearHeight;
  if (state.pos.y <= floorY && state.verticalSpeed <= 0.5) {
    events |= groundContact(state, ground, floorY);
  } else if (state.onGround && state.pos.y > floorY + 0.4) {
    state.onGround = false; // rolled off an edge
  }
  if (state.onGround) {
    state.pos.y = floorY;
    state.pitch = lerp(state.pitch, 0, Math.min(1, dt * 4));
    state.roll = lerp(state.roll, 0, Math.min(1, dt * 4));
    if (state.speed < 1.6) {
      state.fuel = Math.min(PLANE.fuelCapacity, state.fuel + PLANE.refuelRate * dt);
      if (onRunway(state.pos.x, state.pos.z)) {
        state.hull = Math.min(100, state.hull + PLANE.repairRate * dt);
      }
    }
  }

  updateDerived(state);
  return events;
}

/** Judge an arrival: touchdown, bounce, splash or crash. */
function groundContact(state, ground, floorY) {
  const sink = Math.max(0, -state.verticalSpeed);
  state.pos.y = floorY;

  if (ground < 0.4) {
    // Water: a gentle ditch still ends the flight, a hard one wrecks it.
    state.crashed = true;
    state.touchdownSink = sink;
    state.touchdownQuality = 'ditched';
    return EVENT_SPLASH | EVENT_CRASH;
  }

  const slope = groundSlope(state.pos.x, state.pos.z);
  const bank = Math.abs(state.roll);
  const rough = !onRunway(state.pos.x, state.pos.z) && slope > 0.4;

  if (sink > TOUCHDOWN.hardSink || bank > 0.5 || slope > 0.55 || (rough && sink > TOUCHDOWN.firmSink)) {
    state.crashed = true;
    state.hull = Math.max(0, state.hull - 100);
    state.touchdownSink = sink;
    state.touchdownQuality = 'crashed';
    return EVENT_CRASH;
  }

  if (sink > TOUCHDOWN.firmSink || bank > TOUCHDOWN.maxBank) {
    // A bounce: back into the air with bent metal.
    state.hull = Math.max(0, state.hull - (sink - TOUCHDOWN.firmSink) * 7 - bank * 14);
    state.verticalSpeed = sink * 0.4;
    state.pos.y = floorY + 0.6;
    state.pitch = Math.max(state.pitch, 0.08);
    if (state.hull <= 0) {
      state.crashed = true;
      state.touchdownQuality = 'crashed';
      return EVENT_BOUNCE | EVENT_CRASH;
    }
    return EVENT_BOUNCE;
  }

  // A landing. Quality by sink rate, for scoring.
  state.onGround = true;
  state.touchdownSink = sink;
  state.touchdownQuality = sink <= TOUCHDOWN.gentleSink ? 'greased' : 'firm';
  if (!onRunway(state.pos.x, state.pos.z)) {
    state.hull = Math.max(0, state.hull - slope * 12); // rough field tax
  }
  return EVENT_TOUCHDOWN;
}

/** Direction from the aircraft to a point, as a compass heading in radians. */
export function bearingTo(state, x, z) {
  return Math.atan2(x - state.pos.x, -(z - state.pos.z));
}

/** Heading error to a point, signed radians (positive = target to the right). */
export function headingErrorTo(state, x, z) {
  const wanted = bearingTo(state, x, z);
  const have = state.headingDeg * Math.PI / 180;
  return angleDelta(wanted, have);
}

export { UP };
