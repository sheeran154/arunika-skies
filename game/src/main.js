// Arunika Skies — the game itself. One job: wire everything together: boot
// the renderer, run the loop, move the camera, switch screens, and expose
// one fixed-step simulate() that both live play and the screenshot stager
// drive. No game rule lives here; rules live in plane.js and missions.js.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, MISSIONS, RUNWAYS } from './config.js';
import { buildWorld } from './world.js';
import { buildPlaneMesh, Plane } from './plane.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { Hud } from './hud.js';
import { Mission } from './missions.js';
import { Autopilot } from './autopilot.js';
import { stageShot } from './shots.js';

const FT_PER_M = 3.28084;
const DEG = Math.PI / 180;

export class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 9000);
    this.world = buildWorld(this.scene, WORLD.seed);
    this.plane = new Plane(buildPlaneMesh());
    this.scene.add(this.plane.mesh);
    this.input = new Input(this.canvas);
    this.sound = new SoundEngine();
    this.hud = new Hud();
    this.autopilot = new Autopilot();
    this.mission = new Mission(MISSIONS[0], this.world, WORLD.seed);
    this.state = 'title'; // title | play | pause | over | done | frozen
    this.missionIndex = 0;
    this.cameraMode = 'chase';
    this.elapsed = 0;
    this.lastT = 0;
    this.lowFuelWarned = false;
    this.camPos = new THREE.Vector3(-1050, 60, -450);
    this.camLook = new THREE.Vector3(-950, 12, -650);
    this.boundaryWarned = false;
    this.shotMode = false;

    this.input.onFirstGesture = () => {
      this.sound.start();
      this.sound.resume();
    };
    window.addEventListener('resize', () => this._resize());
    window.addEventListener('error', (e) => {
      this.hud.setDebug(`ERROR: ${e.message}`);
    });
    this._wireTitle();
  }

  _resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _wireTitle() {
    const list = document.getElementById('mission-list');
    list.innerHTML = '';
    MISSIONS.forEach((m, i) => {
      const btn = document.createElement('button');
      btn.className = 'mission-btn';
      btn.dataset.mission = String(i);
      btn.innerHTML = `<b>${i + 1}. ${m.name}</b><span>${m.blurb}</span>`;
      btn.addEventListener('click', () => {
        this.sound.start();
        this.sound.click();
        this.startMission(i);
      });
      list.appendChild(btn);
    });
    document.getElementById('again-btn').addEventListener('click', () => this.startMission(this.missionIndex));
    document.getElementById('title-btn').addEventListener('click', () => this.toTitle());
    document.getElementById('done-again-btn').addEventListener('click', () => this.startMission(this.missionIndex));
    document.getElementById('done-title-btn').addEventListener('click', () => this.toTitle());
    document.getElementById('resume-btn').addEventListener('click', () => this.togglePause());
    document.getElementById('pause-title-btn').addEventListener('click', () => this.toTitle());
  }

  toTitle() {
    this.state = 'title';
    this.mission = new Mission(MISSIONS[this.missionIndex], this.world, WORLD.seed);
    this.plane.reset(0);
    this.hud.showScreen('title');
    this.hud.update(this._hudState());
  }

  startMission(index) {
    const idx = typeof index === 'string' ? MISSIONS.findIndex((m) => m.id === index) : index;
    this.missionIndex = idx;
    const def = MISSIONS[idx];
    this.mission = new Mission(def, this.world, WORLD.seed);
    this.plane.reset(def.startRunway);
    this.mission.start();
    this.state = 'play';
    this.lowFuelWarned = false;
    this.boundaryWarned = false;
    this.hud.showScreen('none');
    if (!this.shotMode) this.hud.showMessage(def.name, def.blurb, 240);
    this.sound.resume();
  }

  togglePause() {
    if (this.state === 'play') {
      this.state = 'pause';
      this.hud.showScreen('pause');
    } else if (this.state === 'pause') {
      this.state = 'play';
      this.hud.showScreen('none');
      this.sound.resume();
    }
  }

  // One fixed step of the simulation. Live play and the screenshot stager
  // both call this; rendering never steps the rules.
  simulate(dt, input) {
    if (this.state !== 'play' && this.state !== 'frozen') return;
    const wind = this.mission.windAt(this.elapsed);
    this.plane.step(dt, input, wind);
    const surface = this.plane.surfaceCheck(this.world.heightAt);
    const events = this.mission.update(dt, this.plane, surface ? [surface] : []);
    for (const ev of events) this._handleEvent(ev);
    // Soft world edge: steer home instead of letting the pilot get lost.
    const dist = Math.hypot(this.plane.x, this.plane.z);
    if (dist > 2400 && !this.plane.onGround) {
      const homeHeading = (Math.atan2(-this.plane.x, this.plane.z) * 180) / Math.PI;
      const err = ((homeHeading - this.plane.heading + 540) % 360) - 180;
      this.plane.heading = (this.plane.heading + Math.max(-20, Math.min(20, err)) * dt + 360) % 360;
      if (!this.boundaryWarned) {
        this.boundaryWarned = true;
        this.hud.showMessage('TURN BACK', 'You are leaving the archipelago', 150);
      }
    } else if (dist < 2200) {
      this.boundaryWarned = false;
    }
    this.elapsed += dt;
  }

  _handleEvent(ev) {
    if (ev.type === 'ring') {
      this.sound.chime();
      this.hud.showMessage(`RING ${ev.index}/${ev.total}`, `+${ev.bonus}`, 90);
      this.world.pulseRing(this.mission.nextRing, this.elapsed);
    } else if (ev.type === 'land') {
      this.plane.settleOnRunway(ev.runway);
      this.sound.thud();
      if (ev.scored > 0) {
        this.hud.showMessage(`TOUCHDOWN — ${ev.runway.name}`, `+${ev.scored}  •  fuel refilled`, 180);
      } else if (ev.wrong) {
        this.hud.showMessage(`LANDED — ${ev.runway.name}`, 'Wrong runway for this leg — no points', 150);
      } else {
        this.hud.showMessage('TOUCH-AND-GO', '+20  •  fuel refilled', 120);
      }
    } else if (ev.type === 'bounce') {
      this.plane.bounce(ev.runway);
      this.sound.thud();
      this.hud.showMessage('HARD LANDING', 'Too fast or too steep — airframe damaged', 150);
    } else if (ev.type === 'done') {
      this.state = 'done';
      this.sound.fanfare();
      this.hud.showScreen('done', { title: ev.title, lines: ev.lines, score: ev.score });
    } else if (ev.type === 'failed') {
      this.state = 'over';
      this.sound.crash();
      this.hud.showScreen('over', { title: 'SORTIE FAILED', reason: ev.reason, score: ev.score });
    }
  }

  _hudState() {
    const p = this.plane;
    const wind = this.mission.windAt(this.elapsed);
    return {
      altFt: Math.max(0, p.y * FT_PER_M),
      spdKts: p.speedKts,
      hdgDeg: p.heading,
      throttle: p.throttle,
      fuel: p.fuel,
      damage: p.damage,
      score: this.mission.score,
      objective: this.mission.objectiveText,
      timerSec: this.mission.timerSec,
      pitchDeg: p.pitch,
      bankDeg: p.bank,
      gear: p.gearDown,
      flaps: p.flaps,
      windKts: wind.kts,
      view: this.cameraMode,
    };
  }

  _updateCamera(dt) {
    const p = this.plane;
    const hRad = p.heading * DEG;
    const fx = Math.sin(hRad);
    const fz = -Math.cos(hRad);
    if (this.cameraMode === 'cockpit') {
      this.plane.mesh.visible = true;
      const cx = p.x + fx * 2.2;
      const cy = p.y + 1.6;
      const cz = p.z + fz * 2.2;
      this.camera.position.set(cx, cy, cz);
      const look = new THREE.Vector3(p.x + fx * 120, p.y + Math.sin(p.pitch * DEG) * 120, p.z + fz * 120);
      this.camera.lookAt(look);
      this.camera.up.set(-Math.sin(p.bank * DEG), Math.cos(p.bank * DEG), 0);
      return;
    }
    this.plane.mesh.visible = true;
    this.camera.up.set(0, 1, 0);
    const dist = 17 + p.speedKts * 0.02;
    const want = new THREE.Vector3(
      p.x - fx * dist + -Math.sin(p.bank * DEG) * 2,
      p.y + 5.2 + p.speedKts * 0.008,
      p.z - fz * dist,
    );
    const look = new THREE.Vector3(p.x + fx * 34, p.y + Math.sin(p.pitch * DEG) * 26 + 1.5, p.z + fz * 34);
    if (dt >= 0.5) {
      // Snap (used once to frame a staged screenshot): no lag, no drift.
      this.camPos.copy(want);
      this.camLook.copy(look);
    } else {
      const k = 1 - Math.exp(-dt * 3.2);
      this.camPos.lerp(want, k);
      this.camLook.lerp(look, 1 - Math.exp(-dt * 5));
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  _titleCamera(dt) {
    // Slow orbit around the parked hopper on the home runway.
    const t = this.elapsed * 0.05;
    const rw = RUNWAYS[0];
    const cx = rw.cx + Math.cos(t) * 42;
    const cz = rw.cz + Math.sin(t) * 42;
    this.camera.position.set(cx, rw.elev + 12, cz);
    this.camera.lookAt(this.plane.x, this.plane.y + 1, this.plane.z);
  }

  _handleKeys() {
    const input = this.input;
    if (input.take('KeyP') || input.take('Escape')) {
      if (this.state === 'play' || this.state === 'pause') this.togglePause();
    }
    if (this.state === 'title') {
      if (input.take('Digit1')) this.startMission(0);
      if (input.take('Digit2')) this.startMission(1);
      if (input.take('Digit3')) this.startMission(2);
      return;
    }
    if (input.take('KeyR')) {
      if (this.state === 'over' || this.state === 'done' || this.state === 'play') this.startMission(this.missionIndex);
    }
    if (input.take('KeyC')) {
      this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
      this.hud.showMessage(this.cameraMode === 'chase' ? 'CHASE VIEW' : 'COCKPIT VIEW', '', 70);
    }
    if (input.take('KeyF')) {
      this.plane.flaps = !this.plane.flaps;
      this.hud.showMessage(this.plane.flaps ? 'FLAPS DOWN' : 'FLAPS UP', '', 60);
    }
    if (input.take('KeyG')) {
      this.plane.gearDown = !this.plane.gearDown;
      this.hud.showMessage(this.plane.gearDown ? 'GEAR DOWN' : 'GEAR UP', '', 60);
    }
    if (input.take('KeyM')) {
      this.sound.setMuted(!this.sound.muted);
      this.hud.showMessage(this.sound.muted ? 'SOUND OFF' : 'SOUND ON', '', 60);
    }
  }

  frame(t) {
    requestAnimationFrame((nt) => this.frame(nt));
    const dt = Math.min(0.05, Math.max(0.0001, (t - this.lastT) / 1000 || 0.016));
    this.lastT = t;
    this._handleKeys();
    if (this.state === 'title') {
      this.elapsed += dt;
      this._titleCamera(dt);
      this.world.update(dt, this.elapsed);
      this.hud.update(this._hudState());
    } else if (this.state === 'play') {
      this.simulate(dt, this.input.vector());
      this.world.update(dt, this.elapsed);
      this._updateCamera(dt);
      this.hud.update(this._hudState());
      this.sound.update(this.plane.throttle, this.plane.speedKts, this.plane.onGround);
      if (this.plane.fuel < 22 && !this.lowFuelWarned) {
        this.lowFuelWarned = true;
        this.sound.alarm();
        this.hud.showMessage('LOW FUEL', 'Find a runway or finish the sortie', 180);
      }
      if (this.plane.fuel > 30) this.lowFuelWarned = false;
    } else if (this.state === 'frozen') {
      this.world.update(dt, this.elapsed);
      this._updateCamera(dt);
      this.hud.update(this._hudState());
    }
    // Debug hook for automated checks: state, score and any error.
    this._publishDebug();
    this.renderer.render(this.scene, this.camera);
  }

  _publishDebug() {
    window.__arunika = {
      state: this.state,
      mission: this.mission.def.id,
      score: this.mission.score,
      altFt: Math.round(this.plane.y * FT_PER_M),
      speedKts: Math.round(this.plane.speedKts),
      fuel: Math.round(this.plane.fuel),
      damage: Math.round(this.plane.damage),
      x: Math.round(this.plane.x),
      y: Math.round(this.plane.y),
      z: Math.round(this.plane.z),
    };
    this.hud.setDebug(JSON.stringify(window.__arunika));
  }

  boot() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    this.plane.reset(0);
    if (shot) {
      this.shotMode = true;
      const staged = stageShot(shot, this);
      this.state = 'frozen';
      this.hud.showScreen('none');
      this.hud.update(this._hudState());
      this._updateCamera(1);
      this.world.update(0, this.elapsed);
      this._publishDebug();
      this.renderer.render(this.scene, this.camera);
      window.__shotReady = true;
      window.__shot = { name: shot, ...staged };
      return;
    }
    this.toTitle();
    this.lastT = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
}

const game = new Game();
game.boot();
