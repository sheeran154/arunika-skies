// Seeded random numbers. One job: every random choice in the game draws from
// here, so the same seed always builds the same archipelago, rings and gusts.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, min, max) {
  return min + rng() * (max - min);
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// Smooth 1D value noise in [-1, 1] from a seeded lattice. Used for ridge
// detail on the terrain and for slow wind gusts.
export function makeNoise1D(seed) {
  const rng = mulberry32(seed);
  const lattice = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) lattice[i] = rng() * 2 - 1;
  const at = (i) => lattice[((i % 256) + 256) % 256];
  return function noise(x) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return at(i) * (1 - u) + at(i + 1) * u;
  };
}

// Smooth 2D value noise in [-1, 1].
export function makeNoise2D(seed) {
  const rng = mulberry32(seed);
  const lattice = new Float32Array(256 * 256);
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = rng() * 2 - 1;
  const at = (x, y) => lattice[(((y % 256) + 256) % 256) * 256 + (((x % 256) + 256) % 256)];
  return function noise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy);
    const b = at(ix + 1, iy);
    const c = at(ix, iy + 1);
    const d = at(ix + 1, iy + 1);
    return a * (1 - ux) * (1 - uy) + b * ux * (1 - uy) + c * (1 - ux) * uy + d * ux * uy;
  };
}
