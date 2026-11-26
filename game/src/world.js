// The visible world: dawn sky, low sun, sea, the island heightfield with
// vertex-coloured beaches and grass, Mount Cinder with a lava crater, the
// home runway with lights, instanced pines, drifting clouds, and the props
// missions need (rings, cargo zones, falling crates). Everything is built
// from primitives and code-drawn textures — no files but this one.

import { PALETTE, RING, RUNWAY, VOLCANO, WORLD } from './config.js';
import { createRandom } from './random.js';
import { RUNWAY_ELEVATION, groundSlope, terrainHeight } from './terrain.js';

const THREE = window.THREE;

function hex(color) { return new THREE.Color(color); }

/** Gradient sky dome: violet zenith through rose to a warm horizon. */
function buildSky() {
  const geometry = new THREE.SphereGeometry(9000, 24, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: hex(PALETTE.skyTop) },
      mid: { value: hex(PALETTE.skyMid) },
      low: { value: hex(PALETTE.skyLow) },
      horizon: { value: hex(PALETTE.skyHorizon) },
    },
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 horizon;',
      'varying vec3 vDir;',
      'void main() {',
      '  float h = clamp(vDir.y, -0.12, 1.0);',
      '  vec3 c = horizon;',
      '  c = mix(c, low, smoothstep(0.0, 0.14, h));',
      '  c = mix(c, mid, smoothstep(0.12, 0.38, h));',
      '  c = mix(c, top, smoothstep(0.36, 0.85, h));',
      '  gl_FragColor = vec4(c, 1.0);',
      '}',
    ].join('\n'),
  });
  return new THREE.Mesh(geometry, material);
}

/** Vertex colour for a terrain point, by height, slope and place. */
function terrainColor(x, z, h, slope) {
  const c = new THREE.Color();
  const dVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (h < 0.4) c.set(PALETTE.sand).multiplyScalar(0.82);
  else if (h < 3.2) c.set(PALETTE.sand);
  else if (h < 16) c.set(PALETTE.grass);
  else if (h < 34) c.set(PALETTE.grassDry);
  else c.set(PALETTE.forest);
  if (slope > 0.55) c.lerp(hex(PALETTE.rock), Math.min(1, (slope - 0.55) * 1.6));
  if (dVolcano < VOLCANO.radius * 0.92 && h > 30) {
    c.lerp(hex(PALETTE.ash), Math.min(1, (h - 30) / 160 + 0.35));
  }
  if (dVolcano < VOLCANO.craterRadius * 0.8) c.set('#3a2c26');
  return c;
}

function buildTerrain() {
  const seg = WORLD.grid;
  const geometry = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const slope = groundSlope(x, z);
    const c = terrainColor(x, z, h, slope);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return new THREE.Mesh(flat, material);
}

function buildRunway(scene) {
  const group = new THREE.Group();
  const y = RUNWAY_ELEVATION + 0.08;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.length, RUNWAY.width),
    new THREE.MeshLambertMaterial({ color: PALETTE.runway }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(RUNWAY.x, y, RUNWAY.z);
  group.add(strip);

  const markMat = new THREE.MeshBasicMaterial({ color: PALETTE.runwayMark });
  // Centreline dashes.
  for (let x = -RUNWAY.length / 2 + 24; x < RUNWAY.length / 2 - 10; x += 42) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.1), markMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(RUNWAY.x + x, y + 0.03, RUNWAY.z);
    group.add(dash);
  }
  // Threshold bars at both ends.
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i += 1) {
      if (i === 0) continue;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.4), markMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(RUNWAY.x + end * (RUNWAY.length / 2 - 12), y + 0.03, RUNWAY.z + i * 3.6);
      group.add(bar);
    }
  }
  // Edge lights, warm white; green at the thresholds.
  const lightGeo = new THREE.SphereGeometry(0.32, 6, 5);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x3eff7a });
  for (let x = -RUNWAY.length / 2; x <= RUNWAY.length / 2; x += 40) {
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(lightGeo, edgeMat);
      light.position.set(RUNWAY.x + x, y + 0.4, RUNWAY.z + side * (RUNWAY.width / 2 + 1.5));
      group.add(light);
    }
  }
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(lightGeo, greenMat);
      light.position.set(RUNWAY.x + end * RUNWAY.length / 2, y + 0.4, RUNWAY.z + side * (RUNWAY.width / 2 + 1.5));
      group.add(light);
    }
  }
  scene.add(group);
}

