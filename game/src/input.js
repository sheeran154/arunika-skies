// Arunika Skies — input. One job: turn keyboard and mouse into one control
// vector { pitch, roll, throttle, rudder } plus edge-triggered actions
// (pause, restart, camera, flaps, gear, mute, mission keys).
// Mouse steering: the pointer's offset from screen centre banks and pitches
// the plane; any arrow key overrides the mouse on that axis for a moment.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0; // -1..1 from centre
    this.mouseY = 0;
    this.mouseActive = false;
    this.mouseSeen = false;
    this.pressed = new Set(); // keys pressed since last take()
    this.canvas = canvas;
    this.onFirstGesture = null;
    this._gestured = false;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      this._gesture();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouseActive = true;
      this.mouseSeen = true;
      this._gesture();
    });
    canvas.addEventListener('mouseleave', () => { this.mouseActive = false; });
    canvas.addEventListener('mousedown', () => this._gesture());
  }

  _gesture() {
    if (!this._gestured) {
      this._gestured = true;
      if (this.onFirstGesture) this.onFirstGesture();
    }
  }

  has(code) {
    return this.keys.has(code);
  }

  // True once for a key pressed since the last call to take().
  take(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  // Control vector for this frame. Keyboard wins on an axis when held.
  vector() {
    const k = this.keys;
    let pitch = 0;
    let roll = 0;
    if (k.has('ArrowUp')) pitch += 1;
    if (k.has('ArrowDown')) pitch -= 1;
    if (k.has('ArrowLeft')) roll -= 1;
    if (k.has('ArrowRight')) roll += 1;
    if (this.mouseActive) {
      const dead = 0.06;
      if (pitch === 0 && Math.abs(this.mouseY) > dead) pitch = -this.mouseY;
      if (roll === 0 && Math.abs(this.mouseX) > dead) roll = this.mouseX;
    }
    let throttle = 0;
    if (k.has('KeyW') || k.has('ShiftLeft') || k.has('ShiftRight')) throttle += 1;
    if (k.has('KeyS') || k.has('ControlLeft') || k.has('ControlRight')) throttle -= 1;
    if (k.has('Space')) throttle -= 1.6; // airbrake also cuts power
    let rudder = 0;
    if (k.has('KeyA')) rudder -= 1;
    if (k.has('KeyD')) rudder += 1;
    return { pitch, roll, throttle, rudder };
  }
}
