// The three sorties and free flight. Each mission sets the aircraft up,
// watches the flight state every step, keeps score, and says when the day
// is done — well or badly. Rings must be threaded in order; crates fall
// where physics takes them; the home strip wants a takeoff, a volcano
// summit gate, and a landing you can walk away from.

import { CRATE, ISLANDS, RING, RUNWAY, VOLCANO } from './config.js';
import { ACTION_DROP } from './input.js';
import { EVENT_CRASH, EVENT_SPLASH, EVENT_TAKEOFF, EVENT_TOUCHDOWN, spawnAirborne, spawnOnRunway } from './flight.js';
import { onRunway, terrainHeight } from './terrain.js';

const THREE = window.THREE;

export const MISSION_LIST = [
  {
    id: 'rings',
    name: 'Ring Runner',
    blurb: 'Thread 8 glowing rings over the archipelago against the clock.',
  },
  {
    id: 'post',
    name: 'Island Post',
    blurb: 'Drop 4 cargo crates into the marked zones on four islands.',
  },
  {
    id: 'home',
    name: 'Home Strip',
    blurb: 'Take off, tour the volcano summit, land back on the runway.',
  },
  {
    id: 'free',
    name: 'Free Flight',
    blurb: 'No orders. Dawn, islands, and a full tank.',
  },
];

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Ring course for Ring Runner: positions plus the facing of each ring. */
function ringCourse() {
  const points = [
    [-1800, 170, -850],
    [-900, 205, -1180],
    [120, 235, -1520],
    [620, 320, -2050],
    [1850, 340, -1750],
    [2050, 250, -350],
    [700, 205, 650],
    [-640, 175, -80],
  ];
  return points.map((p, i) => {
    const next = points[Math.min(i + 1, points.length - 1)];
    const prev = points[Math.max(i - 1, 0)];
    const nx = next[0] - prev[0];
    const ny = next[1] - prev[1];
    const nz = next[2] - prev[2];
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: p[0], y: p[1], z: p[2], nx: nx / len, ny: ny / len, nz: nz / len };
  });
}

/** Drop zones for Island Post, one per outlying island. */
function postZones() {
  const names = ['Palm Cay', 'Gull Rock', 'Turtle Atoll', 'Ember Isle'];
  return ISLANDS.filter((island) => names.includes(island.name)).map((island) => ({
    x: island.x,
    z: island.z,
    name: island.name,
  }));
}

function createRingRunner() {
  const rings = ringCourse();
  let next = 0;
  let score = 0;
  let elapsed = 0;
  const prev = new THREE.Vector3();
  return {
    id: 'rings',
    name: 'Ring Runner',
    setup(state, world) {
      spawnAirborne(state, -2650, 175, -850, -Math.PI / 2, 44, 0.62);
      world.buildRings(rings);
      world.buildZones([]);
      prev.copy(state.pos);
    },
    step(dt, state, events, world) {
      elapsed += dt;
      const messages = [];
      if (next < rings.length) {
        const ring = rings[next];
        const centre = new THREE.Vector3(ring.x, ring.y, ring.z);
        const normal = new THREE.Vector3(ring.nx, ring.ny, ring.nz);
        const before = prev.clone().sub(centre).dot(normal);
        const after = state.pos.clone().sub(centre).dot(normal);
        if (before <= 0 && after > 0) {
          const radial = state.pos.clone().sub(centre).addScaledVector(normal, -after).length();
          if (radial < RING.radius) {
            next += 1;
            score += 100;
            messages.push(`Ring ${next}/${rings.length}  +100`);
          }
        }
      }
      prev.copy(state.pos);
      world.paintRings(next, state.time);
      if (events & EVENT_CRASH) {
        return { ended: { won: false, title: 'Down in the islands', lines: [`Rings threaded: ${next}/${rings.length}`, `Score: ${score}`] }, messages };
      }
      if (next >= rings.length) {
        const bonus = Math.max(0, Math.round(180 - elapsed)) * 5;
        score += bonus;
        return {
          ended: { won: true, title: 'Course complete!', lines: [`Time: ${formatTime(elapsed)}`, `Time bonus: +${bonus}`, `Score: ${score}`] },
          messages,
        };
      }
      const target = rings[next];
      return {
        hud: {
          name: 'Ring Runner',
          objective: `Fly through ring ${next + 1} of ${rings.length}`,
          progress: `Rings ${next}/${rings.length} · par 3:00`,
          timer: formatTime(elapsed),
          score,
          target: { x: target.x, y: target.y, z: target.z, label: `RING ${next + 1}` },
        },
        messages,
      };
    },
  };
}

