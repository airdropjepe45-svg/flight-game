// SKYLANE boot and the one loop. Input is read every frame, the flight
// model and the mission advance in fixed 1/60 s steps, and the world and
// HUD paint what is there. Screens: title (mission select over a slow
// orbit of the islands), play, paused, and the end-of-sortie report.
//
// ?seed=N fixes the world dressing. ?shot=cover|cockpit|landing|rings
// stages that screenshot scene instead of running the loop, paints it and
// sets window.__shotReady.

import { BEST_KEY, STEP } from './config.js';
import { createInput, ACTION_CAMERA, ACTION_CONFIRM, ACTION_PAUSE, ACTION_PICK1, ACTION_PICK2, ACTION_PICK3, ACTION_PICK4, ACTION_RESTART } from './input.js';
import { createWorld } from './world.js';
import { buildAircraft, poseAircraft } from './aircraft.js';
import { createFlightState, stepFlight, EVENT_BOUNCE, EVENT_CRASH, EVENT_TOUCHDOWN } from './flight.js';
import { createCameraRig, CAM_COCKPIT } from './camera.js';
import { createHud } from './hud.js';
import { createMissionRun, MISSION_LIST } from './missions.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { terrainHeight } from './terrain.js';

const THREE = window.THREE;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');
const titleScreen = document.getElementById('title-screen');
const pauseScreen = document.getElementById('pause-screen');
const overScreen = document.getElementById('over-screen');
const overTitle = document.getElementById('over-title');
const overLines = document.getElementById('over-lines');
const bestLine = document.getElementById('best-line');

const world = createWorld(canvas, seed);
const parts = buildAircraft();
world.scene.add(parts.group);
world.scene.add(parts.shadow);
const state = createFlightState();
const rig = createCameraRig(world.camera);
const hud = createHud(hudCanvas);
const audio = createAudio();
const input = createInput(canvas);

let screen = 'title';
let mission = null;
let missionId = 'rings';
let lastHud = null;
let lastResult = null;
let orbitAngle = 0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off; the best then lasts this visit only.
  }
}

let best = readBest();

function announce(text) {
  status.textContent = text;
}

function showScreens() {
  titleScreen.style.display = screen === 'title' ? 'flex' : 'none';
  pauseScreen.style.display = screen === 'paused' ? 'flex' : 'none';
  overScreen.style.display = screen === 'over' ? 'flex' : 'none';
  hudCanvas.style.display = screen === 'title' ? 'none' : 'block';
  if (best > 0) bestLine.textContent = `Best score so far: ${best}`;
}

const game = {
  state,
  world,
  rig,
  get mission() { return mission; },

  startMission(id) {
    missionId = id;
    mission = createMissionRun(id);
    state.fuel = 100;
    state.hull = 100;
    mission.setup(state, world);
    lastHud = null;
    lastResult = null;
    rig.setMode(0);
    screen = 'play';
    showScreens();
    const def = MISSION_LIST.find((m) => m.id === id);
    announce(`${def ? def.name : id}. ${def ? def.blurb : ''}`);
  },

  /** One fixed simulation step: flight model, then the mission's say. */
  stepOnce(axes, actions) {
    const events = stepFlight(state, axes, STEP);
    let result = null;
    if (mission) {
      result = mission.step(STEP, state, events, world, actions);
      if (result.hud) lastHud = result.hud;
      if (result.messages) {
        for (const text of result.messages) {
          hud.message(text, state.time);
          if (text.includes('+')) audio.chime();
        }
      }
      if (result.ended) lastResult = result.ended;
    }
    if (events & EVENT_TOUCHDOWN) audio.thud(state.touchdownSink / 6);
    if (events & EVENT_BOUNCE) {
      audio.thud(0.7);
      hud.flashDamage(0.3);
      hud.message('Bounced! Easy on the sink rate', state.time);
    }
    if (events & EVENT_CRASH) {
      audio.thud(1);
      hud.flashDamage(0.55);
    }
    return result;
  },

  /** Paint one frame: aircraft, camera, world, instruments. */
  draw(dt) {
    poseAircraft(parts, state, dt);
    const ground = Math.max(terrainHeight(state.pos.x, state.pos.z), 0);
    parts.shadow.position.set(state.pos.x, ground + 0.35, state.pos.z);
    const agl = Math.max(0, state.pos.y - ground);
    parts.shadow.material.opacity = Math.max(0, 0.34 - agl * 0.0016);
    parts.shadow.scale.setScalar(1 + agl * 0.004);
    parts.group.visible = rig.mode !== CAM_COCKPIT;

    if (screen === 'title') {
      orbitAngle += dt * 0.045;
      const cx = 80;
      const cz = -1050;
      world.camera.position.set(cx + Math.sin(orbitAngle) * 1650, 520, cz + Math.cos(orbitAngle) * 1650);
      world.camera.up.set(0, 1, 0);
      world.camera.lookAt(cx, 60, cz);
      world.camera.fov = 58;
      world.camera.updateProjectionMatrix();
    } else {
      rig.update(state, input.look(dt), dt);
    }
    world.updateAmbient(dt, state.time);
    world.render();
    if (screen !== 'title') {
      hud.draw(state, lastHud, world.camera, rig.mode === CAM_COCKPIT, state.time, THREE);
    }
  },
};

