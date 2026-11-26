// Arunika Skies — the cockpit. One job: everything the pilot reads that is
// not the 3D world: the HUD numbers, the gauges, the artificial horizon, the
// centre messages and the title/pause/end screens. All DOM, no WebGL.

const $ = (id) => document.getElementById(id);

function fmtInt(v) {
  return String(Math.max(0, Math.round(v)));
}

export class Hud {
  constructor() {
    this.alt = $('alt');
    this.spd = $('spd');
    this.hdg = $('hdg');
    this.tape = $('hdg-tape');
    this.throttleFill = $('throttle-fill');
    this.fuelFill = $('fuel-fill');
    this.fuelText = $('fuel-text');
    this.dmgFill = $('dmg-fill');
    this.score = $('score');
    this.objective = $('objective');
    this.timer = $('timer');
    this.msg = $('msg');
    this.submsg = $('submsg');
    this.horizon = $('horizon');
    this.hctx = this.horizon.getContext('2d');
    this.status = $('status');
    this.debug = $('debug');
    this.msgTimer = 0;
    this.lowFuel = false;
  }

  // state: { altFt, spdKts, hdgDeg, throttle, fuel, damage, score,
  // objective, timerSec, pitchDeg, bankDeg, gear, flaps, windKts, view }
  update(s) {
    this.alt.textContent = fmtInt(s.altFt);
    this.spd.textContent = fmtInt(s.spdKts);
    this.hdg.textContent = String(Math.round(s.hdgDeg)).padStart(3, '0');
    this.throttleFill.style.width = `${Math.round(s.throttle * 100)}%`;
    this.fuelFill.style.width = `${Math.round(s.fuel)}%`;
    this.fuelFill.classList.toggle('low', s.fuel < 22);
    this.fuelText.textContent = `${fmtInt(s.fuel)}%`;
    this.dmgFill.style.width = `${Math.round(s.damage)}%`;
    this.dmgFill.classList.toggle('bad', s.damage >= 60);
    this.score.textContent = fmtInt(s.score);
    this.objective.textContent = s.objective;
    this.timer.textContent = s.timerSec > 0 ? this._clock(s.timerSec) : '—';
    this.timer.classList.toggle('urgent', s.timerSec > 0 && s.timerSec < 60);
    this._drawTape(s.hdgDeg);
    this._drawHorizon(s.pitchDeg, s.bankDeg);
    if (this.msgTimer > 0) {
      this.msgTimer -= 1;
      if (this.msgTimer === 0) {
        this.msg.classList.remove('show');
        this.submsg.classList.remove('show');
      }
    }
  }

  _clock(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  _drawTape(hdg) {
    // A 120-degree window of the compass, cardinal points labelled.
    const W = this.tape.width;
    const H = this.tape.height;
    const ctx = this.tape.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8, 18, 28, 0.55)';
    ctx.fillRect(0, 0, W, H);
    const pxPerDeg = W / 120;
    const centre = W / 2;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 5) {
      const a = (Math.round(hdg) + d + 360) % 360;
      const x = centre + d * pxPerDeg;
      const isCard = a % 90 === 0;
      ctx.strokeStyle = isCard ? '#ffd34d' : 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.moveTo(x, isCard ? 6 : 12);
      ctx.lineTo(x, 22);
      ctx.stroke();
      if (isCard) {
        ctx.fillStyle = '#ffd34d';
        const label = a === 0 ? 'N' : a === 90 ? 'E' : a === 180 ? 'S' : 'W';
        ctx.fillText(label, x, 38);
      } else if (a % 30 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText(String(a), x, 38);
      }
    }
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.moveTo(centre - 6, 0);
    ctx.lineTo(centre + 6, 0);
    ctx.lineTo(centre, 8);
    ctx.fill();
  }

  _drawHorizon(pitchDeg, bankDeg) {
    const W = this.horizon.width;
    const H = this.horizon.height;
    const ctx = this.hctx;
    const cx = W / 2;
    const cy = H / 2;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate((-bankDeg * Math.PI) / 180);
    const pitchPx = Math.max(-40, Math.min(40, pitchDeg * 1.1));
    ctx.translate(0, pitchPx);
    ctx.fillStyle = '#3f8fd2';
    ctx.fillRect(-60, -60, 120, 60);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-60, 0, 120, 60);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-60, 0);
    ctx.lineTo(60, 0);
    ctx.stroke();
    ctx.restore();
    // Fixed aircraft symbol.
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy);
    ctx.lineTo(cx + 16, cy);
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx, cy + 4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.stroke();
  }

  showMessage(main, sub = '', frames = 150) {
    this.msg.textContent = main;
    this.submsg.textContent = sub;
    this.msg.classList.add('show');
    this.submsg.classList.add('show');
    this.msgTimer = frames;
    this.status.textContent = `${main} ${sub}`;
  }

  // name: 'title' | 'pause' | 'over' | 'done' | 'none'
  showScreen(name, data = {}) {
    for (const n of ['title', 'pause', 'over', 'done']) {
      $(`screen-${n}`).classList.toggle('hidden', n !== name);
    }
    if (name === 'over') {
      $('over-title').textContent = data.title || 'SORTIE FAILED';
      $('over-reason').textContent = data.reason || '';
      $('over-score').textContent = `Score ${fmtInt(data.score || 0)}`;
    }
    if (name === 'done') {
      $('done-title').textContent = data.title || 'SORTIE COMPLETE';
      $('done-lines').textContent = data.lines || '';
      $('done-score').textContent = `Score ${fmtInt(data.score || 0)}`;
    }
  }

  setDebug(text) {
    if (this.debug) this.debug.textContent = text;
  }
}
