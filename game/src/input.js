// Keyboard and mouse, read as flight axes plus one-shot actions.
//
// Held keys give pitch / roll / rudder / throttle axes in [-1, 1]; taps are
// queued as action bits the main loop drains each frame (confirm, pause,
// camera, cargo drop, restart, mission picks 1-4). Mouse drag looks around
// from the cockpit; the wheel trims the throttle.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CAMERA = 4;
export const ACTION_DROP = 8;
export const ACTION_RESTART = 16;
export const ACTION_QUIT = 32;
export const ACTION_PICK1 = 64;
export const ACTION_PICK2 = 128;
export const ACTION_PICK3 = 256;
export const ACTION_PICK4 = 512;

const PREVENT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
]);

export function createInput(element) {
  const held = new Set();
  let queued = 0;
  let lookYaw = 0;
  let lookPitch = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let wheelDelta = 0;

  function onKeyDown(event) {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    switch (event.code) {
      case 'Enter': case 'Space': queued |= ACTION_CONFIRM; break;
      case 'KeyP': case 'Escape': queued |= ACTION_PAUSE; break;
      case 'KeyC': queued |= ACTION_CAMERA; break;
      case 'KeyF': queued |= ACTION_DROP; break;
      case 'KeyR': queued |= ACTION_RESTART; break;
      case 'KeyQ': break; // rudder is an axis, below
      case 'Digit1': queued |= ACTION_PICK1; break;
      case 'Digit2': queued |= ACTION_PICK2; break;
      case 'Digit3': queued |= ACTION_PICK3; break;
      case 'Digit4': queued |= ACTION_PICK4; break;
      default: break;
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onPointerDown(event) {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    queued |= ACTION_CONFIRM;
  }

  function onPointerMove(event) {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    lookYaw -= dx * 0.0035;
    lookPitch -= dy * 0.0035;
    lookYaw = Math.max(-2.4, Math.min(2.4, lookYaw));
    lookPitch = Math.max(-1.1, Math.min(1.1, lookPitch));
  }

  function onPointerUp() {
    dragging = false;
  }

  function onWheel(event) {
    wheelDelta += event.deltaY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  element.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  element.addEventListener('wheel', onWheel, { passive: true });

  function axis(negative, positive) {
    return (held.has(positive) ? 1 : 0) - (held.has(negative) ? 1 : 0);
  }

  return {
    /** Flight axes for this frame: pitch +1 nose up, roll +1 bank right. */
    axes() {
      const wheel = wheelDelta;
      wheelDelta = 0;
      return {
        pitch: axis('ArrowDown', 'ArrowUp') + axis('KeyS', 'KeyW'),
        roll: axis('ArrowLeft', 'ArrowRight') + axis('KeyA', 'KeyD'),
        rudder: axis('KeyQ', 'KeyE'),
        throttle: axis('ControlLeft', 'ShiftLeft') + axis('ControlRight', 'ShiftRight')
          + (wheel < 0 ? 1 : wheel > 0 ? -1 : 0),
      };
    },
    /** Drain the one-shot action bits queued since the last frame. */
    takeActions() {
      const bits = queued;
      queued = 0;
      return bits;
    },
    /** Cockpit look offset; eases back to centre when not dragging. */
    look(dt) {
      if (!dragging) {
        const ease = Math.max(0, 1 - dt * 1.6);
        lookYaw *= ease;
        lookPitch *= ease;
      }
      return { yaw: lookYaw, pitch: lookPitch };
    },
    /** True while the pointer is held down (menus use it as a click). */
    get pointerDown() { return dragging; },
  };
}
