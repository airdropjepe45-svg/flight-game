// The SKYLANE trainer, built from primitives: a tapered fuselage, low wing
// with dihedral, tail feathers, a spinning two-blade prop, a bubble canopy,
// fixed gear and nav lights. Control surfaces are separate meshes so they
// can deflect with the pilot's inputs. Forward is -Z, up is +Y.

import { PALETTE } from './config.js';

const THREE = window.THREE;

function mat(color, options) {
  return new THREE.MeshLambertMaterial(Object.assign({ color }, options || {}));
}

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Build the aircraft group; returns handles for the moving parts. */
export function buildAircraft() {
  const group = new THREE.Group();
  const body = mat(PALETTE.planeBody);
  const trim = mat(PALETTE.planeTrim);
  const dark = mat(PALETTE.planeDark);
  const glass = new THREE.MeshPhongMaterial({ color: 0x1c2f42, shininess: 90, specular: 0x99ccee });

  // Fuselage: a stretched, tapered cylinder along Z, nose at -Z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.28, 6.4, 10), body);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 0, 0.2);
  group.add(fuselage);

  // Engine cowling and spinner.
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.55, 0.9, 10), trim);
  cowl.rotation.x = Math.PI / 2;
  cowl.position.set(0, 0, -3.1);
  group.add(cowl);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 10), dark);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0, -3.85);
  group.add(spinner);

  // Propeller: two blades in a group that spins around Z.
  const prop = new THREE.Group();
  prop.position.set(0, 0, -3.62);
  const bladeA = box(0.16, 2.3, 0.05, dark, 0, 0, 0);
  const bladeB = box(2.3, 0.16, 0.05, dark, 0, 0, 0);
  const tipA = box(0.17, 0.3, 0.06, trim, 0, 1.02, 0);
  const tipB = box(0.17, 0.3, 0.06, trim, 0, -1.02, 0);
  prop.add(bladeA, bladeB, tipA, tipB);
  group.add(prop);
  // Translucent prop disc, shown when the engine is turning fast.
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.18, 24),
    new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
  );
  disc.position.set(0, 0, -3.63);
  group.add(disc);

  // Canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.scale.set(0.85, 0.8, 1.7);
  canopy.position.set(0, 0.42, -0.7);
  group.add(canopy);

  // Wing: two panels with a touch of dihedral, trim tips.
  const wingL = box(4.4, 0.09, 1.25, body, -2.2, -0.28, -0.55);
  wingL.rotation.z = 0.07;
  const wingR = box(4.4, 0.09, 1.25, body, 2.2, -0.28, -0.55);
  wingR.rotation.z = -0.07;
  const tipL = box(0.5, 0.1, 1.25, trim, -4.35, -0.13, -0.55);
  tipL.rotation.z = 0.07;
  const tipR = box(0.5, 0.1, 1.25, trim, 4.35, -0.13, -0.55);
  tipR.rotation.z = -0.07;
  group.add(wingL, wingR, tipL, tipR);

  // Ailerons (hinged at the trailing edge).
  const aileronGeo = new THREE.BoxGeometry(1.5, 0.06, 0.34);
  const aileronL = new THREE.Mesh(aileronGeo, trim);
  aileronL.position.set(-3.4, -0.2, 0.18);
  const aileronR = new THREE.Mesh(aileronGeo, trim);
  aileronR.position.set(3.4, -0.2, 0.18);
  group.add(aileronL, aileronR);

  // Tail: horizontal stabilizer with elevator, vertical fin with rudder.
  const stab = box(2.9, 0.08, 0.95, body, 0, 0.18, 3.15);
  group.add(stab);
  const elevator = box(2.7, 0.06, 0.34, trim, 0, 0.18, 3.72);
  group.add(elevator);
  const fin = box(0.08, 1.25, 1.15, trim, 0, 0.75, 3.05);
  group.add(fin);
  const rudder = box(0.06, 1.05, 0.4, body, 0, 0.68, 3.72);
  group.add(rudder);

  // Fixed landing gear: two mains and a tail wheel.
  const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6);
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, dark);
    leg.position.set(side * 0.85, -0.75, -0.9);
    leg.rotation.z = side * 0.25;
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.98, -1.15, -0.9);
    group.add(leg, wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), dark);
  tailWheel.position.set(0, -0.45, 3.3);
  group.add(tailWheel);

  // Nav lights: red port, green starboard, white tail — emissive so they
  // read as lit at dawn.
  const lightGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const lightL = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xff2a1e }));
  lightL.position.set(-4.62, -0.1, -0.55);
  const lightR = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0x2aff5e }));
  lightR.position.set(4.62, -0.1, -0.55);
  const lightT = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xfff6d8 }));
  lightT.position.set(0, 0.2, 3.95);
  group.add(lightL, lightR, lightT);

  // A soft blob shadow that hugs the ground under the aircraft.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;

  return { group, prop, disc, aileronL, aileronR, elevator, rudder, shadow };
}

/** Pose the aircraft from flight state: position, attitude, moving parts. */
export function poseAircraft(parts, state, dt) {
  const { group, prop, disc, aileronL, aileronR, elevator, rudder } = parts;
  group.position.copy(state.pos);
  group.rotation.set(0, 0, 0);
  group.rotateY(state.yaw);
  group.rotateX(state.pitch);
  group.rotateZ(state.roll);

  const spin = state.engineOn ? 14 + state.throttle * 46 : state.speed * 0.4;
  prop.rotation.z += spin * dt;
  disc.material.opacity = state.engineOn ? 0.05 + state.throttle * 0.14 : 0;

  const rollDeflect = state.controls.roll * 0.5;
  aileronL.rotation.x = rollDeflect;
  aileronR.rotation.x = -rollDeflect;
  elevator.rotation.x = -state.controls.pitch * 0.45;
  rudder.rotation.y = state.controls.rudder * 0.5;
}
