// Arunika Skies — autopilot. One job: fly the plane toward a target the way
// a careful pilot would, so screenshots can be staged by playing the real
// rules forward. It only reads the plane's state and returns an input
// vector in the same shape input.js produces.
import { PLANE } from './config.js';
import { angleDiff } from './plane.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Autopilot {
  // mode 'fly': steer to a point {x,y,z} at speedKts.
  // mode 'land': fly the glide to a runway, flare, touch down.
  constructor() {
    this.mode = 'fly';
    this.target = null;
    this.speedKts = 110;
    this.runway = null;
  }

  flyTo(point, speedKts = 110) {
    this.mode = 'fly';
    this.target = point;
    this.speedKts = speedKts;
  }

  landOn(runway) {
    this.mode = 'land';
    this.runway = runway;
    this.speedKts = 78;
  }

  inputFor(plane) {
    if (this.mode === 'land' && this.runway) return this._landInput(plane);
    if (!this.target) return { pitch: 0, roll: 0, throttle: 0, rudder: 0 };
    return this._flyInput(plane, this.target, this.speedKts);
  }

  _flyInput(plane, target, speedKts) {
    const dx = target.x - plane.x;
    const dy = target.y - plane.y;
    const dz = target.z - plane.z;
    const dist = Math.hypot(dx, dz);
    const wantHeading = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const headErr = angleDiff(wantHeading, plane.heading);
    const wantBank = clamp(headErr * 1.4, -PLANE.maxBankDeg, PLANE.maxBankDeg);
    const roll = clamp((wantBank - plane.bank) * 0.09, -1, 1);
    const wantPitch = clamp(dy * 0.09, -14, 18);
    const pitch = clamp((wantPitch - plane.pitch) * 0.12, -1, 1);
    const wantThrottle = clamp(0.55 + (speedKts - plane.speedKts) * 0.02, 0, 1);
    const throttle = clamp((wantThrottle - plane.throttle) * 2.5, -1, 1);
    const rudder = clamp(-headErr * 0.01, -0.4, 0.4);
    return { pitch, roll, throttle, rudder };
  }

  _landInput(plane) {
    const rw = this.runway;
    const rad = (rw.headingDeg * Math.PI) / 180;
    const ux = Math.sin(rad);
    const uz = -Math.cos(rad);
    const dx = plane.x - rw.cx;
    const dz = plane.z - rw.cz;
    const u = dx * ux + dz * uz; // along runway, + past the centre
    // Distance to the near threshold, positive while still approaching it.
    const distToThreshold = -u - rw.length / 2;
    // 3-degree glide while approaching, then flare down to the strip.
    const wantAlt = rw.elev + (distToThreshold > 0 ? Math.max(8, distToThreshold * 0.055) : 0.5);
    const altErr = wantAlt - plane.y;
    // Steer at a point on the centreline 150 m ahead of the plane, so a
    // lateral offset turns into a heading error that actually corrects it.
    const aimU = Math.max(-rw.length / 2, Math.min(rw.length / 2 + 100, u + 150));
    const aim = { x: rw.cx + ux * aimU, z: rw.cz + uz * aimU };
    const wantHeading = (Math.atan2(aim.x - plane.x, -(aim.z - plane.z)) * 180) / Math.PI;
    const headErr = angleDiff(wantHeading, plane.heading);
    let wantBank = clamp(headErr * 1.8, -30, 30);
    if (distToThreshold < 30) wantBank *= 0.3; // wings level over the strip
    const roll = clamp((wantBank - plane.bank) * 0.1, -1, 1);
    // Feed the glide slope forward: without it the plane only chases the
    // path and never catches it. Flare flattens the descent over the strip.
    const glidePitch = distToThreshold > 0 ? -3.2 : -1.5;
    let wantPitch = clamp(altErr * 0.5 + glidePitch, -10, 10);
    if (distToThreshold < 60) wantPitch = clamp(wantPitch, -5, 5);
    const pitch = clamp((wantPitch - plane.pitch) * 0.12, -1, 1);
    const wantSpeed = distToThreshold < 120 ? 68 : 78;
    const wantThrottle = clamp(0.42 + (wantSpeed - plane.speedKts) * 0.02, 0, 1);
    const throttle = clamp((wantThrottle - plane.throttle) * 2.5, -1, 1);
    return { pitch, roll, throttle, rudder: clamp(-headErr * 0.01, -0.3, 0.3) };
  }
}