function createIslandPost() {
  const zones = postZones();
  let cratesLeft = CRATE.count;
  let delivered = 0;
  let score = 0;
  let elapsed = 0;
  return {
    id: 'post',
    name: 'Island Post',
    setup(state, world) {
      spawnOnRunway(state);
      world.buildRings([]);
      world.buildZones(zones);
      world.clearCrates();
    },
    step(dt, state, events, world, actions) {
      elapsed += dt;
      const messages = [];
      if ((actions & ACTION_DROP) && cratesLeft > 0 && !state.onGround) {
        cratesLeft -= 1;
        const vel = state.forward.clone().multiplyScalar(state.speed);
        vel.y -= 1;
        world.spawnCrate(state.pos.clone(), vel);
        messages.push(`Cargo away — ${cratesLeft} left`);
      }
      for (const crate of world.updateCrates(dt)) {
        delivered += 1;
        let best = null;
        let bestDist = Infinity;
        for (const zone of zones) {
          const d = Math.hypot(crate.mesh.position.x - zone.x, crate.mesh.position.z - zone.z);
          if (d < bestDist) { bestDist = d; best = zone; }
        }
        let points = 10;
        let word = 'in the sea, mostly';
        if (bestDist < 25) { points = 150; word = 'bullseye!'; }
        else if (bestDist < 60) { points = 100; word = 'delivered'; }
        else if (bestDist < 120) { points = 50; word = 'close enough'; }
        score += points;
        if (best && bestDist < 150) {
          best.done = true;
          world.markZoneDone(best.x, best.z);
        }
        messages.push(`${best ? best.name : 'The sea'}: ${word} +${points}`);
      }
      world.paintZones(state.time);
      if (events & EVENT_CRASH) {
        return { ended: { won: false, title: 'The post did not get through', lines: [`Crates delivered: ${delivered}/${CRATE.count}`, `Score: ${score}`] }, messages };
      }
      if (delivered >= CRATE.count) {
        const fuelBonus = Math.round(state.fuel) * 2;
        score += fuelBonus;
        return {
          ended: { won: true, title: 'All mail delivered!', lines: [`Time: ${formatTime(elapsed)}`, `Fuel bonus: +${fuelBonus}`, `Score: ${score}`] },
          messages,
        };
      }
      const nextZone = zones.find((zone) => !zone.done) || zones[0];
      return {
        hud: {
          name: 'Island Post',
          objective: state.onGround ? 'Take off, then drop cargo with F' : 'Drop cargo over a glowing zone (F)',
          progress: `Crates: ${cratesLeft} aboard · ${delivered}/${CRATE.count} delivered`,
          timer: formatTime(elapsed),
          score,
          target: { x: nextZone.x, y: terrainHeight(nextZone.x, nextZone.z) + 30, z: nextZone.z, label: nextZone.name.toUpperCase() },
        },
        messages,
      };
    },
  };
}

