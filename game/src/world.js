// Arunika Skies — the archipelago. One job: build every visible thing that is
// not the plane, and answer "how high is the ground here?" for the physics.
// Terrain, ocean, runways, rings, clouds and sky all come from one seed, so a
// screenshot staged from a seed always shows the same world.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, PALETTE, ISLANDS, RUNWAYS } from './config.js';
import { mulberry32, makeNoise2D, range } from './random.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Height of the ground at (x, z), metres above sea level. Pure function of
// the seed: the mesh, the physics and the landing checks all call this one.
export function makeHeightAt(seed) {
  const noise = makeNoise2D(seed + 7);
  return function heightAt(x, z) {
    let h = -18;
    for (const island of ISLANDS) {
      const dx = (x - island.cx) / island.radius;
      const dz = (z - island.cz) / island.radius;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d >= 1) continue;
      const s = 1 - d;
      const ridge = noise(x * 0.012 + 31, z * 0.012 + 17) * 11 * s;
      h = Math.max(h, island.peak * Math.pow(s, 1.5) * (0.82 + 0.18 * noise(x * 0.05, z * 0.05)) + ridge);
    }
    // Flatten the ground under each runway so landings have a real strip.
    for (const rw of RUNWAYS) {
      const rad = (rw.headingDeg * Math.PI) / 180;
      const ux = Math.sin(rad);
      const uz = -Math.cos(rad);
      const vx = Math.cos(rad);
      const vz = Math.sin(rad);
      const dx = x - rw.cx;
      const dz = z - rw.cz;
      const u = dx * ux + dz * uz;
      const v = dx * vx + dz * vz;
      const du = Math.abs(u) - rw.length / 2;
      const dv = Math.abs(v) - rw.width / 2;
      const outside = Math.max(du, dv);
      if (outside < 70) {
        const blend = 1 - smooth(0, 70, Math.max(0, outside));
        h = h * (1 - blend) + rw.elev * blend;
      }
      // Carve a clear approach corridor past both ends, rising gently, so
      // a 3-degree glide never meets a hillside on final. Only ever lowers
      // high ground; sea and low land are untouched.
      const beyond = Math.abs(u) - rw.length / 2;
      if (beyond > 0 && beyond < 700 && Math.abs(v) < rw.width / 2 + 45) {
        const target = rw.elev + beyond * 0.02;
        const edge = 1 - smooth(0, 45, Math.max(0, Math.abs(v) - rw.width / 2));
        const endFade = 1 - smooth(500, 700, beyond);
        const blend = edge * endFade;
        const carved = Math.min(h, target);
        h = h * (1 - blend) + carved * blend;
      }
    }
    return h;
  };
}

function terrainColor(h, slope, noise, out) {
  // slope: 0 flat .. 1 cliff, from a finite difference of the heightfield.
  if (h <= 1.2) return out.setHex(PALETTE.sand);
  if (h <= 3.2) return out.setHex(PALETTE.sand).lerp(new THREE.Color(PALETTE.grass), smooth(1.2, 3.2, h));
  if (slope > 0.55) return out.setHex(PALETTE.rock);
  const g = new THREE.Color(PALETTE.grass).lerp(new THREE.Color(PALETTE.jungle), clamp01(noise * 0.5 + 0.5));
  if (h > 55) g.lerp(new THREE.Color(PALETTE.rock), smooth(55, 85, h));
  return out.copy(g);
}

function buildTerrain(heightAt, seed) {
  const seg = 150;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const noise = makeNoise2D(seed + 21);
  const c = new THREE.Color();
  const half = WORLD.size / 2;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const e = 12;
    const slope = Math.min(1, Math.abs(heightAt(x + e, z) - h) / e + Math.abs(heightAt(x, z + e) - h) / e);
    terrainColor(h, slope, noise(x * 0.02, z * 0.02), c);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo.toNonIndexed(),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );
  mesh.position.set(0, 0, 0);
  return mesh;
}