/** A hangar and a little tower beside the strip, so home reads as home. */
function buildBuildings(scene) {
  const wall = new THREE.MeshLambertMaterial({ color: '#d8cbb2' });
  const roof = new THREE.MeshLambertMaterial({ color: '#9e4a2a' });
  const hangar = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(26, 7, 16), wall);
  base.position.y = 3.5;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.4, 26, 3, 1), roof);
  top.rotation.z = Math.PI / 2;
  top.rotation.y = Math.PI / 2;
  top.position.y = 8.6;
  top.scale.set(1, 1, 0.62);
  hangar.add(base, top);
  hangar.position.set(RUNWAY.x - 60, RUNWAY_ELEVATION, RUNWAY.z + 52);
  scene.add(hangar);

  const tower = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.5, 15, 4.5), wall);
  shaft.position.y = 7.5;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 6.4),
    new THREE.MeshPhongMaterial({ color: 0x2a4258, shininess: 80 }));
  cab.position.y = 16.6;
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd23e }));
  beacon.position.y = 19;
  tower.add(shaft, cab, beacon);
  tower.position.set(RUNWAY.x + 90, RUNWAY_ELEVATION, RUNWAY.z + 44);
  scene.add(tower);
  return beacon;
}

function buildTrees(scene, random) {
  const COUNT = 520;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 5);
  const crownGeo = new THREE.ConeGeometry(2.1, 5.2, 6);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: '#6b4a2f' }), COUNT);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: PALETTE.forest }), COUNT);
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const place = new THREE.Vector3();
  let placed = 0;
  let guard = 0;
  while (placed < COUNT && guard < COUNT * 30) {
    guard += 1;
    const x = random.range(-WORLD.size / 2, WORLD.size / 2);
    const z = random.range(-WORLD.size / 2, WORLD.size / 2);
    const h = terrainHeight(x, z);
    if (h < 3.5 || h > 42) continue;
    if (groundSlope(x, z) > 0.5) continue;
    if (Math.abs(x - RUNWAY.x) < RUNWAY.length / 2 + 30 && Math.abs(z - RUNWAY.z) < 70) continue;
    const s = random.range(0.8, 1.7);
    quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), random.range(0, Math.PI * 2));
    scale.set(s, s, s);
    place.set(x, h + 1.1 * s, z);
    matrix.compose(place, quat, scale);
    trunks.setMatrixAt(placed, matrix);
    place.y = h + (2.2 + 2.4) * s;
    matrix.compose(place, quat, scale);
    crowns.setMatrixAt(placed, matrix);
    placed += 1;
  }
  trunks.count = placed;
  crowns.count = placed;
  scene.add(trunks, crowns);
}

function buildClouds(scene, random) {
  const clouds = [];
  const material = new THREE.MeshLambertMaterial({ color: 0xfff3e2, transparent: true, opacity: 0.82 });
  for (let i = 0; i < 16; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(random.next() * 3);
    for (let p = 0; p < puffs; p += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(random.range(26, 52), 8, 6), material);
      puff.scale.y = 0.52;
      puff.position.set(p * random.range(24, 40) - puffs * 16, random.range(-4, 4), random.range(-14, 14));
      cloud.add(puff);
    }
    cloud.position.set(
      random.range(-WORLD.size / 2, WORLD.size / 2),
      random.range(280, 430),
      random.range(-WORLD.size / 2, WORLD.size / 2),
    );
    scene.add(cloud);
    clouds.push(cloud);
  }
  return clouds;
}

