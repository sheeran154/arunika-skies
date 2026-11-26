// Arunika Skies — screenshot scenes. One job: stage each named shot by
// playing the real rules forward from a fresh sortie with the autopilot, so
// every screenshot is a frame a real game reaches and the same seed always
// gives the same frame. ?shot=cover|takeoff|landing|storm&seed=1
import { RUNWAYS } from './config.js';

const STEP = 1 / 60;

function runFor(game, seconds, steer, stopWhen) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.mission.phase === 'failed' || game.mission.phase === 'done') break;
    if (game.plane.damage >= 100) break;
    if (stopWhen && stopWhen(game)) break;
    game.simulate(STEP, steer(game));
  }
}

export function stageShot(name, game) {
  const ap = game.autopilot;
  if (name === 'takeoff') {
    game.startMission('rings');
    const rw = RUNWAYS[0];
    const rad = (rw.headingDeg * Math.PI) / 180;
    ap.flyTo({ x: rw.cx + Math.sin(rad) * 1600, y: rw.elev + 130, z: rw.cz - Math.cos(rad) * 1600 }, 115);
    runFor(game, 3.4, () => ap.inputFor(game.plane));
    return { screen: 'play', best: game.mission.score };
  }
  if (name === 'landing') {
    game.startMission('hop');
    const rw = RUNWAYS[1];
    const p = game.plane;
    p.place(rw.cx, rw.elev + 22, rw.cz + 600, rw.headingDeg, 80, 0.45);
    p.gearDown = true;
    p.flaps = true;
    ap.landOn(rw);
    runFor(game, 26, () => ap.inputFor(game.plane), (g) => g.plane.onGround);
    return { screen: 'play', best: game.mission.score };
  }
  if (name === 'storm') {
    game.startMission('storm');
    const ring = game.world.rings[2];
    const p = game.plane;
    p.place(ring.x - 520, ring.y + 25, ring.z + 380, 55, 118, 0.62);
    ap.flyTo({ x: ring.x, y: ring.y, z: ring.z }, 120);
    runFor(game, 7.5, () => ap.inputFor(game.plane));
    return { screen: 'play', best: game.mission.score };
  }
  // Default: 'cover' — ring run, mid-flight, next ring dead ahead.
  game.startMission('rings');
  const ring = game.world.rings[0];
  const p = game.plane;
  p.place(ring.x - 640, ring.y + 30, ring.z + 420, 40, 118, 0.62);
  ap.flyTo({ x: ring.x, y: ring.y, z: ring.z }, 120);
  runFor(game, 9.5, () => ap.inputFor(game.plane));
  return { screen: 'play', best: game.mission.score };
}
