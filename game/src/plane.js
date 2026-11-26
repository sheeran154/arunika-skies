// Arunika Skies — the island hopper and how it flies. One job: the plane's
// mesh, its arcade flight model, and the surface checks (landing, bounce,
// crash, ditching) that turn a flight into a result.
import * as THREE from '../vendor/three.module.min.js';
import { PLANE, LANDING, PALETTE, RUNWAYS } from './config.js';

const KTS_TO_MS = 0.514444;
const DEG = Math.PI / 180;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function angleDiff(a, b) {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

// The plane, built from primitives: a twin-prop island hopper in Arunika
// orange and cream. Nose points down local -Z, so rotation.y = heading.
export function buildPlaneMesh() {
  const group = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color: PALETTE.planeBody, flatShading: true });
  const cream = new THREE.MeshLambertMaterial({ color: PALETTE.planeWing, flatShading: true });
  const trim = new THREE.MeshLambertMaterial({ color: PALETTE.planeTrim, flatShading: true });
  const dark = new THREE.MeshPhongMaterial({ color: 0x1c2733, shininess: 140 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 10.5, 10), body);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.6, 10), body);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -6.4;
  group.add(nose);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 10), body);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.z = 6.3;
  group.add(tailCone);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 3.4), dark);
  canopy.position.set(0, 1.15, -2.6);
  group.add(canopy);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.32, 3.1), cream);
  wing.position.set(0, 0.1, -0.6);
  group.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 3.1), body);
    tip.position.set(side * 7.3, 0.1, -0.6);
    group.add(tip);
  }

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, 1.9), cream);
  hStab.position.set(0, 0.5, 6.4);
  group.add(hStab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.1, 2.6), body);
  fin.position.set(0, 1.7, 6.2);
  group.add(fin);
  const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 2.6), trim);
  finTip.position.set(0, 3.1, 6.2);
  group.add(finTip);

  // Twin engines with spinning props.
  const props = [];
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 3.2, 8), trim);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 3.6, -0.15, -1.4);
    group.add(nacelle);
    const prop = new THREE.Group();
    const bladeGeo = new THREE.BoxGeometry(0.28, 4.6, 0.12);
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.75 });
    const b1 = new THREE.Mesh(bladeGeo, bladeMat);
    const b2 = new THREE.Mesh(bladeGeo, bladeMat);
    b2.rotation.z = Math.PI / 2;
    prop.add(b1, b2);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 8), dark);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);
    prop.position.set(side * 3.6, -0.15, -3.2);
    group.add(prop);
    props.push(prop);
  }

  // Landing gear (retracts visually when up).
  const gear = new THREE.Group();
  const legMat = new THREE.MeshLambertMaterial({ color: 0x444444 });
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [0, 4.6]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 6), legMat);
    leg.position.set(x, -1.9, z);
    gear.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, -2.6, z);
    gear.add(wheel);
  }
  group.add(gear);

  // Navigation lights.
  const light = (color, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    group.add(m);
  };
  light(0xff2222, -7.8, 0.15, -0.6);
  light(0x22ff66, 7.8, 0.15, -0.6);
  light(0xffffff, 0, 0.4, 7.4);

  return { group, props, gear };
}

export class Plane {
  constructor(mesh) {
    this.mesh = mesh.group;
    this.props = mesh.props;
    this.gear = mesh.gear;
    this.reset(0);
  }

  reset(runway) {
    const rw = RUNWAYS[runway];
    const rad = rw.headingDeg * DEG;
    // Sit on the runway, facing its heading, props idling.
    this.x = rw.cx - Math.sin(rad) * (rw.length / 2 - 60);
    this.z = rw.cz + Math.cos(rad) * (rw.length / 2 - 60);
    this.y = rw.elev + 2.6;
    this.heading = rw.headingDeg;
    this.pitch = 0;
    this.bank = 0;
    this.speedKts = 0;
    this.throttle = 0;
    this.fuel = PLANE.fuelCapacity;
    this.damage = 0;
    this.gearDown = true;
    this.flaps = false;
    this.onGround = true;
    this.vyMs = 0;
    this.runway = runway;
    this.propAngle = 0;
  }