function buildOcean() {
  const geo = new THREE.PlaneGeometry(7000, 7000, 56, 56);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhongMaterial({ color: PALETTE.ocean, shininess: 90, specular: 0x99ccff, transparent: true, opacity: 0.96 }),
  );
  mesh.position.y = WORLD.seaLevel;
  mesh.userData.base = geo.attributes.position.array.slice();
  return mesh;
}

function buildRunwayStrip(rw) {
  const group = new THREE.Group();
  const rad = (rw.headingDeg * Math.PI) / 180;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(rw.length, 0.4, rw.width),
    new THREE.MeshLambertMaterial({ color: PALETTE.runway }),
  );
  strip.position.y = 0.2;
  group.add(strip);
  // Centreline dashes.
  const dashGeo = new THREE.BoxGeometry(18, 0.1, 2.2);
  const dashMat = new THREE.MeshBasicMaterial({ color: PALETTE.runwayMark });
  for (let u = -rw.length / 2 + 40; u < rw.length / 2 - 30; u += 46) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(u, 0.45, 0);
    group.add(dash);
  }
  // Threshold bars at both ends.
  const barGeo = new THREE.BoxGeometry(4, 0.1, rw.width * 0.8);
  for (const u of [-rw.length / 2 + 12, rw.length / 2 - 12]) {
    const bar = new THREE.Mesh(barGeo, dashMat);
    bar.position.set(u, 0.45, 0);
    group.add(bar);
  }
  // Windsock on the side.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 9, 6),
    new THREE.MeshLambertMaterial({ color: 0xdddddd }),
  );
  pole.position.set(0, 4.5, rw.width / 2 + 14);
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 5, 8),
    new THREE.MeshBasicMaterial({ color: 0xff7a1a }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(3.4, 8.6, rw.width / 2 + 14);
  group.add(sock);
  group.position.set(rw.cx, rw.elev, rw.cz);
  // Local +X is the strip's long axis; rotate it onto the runway heading
  // (sin h, -cos h): rotation.y = PI/2 - h. (-h alone turns the strip 90
  // degrees across the runway, which is how the strips shipped sideways.)
  group.rotation.y = Math.PI / 2 - rad;
  return group;
}

function buildHangar(rw) {
  const group = new THREE.Group();
  const hangar = new THREE.Mesh(
    new THREE.BoxGeometry(26, 10, 18),
    new THREE.MeshLambertMaterial({ color: 0xd8e2e8, flatShading: true }),
  );
  hangar.position.set(-rw.length / 2 - 30, 5, rw.width / 2 + 34);
  group.add(hangar);
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(9, 9, 26, 3, 1),
    new THREE.MeshLambertMaterial({ color: PALETTE.planeTrim, flatShading: true }),
  );
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.position.set(-rw.length / 2 - 30, 10, rw.width / 2 + 34);
  roof.scale.set(1, 1, 0.62);
  group.add(roof);
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(8, 22, 8),
    new THREE.MeshLambertMaterial({ color: 0xeef3f6, flatShading: true }),
  );
  tower.position.set(-rw.length / 2 - 30, 11, -rw.width / 2 - 26);
  group.add(tower);
  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(10, 4, 10),
    new THREE.MeshPhongMaterial({ color: 0x2b6cb0, shininess: 120 }),
  );
  cab.position.set(-rw.length / 2 - 30, 24, -rw.width / 2 - 26);
  group.add(cab);
  const rad = (rw.headingDeg * Math.PI) / 180;
  group.position.set(rw.cx, rw.elev, rw.cz);
  group.rotation.y = Math.PI / 2 - rad; // same heading alignment as the strip
  return group;
}

// The ring course: a loop that visits every island, altitudes 150-300 m.
function ringCourse(seed) {
  const rng = mulberry32(seed + 99);
  const stops = [
    [-300, -650, 190], [850, -550, 230], [0, 40, 170], [1050, 850, 260],
    [-750, 900, 210], [-950, -650, 180], [300, -900, 280], [-200, 500, 200],
  ];
  const rings = [];
  for (let i = 0; i < 8; i += 1) {
    const [x, z, alt] = stops[i];
    rings.push({
      x: x + range(rng, -40, 40),
      y: alt + range(rng, -25, 25),
      z: z + range(rng, -40, 40),
    });
  }
  return rings;
}