/** Create the whole scene. Returns handles the game loop drives. */
export function createWorld(canvas, seed) {
  const random = createRandom(seed);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(hex(PALETTE.fog), WORLD.fogNear, WORLD.fogFar);
  const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.3, 12000);

  scene.add(buildSky());

  // Dawn light: a low warm sun and a cool sky fill.
  const sunDir = new THREE.Vector3(
    Math.sin(WORLD.sunAzimuth) * Math.cos(WORLD.sunElevation),
    Math.sin(WORLD.sunElevation),
    -Math.cos(WORLD.sunAzimuth) * Math.cos(WORLD.sunElevation),
  );
  const sun = new THREE.DirectionalLight(0xffd9a0, 1.35);
  sun.position.copy(sunDir).multiplyScalar(3000);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0x8fa3d9, 0x5a4632, 0.58));
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(230, 24),
    new THREE.MeshBasicMaterial({ color: 0xffc46b, fog: false }),
  );
  sunDisc.position.copy(sunDir).multiplyScalar(7800);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);
  const sunHalo = new THREE.Mesh(
    new THREE.CircleGeometry(520, 24),
    new THREE.MeshBasicMaterial({ color: 0xffb36b, fog: false, transparent: true, opacity: 0.22 }),
  );
  sunHalo.position.copy(sunDir).multiplyScalar(7900);
  sunHalo.lookAt(0, 0, 0);
  scene.add(sunHalo);

  // Sea.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.size * 1.6, WORLD.size * 1.6),
    new THREE.MeshPhongMaterial({ color: PALETTE.sea, shininess: 90, specular: 0xffd9a0, transparent: true, opacity: 0.94 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WORLD.seaLevel;
  scene.add(sea);

  scene.add(buildTerrain());

  // Lava pool in the crater.
  const craterY = terrainHeight(VOLCANO.x, VOLCANO.z);
  const lava = new THREE.Mesh(
    new THREE.CircleGeometry(VOLCANO.craterRadius * 0.55, 20),
    new THREE.MeshBasicMaterial({ color: PALETTE.lava }),
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(VOLCANO.x, craterY + 3, VOLCANO.z);
  scene.add(lava);

  buildRunway(scene);
  const beacon = buildBuildings(scene);
  buildTrees(scene, random);
  const clouds = buildClouds(scene, random);

  const ringGroup = new THREE.Group();
  scene.add(ringGroup);
  const zoneGroup = new THREE.Group();
  scene.add(zoneGroup);
  const crateGroup = new THREE.Group();
  scene.add(crateGroup);
  const crates = [];

  let ringMeshes = [];
  let zoneMeshes = [];

  return {
    renderer,
    scene,
    camera,

    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },

    /** Place the mission rings; each gets position and facing. */
    buildRings(defs) {
      while (ringGroup.children.length) ringGroup.remove(ringGroup.children[0]);
      ringMeshes = defs.map((def) => {
        const mesh = new THREE.Mesh(
          new THREE.TorusGeometry(RING.radius, RING.tube, 10, 36),
          new THREE.MeshBasicMaterial({ color: PALETTE.ring, transparent: true, opacity: 0.55 }),
        );
        mesh.position.set(def.x, def.y, def.z);
        mesh.lookAt(def.x + def.nx, def.y + def.ny, def.z + def.nz);
        ringGroup.add(mesh);
        return mesh;
      });
    },

    /** Colour the rings: passed green, next bright and pulsing, rest dim. */
    paintRings(nextIndex, time) {
      for (let i = 0; i < ringMeshes.length; i += 1) {
        const mesh = ringMeshes[i];
        if (i < nextIndex) {
          mesh.material.color.set(0x3ee67a);
          mesh.material.opacity = 0.35;
          mesh.scale.setScalar(1);
        } else if (i === nextIndex) {
          mesh.material.color.set(PALETTE.ringNext);
          mesh.material.opacity = 0.95;
          mesh.scale.setScalar(1 + Math.sin(time * 3.2) * 0.05);
        } else {
          mesh.material.color.set(PALETTE.ring);
          mesh.material.opacity = 0.5;
          mesh.scale.setScalar(1);
        }
      }
    },

    /** Place cargo drop zones: a glowing ring and a light pillar. */
    buildZones(defs) {
      while (zoneGroup.children.length) zoneGroup.remove(zoneGroup.children[0]);
      zoneMeshes = defs.map((def) => {
        const group = new THREE.Group();
        const y = terrainHeight(def.x, def.z);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(16, 22, 28),
          new THREE.MeshBasicMaterial({ color: PALETTE.zone, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(def.x, y + 0.5, def.z);
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(3, 3, 160, 10, 1, true),
          new THREE.MeshBasicMaterial({ color: PALETTE.zone, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
        );
        pillar.position.set(def.x, y + 80, def.z);
        group.add(ring, pillar);
        zoneGroup.add(group);
        return { group, ring, pillar, x: def.x, z: def.z, done: false };
      });
    },

    /** Mark the zone nearest a point as delivered (it turns green). */
    markZoneDone(x, z) {
      let best = null;
      let bestDist = Infinity;
      for (const zone of zoneMeshes) {
        const d = Math.hypot(x - zone.x, z - zone.z);
        if (d < bestDist) { bestDist = d; best = zone; }
      }
      if (best) best.done = true;
    },

    paintZones(time) {
      for (const zone of zoneMeshes) {
        const target = zone.done ? 0x3ee67a : PALETTE.zone;
        zone.ring.material.color.set(target);
        zone.pillar.material.color.set(target);
        zone.pillar.material.opacity = zone.done ? 0.05 : 0.13 + Math.sin(time * 2) * 0.04;
      }
    },

    /** Drop a crate from the aircraft; returns its record. */
    spawnCrate(pos, vel) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.1, 1.1),
        new THREE.MeshLambertMaterial({ color: '#b98a4a' }),
      );
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, 0.2, 1.16),
        new THREE.MeshLambertMaterial({ color: '#5c4630' }),
      );
      mesh.add(strap);
      mesh.position.copy(pos);
      crateGroup.add(mesh);
      const crate = { mesh, vel: vel.clone(), landed: false, spin: Math.random() * 2 - 1 };
      crates.push(crate);
      return crate;
    },

    /** Integrate falling crates; returns crates that landed this step. */
    updateCrates(dt) {
      const landed = [];
      for (const crate of crates) {
        if (crate.landed) continue;
        crate.vel.y -= 9.81 * dt;
        crate.mesh.position.addScaledVector(crate.vel, dt);
        crate.mesh.rotation.x += crate.spin * dt;
        crate.mesh.rotation.z += crate.spin * 0.7 * dt;
        const ground = Math.max(terrainHeight(crate.mesh.position.x, crate.mesh.position.z), 0);
        if (crate.mesh.position.y <= ground + 0.55) {
          crate.mesh.position.y = ground + 0.55;
          crate.landed = true;
          landed.push(crate);
        }
      }
      return landed;
    },

    clearCrates() {
      while (crateGroup.children.length) crateGroup.remove(crateGroup.children[0]);
      crates.length = 0;
    },

    /** Ambient motion: clouds drift, the tower beacon blinks. */
    updateAmbient(dt, time) {
      for (const cloud of clouds) {
        cloud.position.x += dt * 3.2;
        if (cloud.position.x > WORLD.size / 2 + 300) cloud.position.x = -WORLD.size / 2 - 300;
      }
      beacon.material.color.setHex(Math.sin(time * 2.4) > 0 ? 0xffd23e : 0x8a6a1e);
    },

    render() {
      renderer.render(scene, camera);
    },
  };
}