function createHomeStrip() {
  const summit = {
    x: VOLCANO.x, y: VOLCANO.height + 46, z: VOLCANO.z,
    nx: 1, ny: 0, nz: 0,
  };
  let stage = 0; // 0 takeoff, 1 summit gate, 2 land home
  let score = 0;
  let elapsed = 0;
  let landingQuality = '';
  const prev = new THREE.Vector3();
  return {
    id: 'home',
    name: 'Home Strip',
    setup(state, world) {
      spawnOnRunway(state);
      world.buildRings([summit]);
      world.buildZones([]);
      prev.copy(state.pos);
    },
    /** Screenshot staging: airborne on final, summit already toured. */
    stageForShot(state) {
      stage = 2;
      score = 250;
      elapsed = 96;
      spawnAirborne(state, RUNWAY.x - 780, terrainHeight(RUNWAY.x, RUNWAY.z) + 58, RUNWAY.z, -Math.PI / 2, 31, 0.4);
      prev.copy(state.pos);
    },
    step(dt, state, events, world) {
      elapsed += dt;
      const messages = [];
      if (stage === 0 && (events & EVENT_TAKEOFF)) {
        stage = 1;
        score += 50;
        messages.push('Airborne! +50 — head for the volcano');
      }
      if (stage === 1) {
        const centre = new THREE.Vector3(summit.x, summit.y, summit.z);
        const normal = new THREE.Vector3(summit.nx, summit.ny, summit.nz);
        const before = prev.clone().sub(centre).dot(normal);
        const after = state.pos.clone().sub(centre).dot(normal);
        if (before <= 0 && after > 0) {
          const radial = state.pos.clone().sub(centre).addScaledVector(normal, -after).length();
          if (radial < RING.radius) {
            stage = 2;
            score += 200;
            messages.push('Summit gate! +200 — now land at home');
          }
        }
      }
      if (events & EVENT_TOUCHDOWN) {
        landingQuality = state.touchdownQuality;
        if (stage === 2 && onRunway(state.pos.x, state.pos.z)) {
          messages.push(landingQuality === 'greased' ? 'Greased it!' : 'Down safe');
        }
      }
      prev.copy(state.pos);
      world.paintRings(stage >= 2 ? 1 : 0, state.time);
      if (events & EVENT_CRASH) {
        return {
          ended: {
            won: false,
            title: events & EVENT_SPLASH ? 'Ditched in the sea' : 'Wrecked on the islands',
            lines: [`Stage reached: ${['takeoff', 'volcano tour', 'landing'][stage]}`, `Score: ${score}`],
          },
          messages,
        };
      }
      if (stage === 2 && state.onGround && state.speed < 2 && onRunway(state.pos.x, state.pos.z)) {
        const landingPoints = landingQuality === 'greased' ? 300 : 150;
        const timeBonus = Math.max(0, Math.round(300 - elapsed)) * 2;
        score += landingPoints + timeBonus;
        return {
          ended: {
            won: true,
            title: 'Home safe!',
            lines: [
              `Landing: ${landingQuality || 'firm'} +${landingPoints}`,
              `Time: ${formatTime(elapsed)} · bonus +${timeBonus}`,
              `Hull remaining: ${Math.round(state.hull)}%`,
              `Score: ${score}`,
            ],
          },
          messages,
        };
      }
      const objectives = [
        'Full throttle (Shift), lift off at speed',
        'Fly through the summit gate over Mount Cinder',
        'Land on the home runway and stop',
      ];
      const target = stage === 1
        ? { x: summit.x, y: summit.y, z: summit.z, label: 'SUMMIT GATE' }
        : { x: RUNWAY.x, y: terrainHeight(RUNWAY.x, RUNWAY.z) + 20, z: RUNWAY.z, label: 'HOME STRIP' };
      return {
        hud: {
          name: 'Home Strip',
          objective: objectives[stage],
          progress: `Stage ${stage + 1}/3 · hull ${Math.round(state.hull)}%`,
          timer: formatTime(elapsed),
          score,
          target,
        },
        messages,
      };
    },
  };
}

function createFreeFlight() {
  let elapsed = 0;
  return {
    id: 'free',
    name: 'Free Flight',
    setup(state, world) {
      spawnAirborne(state, -2650, 220, 300, -Math.PI / 2, 44, 0.62);
      world.buildRings([]);
      world.buildZones([]);
    },
    step(dt, state, events) {
      elapsed += dt;
      if (events & EVENT_CRASH) {
        return {
          ended: {
            won: false,
            title: events & EVENT_SPLASH ? 'Ditched in the sea' : 'Wrecked on the islands',
            lines: [`Distance flown: ${(state.distance / 1000).toFixed(1)} km`, `Score: ${Math.round(state.distance / 100)}`],
          },
          messages: [],
        };
      }
      return {
        hud: {
          name: 'Free Flight',
          objective: 'Explore the Lantern Islands',
          progress: `Distance ${(state.distance / 1000).toFixed(1)} km · land anywhere to refuel`,
          timer: formatTime(elapsed),
          score: Math.round(state.distance / 100),
          target: null,
        },
        messages: [],
      };
    },
  };
}

/** Create a fresh run of the named mission. */
export function createMissionRun(id) {
  switch (id) {
    case 'post': return createIslandPost();
    case 'home': return createHomeStrip();
    case 'free': return createFreeFlight();
    case 'rings':
    default: return createRingRunner();
  }
}