  place(x, y, z, heading, speedKts, throttle) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.heading = heading;
    this.pitch = 0;
    this.bank = 0;
    this.speedKts = speedKts;
    this.throttle = throttle;
    this.onGround = false;
    this.gearDown = false;
    this.vyMs = 0;
  }

  get speedMs() {
    return this.speedKts * KTS_TO_MS;
  }

  get stallKts() {
    return PLANE.stallSpeedKts - (this.flaps ? 12 : 0);
  }

  step(dt, input, wind) {
    // Throttle.
    this.throttle = clamp(this.throttle + input.throttle * PLANE.throttleRatePerSec * dt, 0, 1);
    if (this.fuel <= 0) this.throttle = Math.max(0, this.throttle - dt);
    const maxSpeed = PLANE.maxSpeedKts - (this.flaps ? 26 : 0);
    const target = this.onGround
      ? this.throttle * maxSpeed
      : this.throttle * maxSpeed;
    const rate = PLANE.accelKtsPerSec * dt;
    this.speedKts += clamp(target - this.speedKts, -rate, rate);

    // Attitude.
    this.pitch = clamp(this.pitch + input.pitch * PLANE.pitchRateDegPerSec * dt, -PLANE.maxPitchDeg, PLANE.maxPitchDeg);
    if (this.speedKts < this.stallKts && !this.onGround) {
      this.pitch = lerp(this.pitch, -9, Math.min(1, dt * 1.5));
    }
    if (input.roll !== 0) {
      this.bank = clamp(this.bank + input.roll * PLANE.bankRateDegPerSec * dt, -PLANE.maxBankDeg, PLANE.maxBankDeg);
    } else {
      const toZero = PLANE.levelRateDegPerSec * dt;
      this.bank = Math.abs(this.bank) <= toZero ? 0 : this.bank - Math.sign(this.bank) * toZero;
    }
    const speedFactor = clamp(this.speedKts / PLANE.maxSpeedKts, 0, 1);
    this.heading = (this.heading + (this.bank / PLANE.maxBankDeg) * PLANE.turnRateDegPerSec * speedFactor * dt
      + input.rudder * PLANE.rudderRateDegPerSec * dt + 360) % 360;

    // Vertical speed and position.
    let vy = this.speedMs * Math.sin(this.pitch * DEG);
    if (this.speedKts < this.stallKts && !this.onGround) {
      vy -= (this.stallKts - this.speedKts) * 0.35;
    }
    if (this.onGround) vy = 0;
    this.vyMs = vy;
    const hRad = this.heading * DEG;
    const fx = Math.sin(hRad);
    const fz = -Math.cos(hRad);
    this.x += (fx * this.speedMs + wind.x) * dt;
    this.z += (fz * this.speedMs + wind.z) * dt;
    this.y += vy * dt;

    // Fuel.
    if (!this.onGround || this.throttle > 0.05) {
      this.fuel = Math.max(0, this.fuel - (PLANE.fuelDrainPerSec + this.throttle * PLANE.fuelDrainThrottle) * dt);
    }

    // Takeoff: enough speed and a pull on the stick lifts off.
    if (this.onGround && this.speedKts > this.stallKts + 4 && this.pitch > 4) {
      this.onGround = false;
      this.y += 0.5;
    }

    // Prop spin follows throttle.
    this.propAngle += (4 + this.throttle * 46) * dt;
    for (const prop of this.props) prop.rotation.z = this.propAngle;
    this.gear.visible = this.gearDown;

    // Mesh follows the state.
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.set(this.pitch * DEG, this.heading * DEG, -this.bank * DEG, 'YXZ');
  }

  // What the ground does to the plane this step. Returns null, or an event:
  // { type: 'land'|'bounce'|'crash'|'water', quality?, runway? }.
  surfaceCheck(heightAt) {
    const ground = heightAt(this.x, this.z);
    if (this.onGround) return null;
    if (this.y <= ground + 1.2) {
      // Which runway, if any, is under the wheels?
      let over = null;
      let centre = Infinity;
      let headErr = Infinity;
      for (const rw of RUNWAYS) {
        const rad = rw.headingDeg * DEG;
        const ux = Math.sin(rad);
        const uz = -Math.cos(rad);
        const vx = Math.cos(rad);
        const vz = Math.sin(rad);
        const dx = this.x - rw.cx;
        const dz = this.z - rw.cz;
        const u = dx * ux + dz * uz;
        const v = dx * vx + dz * vz;
        if (Math.abs(u) < rw.length / 2 && Math.abs(v) < rw.width / 2) {
          over = rw;
          centre = Math.abs(v);
          headErr = Math.min(Math.abs(angleDiff(this.heading, rw.headingDeg)), Math.abs(angleDiff(this.heading, rw.headingDeg + 180)));
          break;
        }
      }
      const descent = -this.vyMs;
      if (over && this.gearDown) {
        const okSpeed = this.speedKts <= LANDING.maxTouchSpeedKts;
        const okVs = descent <= LANDING.maxTouchVsMs;
        const okBank = Math.abs(this.bank) <= LANDING.maxTouchBankDeg;
        const okHead = headErr <= LANDING.maxHeadingErrorDeg;
        const okCentre = centre <= LANDING.maxCentreOffsetM;
        if (okSpeed && okVs && okBank && okHead && okCentre) {
          const quality = clamp(1 - descent / LANDING.maxTouchVsMs, 0, 1) * 0.5
            + clamp(1 - centre / LANDING.maxCentreOffsetM, 0, 1) * 0.3
            + clamp(1 - headErr / LANDING.maxHeadingErrorDeg, 0, 1) * 0.2;
          return { type: 'land', runway: over, quality };
        }
        if (descent <= LANDING.bounceVsMs && this.speedKts <= 115) {
          return { type: 'bounce', runway: over };
        }
        return { type: 'crash', why: 'runway impact' };
      }
      if (ground <= 0.4) return { type: 'water' };
      return { type: 'crash', why: 'terrain' };
    }
    return null;
  }

  settleOnRunway(runway) {
    this.onGround = true;
    this.y = runway.elev + 2.6;
    this.pitch = 0;
    this.bank = 0;
    this.vyMs = 0;
    this.runway = runway.id;
    this.fuel = PLANE.fuelCapacity;
    this.speedKts = Math.min(this.speedKts, 30);
  }

  bounce(runway) {
    this.y = runway.elev + 3.2;
    this.vyMs = 2.5;
    this.speedKts *= 0.72;
    this.damage = Math.min(PLANE.maxDamage, this.damage + LANDING.hardDamage);
    this.pitch = 2;
  }
}
