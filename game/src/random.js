// A tiny seeded random generator (mulberry32). One seed fixes the noise in
// the terrain, the cloud drift and the tree scatter, so a screenshot scene
// with a given seed always frames the same world.

export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(lo, hi) { return lo + next() * (hi - lo); },
    int(lo, hi) { return Math.floor(lo + next() * (hi - lo + 1)); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
  };
}

/** Smooth value noise on a coarse lattice, sampled from a seeded generator. */
export function createNoise2D(seed, cells) {
  const random = createRandom(seed);
  const lattice = new Float32Array((cells + 1) * (cells + 1));
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = random.next();
  function sample(u, v) {
    const x = Math.min(cells - 0.001, Math.max(0, u * cells));
    const y = Math.min(cells - 0.001, Math.max(0, v * cells));
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = lattice[iy * (cells + 1) + ix];
    const b = lattice[iy * (cells + 1) + ix + 1];
    const c = lattice[(iy + 1) * (cells + 1) + ix];
    const d = lattice[(iy + 1) * (cells + 1) + ix + 1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  return { sample };
}
