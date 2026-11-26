// Screenshot scenes behind ?shot=cover|cockpit|landing|rings. Each one
// plays the real game forward with a simple autopilot (steer for the
// mission's current target, hold a target speed, never stall) for a fixed
// number of simulation steps, so the frame is what real play looks like
// and the same seed always gives the same frame.

import { RUNWAY, STEP, clamp } from './config.js';
import { headingErrorTo } from './flight.js';
import { RUNWAY_ELEVATION } from './terrain.js';

const MAX_STEPS = 60 * 300; // five minutes of sim, a hard stop

/** One autopilot decision: bank for the target, pitch for its height. */
function autopilotAxes(state, target, targetSpeed) {
  const err = headingErrorTo(state, target.x, target.z);
  const roll = clamp(err * 1.5, -1, 1);
  const dx = target.x - state.pos.x;
  const dz = target.z - state.pos.z;
  const horiz = Math.max(1, Math.hypot(dx, dz));
  const desiredPitch = Math.atan2(target.y - state.pos.y, horiz);
  let pitch = clamp((desiredPitch - state.pitch) * 2.6, -1, 1);
  if (state.speed < 25 && !state.onGround) pitch = Math.min(pitch, -0.25); // keep flying speed
  let throttle = 0;
  if (state.speed < targetSpeed - 1.5) throttle = 1;
  else if (state.speed > targetSpeed + 1.5) throttle = -1;
  return { pitch, roll, rudder: 0, throttle };
}

function distanceTo(state, target) {
  return Math.hypot(target.x - state.pos.x, target.y - state.pos.y, target.z - state.pos.z);
}

/**
 * Fly the current mission with the autopilot until `stop(state, hud)` is
 * true or the step budget runs out. Returns the last HUD info.
 */
function flyUntil(game, stop, targetSpeed) {
  let hud = null;
  for (let i = 0; i < MAX_STEPS; i += 1) {
    const target = hud && hud.target ? hud.target : null;
    const axes = target
      ? autopilotAxes(game.state, target, targetSpeed)
      : { pitch: 0, roll: 0, rudder: 0, throttle: 1 };
    const result = game.stepOnce(axes, 0);
    if (result && result.hud) hud = result.hud;
    if (result && result.ended) break;
    if (stop(game.state, hud)) break;
  }
  return hud;
}

/**
 * Stage the named scene on the game and return the HUD info to draw.
 * cover:   chase view, banking toward a ring with the volcano beyond.
 * cockpit: pilot's view over the sea, instruments lit.
 * landing: on final for the home strip, mission banner up.
 * rings:   mid-course, score and timer running, rings ahead.
 */
export function stageShot(name, game) {
  if (name === 'landing') {
    game.startMission('home');
    if (game.mission.stageForShot) game.mission.stageForShot(game.state);
    const touchdown = { x: RUNWAY.x - 140, y: RUNWAY_ELEVATION + 1.4, z: RUNWAY.z };
    let hud = null;
    for (let i = 0; i < MAX_STEPS; i += 1) {
      const result = game.stepOnce(autopilotAxes(game.state, touchdown, 28), 0);
      if (result && result.hud) hud = result.hud;
      if (result && result.ended) break;
      if (distanceTo(game.state, touchdown) < 260) break;
    }
    game.rig.setMode(0); // chase
    return hud;
  }

  game.startMission('rings');
  if (name === 'cockpit') {
    const hud = flyUntil(game, (state, h) => h && h.target && h.target.label === 'RING 2'
      && distanceTo(state, h.target) < 520, 44);
    game.rig.setMode(1); // cockpit
    return hud;
  }
  if (name === 'rings') {
    const hud = flyUntil(game, (state, h) => h && h.target && h.target.label === 'RING 8'
      && distanceTo(state, h.target) < 520, 46);
    game.rig.setMode(0);
    return hud;
  }
  // cover (and anything else): closing on ring 3, volcano cone ahead,
  // ring glowing in the dawn.
  const hud = flyUntil(game, (state, h) => h && h.target && h.target.label === 'RING 3'
    && distanceTo(state, h.target) < 340, 46);
  game.rig.setMode(0);
  return hud;
}

export { STEP };