function endSortie() {
  screen = 'over';
  const score = lastHud ? lastHud.score : 0;
  if (score > best) {
    best = score;
    saveBest(best);
  }
  overTitle.textContent = lastResult ? lastResult.title : 'Sortie over';
  overLines.innerHTML = '';
  const lines = lastResult ? lastResult.lines.slice() : [];
  lines.push(`Best score: ${best}`);
  for (const line of lines) {
    const p = document.createElement('p');
    p.textContent = line;
    overLines.appendChild(p);
  }
  showScreens();
  announce(`${overTitle.textContent}. ${lines.join('. ')}`);
}

function handleActions() {
  const actions = input.takeActions();
  if (screen === 'title') {
    if (actions & ACTION_PICK1) game.startMission('rings');
    else if (actions & ACTION_PICK2) game.startMission('post');
    else if (actions & ACTION_PICK3) game.startMission('home');
    else if (actions & ACTION_PICK4) game.startMission('free');
    else if (actions & ACTION_CONFIRM) game.startMission(missionId);
    return;
  }
  if (screen === 'play') {
    if (actions & ACTION_PAUSE) {
      screen = 'paused';
      showScreens();
      announce('Paused.');
    } else if (actions & ACTION_CAMERA) {
      rig.toggle();
    } else if (actions & ACTION_RESTART) {
      game.startMission(missionId);
    }
    return actions;
  }
  if (screen === 'paused') {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = 'play';
      showScreens();
      announce('Flying.');
    } else if (actions & ACTION_RESTART) {
      game.startMission(missionId);
    }
    return 0;
  }
  if (screen === 'over') {
    if (actions & (ACTION_CONFIRM | ACTION_RESTART)) game.startMission(missionId);
  }
  return 0;
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions() || 0;
    if (screen === 'play') {
      accumulator += frameDt;
      const axes = input.axes();
      let stepActions = actions;
      while (accumulator >= STEP && screen === 'play') {
        game.stepOnce(axes, stepActions);
        stepActions = 0; // one-shot actions fire on the first step only
        accumulator -= STEP;
        if (lastResult) {
          endSortie();
          break;
        }
      }
      audio.update(state, state.time);
    } else {
      accumulator = 0;
    }
    game.draw(frameDt || STEP);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      showScreens();
      announce('Paused.');
    }
  });

  window.addEventListener('pointerdown', () => audio.unlock(), { once: false });
  window.addEventListener('keydown', () => audio.unlock(), { once: false });

  for (const button of document.querySelectorAll('[data-mission]')) {
    button.addEventListener('click', () => {
      audio.unlock();
      game.startMission(button.getAttribute('data-mission'));
    });
  }
  document.getElementById('btn-resume').addEventListener('click', () => {
    screen = 'play';
    showScreens();
  });
  document.getElementById('btn-restart').addEventListener('click', () => game.startMission(missionId));
  document.getElementById('btn-again').addEventListener('click', () => game.startMission(missionId));
  for (const id of ['btn-quit', 'btn-title']) {
    document.getElementById(id).addEventListener('click', () => {
      screen = 'title';
      showScreens();
      announce('SKYLANE. Choose a mission.');
    });
  }

  showScreens();
  announce('SKYLANE. Choose a mission: 1 Ring Runner, 2 Island Post, 3 Home Strip, 4 Free Flight.');
  requestAnimationFrame(frame);
}

function runShot(name) {
  screen = 'play';
  showScreens();
  const hudInfo = stageShot(name, game);
  if (hudInfo) lastHud = hudInfo;
  let painted = 0;
  function paint() {
    game.draw(STEP);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  world.resize(w, h);
  hud.resize(w, h);
}

window.addEventListener('resize', resize);
resize();

if (shotName) runShot(shotName);
else runGame();