function buildSky() {
  const geo = new THREE.SphereGeometry(6000, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(PALETTE.skyTop) },
      horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 horizon; void main(){ float h = normalize(vP).y; float t = clamp(h * 1.6 + 0.22, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, top, t), 1.0); }',
  });
  return new THREE.Mesh(geo, mat);
}

function buildClouds(seed) {
  const rng = mulberry32(seed + 55);
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, flatShading: true });
  const puffs = [];
  for (let i = 0; i < 34; i += 1) {
    const puff = new THREE.Group();
    const n = 4 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j += 1) {
      const s = new THREE.Mesh(geo, mat);
      const r = range(rng, 14, 30);
      s.scale.set(r * range(rng, 1.2, 1.9), r * range(rng, 0.45, 0.7), r);
      s.position.set(range(rng, -34, 34), range(rng, -4, 6), range(rng, -18, 18));
      puff.add(s);
    }
    puff.position.set(range(rng, -1900, 1900), range(rng, 260, 520), range(rng, -1900, 1900));
    puff.userData.speed = range(rng, 1.5, 4);
    group.add(puff);
    puffs.push(puff);
  }
  return { group, puffs };
}

export function buildWorld(scene, seed) {
  const heightAt = makeHeightAt(seed);
  scene.fog = new THREE.Fog(PALETTE.fog, 900, 5200);

  const sun = new THREE.DirectionalLight(0xfff4d6, 2.4);
  sun.position.set(1200, 1800, 600);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xbcd8e8, 1.15));
  scene.add(buildSky());

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(90, 24),
    new THREE.MeshBasicMaterial({ color: PALETTE.sun, fog: false }),
  );
  sunDisc.position.set(2400, 1500, -3800);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);

  const terrain = buildTerrain(heightAt, seed);
  scene.add(terrain);
  const ocean = buildOcean();
  scene.add(ocean);

  const runwayGroups = RUNWAYS.map((rw) => {
    const g = buildRunwayStrip(rw);
    scene.add(g);
    return g;
  });
  scene.add(buildHangar(RUNWAYS[0]));

  const course = ringCourse(seed);
  const ringGeo = new THREE.TorusGeometry(18, 1.5, 10, 30);
  const rings = course.map((p) => {
    const mat = new THREE.MeshBasicMaterial({ color: PALETTE.ring, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = Math.PI / 2;
    mesh.userData.baseScale = 1;
    scene.add(mesh);
    return { mesh, x: p.x, y: p.y, z: p.z, passed: false };
  });

  const clouds = buildClouds(seed);
  scene.add(clouds.group);

  const clock = { t: 0 };
  return {
    heightAt,
    rings,
    runways: RUNWAYS,
    update(dt, elapsed) {
      clock.t = elapsed;
      // Gentle ocean swell.
      const pos = ocean.geometry.attributes.position;
      const base = ocean.userData.base;
      for (let i = 0; i < pos.count; i += 1) {
        const bx = base[i * 3];
        const bz = base[i * 3 + 2];
        pos.setY(i, Math.sin(bx * 0.006 + elapsed * 0.7) * 0.9 + Math.cos(bz * 0.008 + elapsed * 0.5) * 0.9);
      }
      pos.needsUpdate = true;
      ocean.geometry.computeVertexNormals();
      for (const puff of clouds.puffs) {
        puff.position.x += puff.userData.speed * dt;
        if (puff.position.x > 2100) puff.position.x = -2100;
      }
      // Pulse the next ring so the eye finds it.
      for (const ring of rings) {
        if (ring.passed) {
          ring.mesh.material.color.setHex(PALETTE.ringDone);
          ring.mesh.scale.setScalar(1);
        }
      }
    },
    pulseRing(ring, elapsed) {
      if (!ring || ring.passed) return;
      const s = 1 + 0.08 * Math.sin(elapsed * 5);
      ring.mesh.scale.setScalar(s);
    },
  };
}
