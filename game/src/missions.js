// Arunika Skies — missions. One job: what a sortie asks of the pilot, how
// progress is scored, and when it ends in success or failure. The flight
// model lives in plane.js; this file only reads it and keeps the score.
import { SCORE, RUNWAYS } from './config.js';
import { makeNoise1D } from './random.js';

const HOP_LEGS = [1, 2, 3]; // Pulau Bara, Pulau Karang, Pulau Ombak
const STORM_FINAL = 2; // Pulau Karang

export class Mission {
  constructor(def, world, seed) {
    this.def = def;
    this.world = world;
    this.phase = 'brief'; // brief | flying | done | failed
    this.score = 0;
    this.ringIndex = 0;
    this.legIndex = 0;
    this.timerSec = def.timeLimitSec;
    this.elapsed = 0;
    this.failReason = '';
    this.doneTitle = '';
    this.doneLines = '';
    this.windNoise = makeNoise1D(seed + 301);
    this.windDir = 0.8; // radians, steady trade wind
    this.ringsTotal = def.rings;
    for (const ring of world.rings) ring.passed = false;
  }

  get nextRing() {
    return this.ringIndex < this.ringsTotal ? this.world.rings[this.ringIndex] : null;
  }

  get nextRunway() {
    if (this.def.id === 'hop') return RUNWAYS[HOP_LEGS[this.legIndex]] ?? null;
    if (this.def.id === 'storm' && this.ringIndex >= this.ringsTotal) return RUNWAYS[STORM_FINAL];
    return null;
  }

  get objectiveText() {
    if (this.phase === 'done') return 'Sortie complete';
    if (this.phase === 'failed') return 'Sortie failed';
    if (this.def.id === 'rings') return `Rings ${this.ringIndex}/${this.ringsTotal}`;
    if (this.def.id === 'hop') {
      const rw = this.nextRunway;
      return rw ? `Land: ${rw.name} (${this.legIndex + 1}/3)` : 'All legs done';
    }
    if (this.ringIndex < this.ringsTotal) return `Rings ${this.ringIndex}/${this.ringsTotal} — then land ${RUNWAYS[STORM_FINAL].name}`;
    return `Land: ${RUNWAYS[STORM_FINAL].name}`;
  }

  start() {
    this.phase = 'flying';
    this.elapsed = 0;
  }

  // Wind in m/s, gusting slowly. Strength scales with the mission.
  windAt(elapsed) {
    const g = this.def.windGust;
    const n = this.windNoise(elapsed * 0.12);
    const n2 = this.windNoise(elapsed * 0.043 + 40);
    const speed = g * (6 + n * 4);
    return { x: Math.cos(this.windDir) * speed, z: Math.sin(this.windDir) * speed, kts: Math.abs(speed) * 1.94, gust: n2 };
  }

  // events: surface events from the plane this frame. Returns game events
  // for main.js: { type: 'ring'|'land'|'bounce'|'crash'|'water'|'fuel'|
  // 'timeout'|'done'|'failed', ... }.
  update(dt, plane, surfaceEvents) {
    const out = [];
    if (this.phase !== 'flying') return out;
    this.elapsed += dt;
    if (this.timerSec > 0) {
      this.timerSec -= dt;
      if (this.timerSec <= 0) {
        this.timerSec = 0;
        this._fail('Time up — the supplies never arrived.', out);
        return out;
      }
    }
    if (plane.fuel <= 0 && !plane.onGround) {
      this._fail('Out of fuel — the hopper glided into the sea.', out);
      return out;
    }
    if (plane.damage >= 100) {
      this._fail('Airframe destroyed.', out);
      return out;
    }

    // Rings, in order.
    const ring = this.nextRing;
    if (ring && !plane.onGround) {
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      const dz = plane.z - ring.z;
      if (dx * dx + dy * dy + dz * dz < 26 * 26) {
        ring.passed = true;
        this.ringIndex += 1;
        const bonus = this.def.id === 'storm' ? SCORE.ring + SCORE.stormRingBonus : SCORE.ring;
        this.score += bonus;
        out.push({ type: 'ring', index: this.ringIndex, total: this.ringsTotal, bonus });
        if (this.def.id === 'rings' && this.ringIndex >= this.ringsTotal) {
          this._complete(`All ${this.ringsTotal} rings — clean run.`, out);
          return out;
        }
      }
    }

    for (const ev of surfaceEvents) {
      if (ev.type === 'land') {
        const target = this.nextRunway;
        if (this.def.id === 'rings') {
          // Touch-and-go refuel; rings are the goal.
          this.score += 20;
          out.push({ type: 'land', runway: ev.runway, quality: ev.quality, scored: 20, refuel: true });
        } else if (target && ev.runway.id === target.id) {
          const pts = SCORE.landingBase + Math.round(ev.quality * SCORE.landingQualityMax);
          this.score += pts;
          this.legIndex += 1;
          out.push({ type: 'land', runway: ev.runway, quality: ev.quality, scored: pts, refuel: true, leg: this.legIndex });
          if (this.def.id === 'hop' && this.legIndex >= HOP_LEGS.length) {
            this._complete('All three island landings — the hop is done.', out);
            return out;
          }
          if (this.def.id === 'storm' && this.ringIndex >= this.ringsTotal) {
            this._complete('Supplies delivered to Pulau Karang.', out);
            return out;
          }
        } else {
          out.push({ type: 'land', runway: ev.runway, quality: ev.quality, scored: 0, refuel: true, wrong: true });
        }
      } else if (ev.type === 'bounce') {
        out.push({ type: 'bounce', runway: ev.runway });
      } else if (ev.type === 'crash') {
        this._fail(ev.why === 'runway impact' ? 'Runway impact — too fast, too steep.' : 'Terrain impact.', out);
        return out;
      } else if (ev.type === 'water') {
        this._fail('Ditched in the sea.', out);
        return out;
      }
    }
    return out;
  }

  _complete(line, out) {
    this.phase = 'done';
    this.score += SCORE.missionBonus;
    this.doneTitle = 'SORTIE COMPLETE';
    this.doneLines = `${line} Mission bonus +${SCORE.missionBonus}.`;
    out.push({ type: 'done', title: this.doneTitle, lines: this.doneLines, score: this.score });
  }

  _fail(reason, out) {
    this.phase = 'failed';
    this.failReason = reason;
    out.push({ type: 'failed', reason, score: this.score });
  }
}
