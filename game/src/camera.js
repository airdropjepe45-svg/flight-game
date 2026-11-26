// Two cameras that never fight the pilot.
//
// Chase: rides behind the aircraft in a yaw-only frame, so rolls and loops
// never roll the view; it lags a little for feel and keeps the plane framed
// against where it is going. Cockpit: sits at the pilot's head inside the
// aircraft frame, with the mouse-drag look offset easing back to centre.

import { clamp, lerp } from './config.js';
import { terrainHeight } from './terrain.js';

const THREE = window.THREE;

export const CAM_CHASE = 0;
export const CAM_COCKPIT = 1;

const desired = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const offset = new THREE.Vector3();
const headPos = new THREE.Vector3();
const headLook = new THREE.Vector3();

export function createCameraRig(camera) {
  let mode = CAM_CHASE;
  let initialised = false;

  return {
    get mode() { return mode; },
    toggle() {
      mode = mode === CAM_CHASE ? CAM_COCKPIT : CAM_CHASE;
      initialised = false;
      return mode;
    },
    setMode(next) {
      mode = next;
      initialised = false;
    },

    /** Place the camera for this frame. `look` is the mouse-drag offset. */
    update(state, look, dt) {
      if (mode === CAM_COCKPIT) {
        // Pilot's head, a little behind the canopy, in aircraft space.
        const frame = new THREE.Euler(state.pitch, state.yaw, state.roll, 'YXZ');
        headPos.set(0, 0.62, 0.15).applyEuler(frame);
        headPos.add(state.pos);
        camera.position.copy(headPos);
        headLook.set(
          -Math.sin(state.yaw + look.yaw) * Math.cos(state.pitch + look.pitch),
          Math.sin(state.pitch + look.pitch),
          -Math.cos(state.yaw + look.yaw) * Math.cos(state.pitch + look.pitch),
        );
        lookTarget.copy(headPos).addScaledVector(headLook, 60);
        camera.up.set(0, 1, 0).applyEuler(frame);
        camera.lookAt(lookTarget);
        camera.fov = 72;
        camera.updateProjectionMatrix();
        initialised = true;
        return;
      }

      // Chase: behind and above, in the yaw frame only.
      const back = 11.5 + state.speed * 0.045;
      const up = 3.4 + state.speed * 0.012;
      offset.set(Math.sin(state.yaw) * back, up, Math.cos(state.yaw) * back);
      desired.copy(state.pos).add(offset);
      // Never sink the camera into a hillside.
      const floor = terrainHeight(desired.x, desired.z) + 1.6;
      if (desired.y < floor) desired.y = floor;

      if (!initialised) {
        camera.position.copy(desired);
        initialised = true;
      } else {
        const lag = 1 - Math.exp(-dt * 3.4);
        camera.position.lerp(desired, lag);
      }
      lookTarget.copy(state.pos).addScaledVector(state.forward, 14);
      lookTarget.y += 0.8;
      camera.up.set(0, 1, 0);
      camera.lookAt(lookTarget);
      // A whisper of FOV with speed, for feel.
      const targetFov = 64 + clamp((state.speed - 30) / 40, 0, 1) * 7;
      camera.fov = lerp(camera.fov, targetFov, Math.min(1, dt * 2));
      camera.updateProjectionMatrix();
    },
  };
}
