// Keyboard (WASD / arrows / ZQSD), gamepad and a touch joystick.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.jumpPressedAt = -10;
    this.jumpHeld = false;
    this.stick = { x: 0, y: 0 };
    this.touchJump = false;
    this.camDrag = { dx: 0, dy: 0 };
    this.lastDragAt = -10;
    this.onKey = null;

    window.addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, .lil-gui')) return;
      const k = e.key.toLowerCase();
      if (!e.repeat && k === ' ') this.jumpPressedAt = performance.now() / 1000;
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      this.keys.add(k);
      if (!e.repeat) this.onKey?.(k, e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    // Drag anywhere to orbit the camera.
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.camDrag.dx += e.clientX - drag.x;
      this.camDrag.dy += e.clientY - drag.y;
      drag = { x: e.clientX, y: e.clientY };
      this.lastDragAt = performance.now() / 1000;
    });
    canvas.addEventListener('pointerup', () => (drag = null));

    this.#touch();
  }

  #touch() {
    const pad = document.getElementById('stick');
    const knob = document.getElementById('knob');
    const jump = document.getElementById('jumpBtn');
    if (!pad) return;
    let id = null;
    let c = null;
    const move = (e) => {
      const r = pad.getBoundingClientRect();
      c = c || { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      let dx = (e.clientX - c.x) / (r.width / 2);
      let dy = (e.clientY - c.y) / (r.height / 2);
      const l = Math.hypot(dx, dy);
      if (l > 1) {
        dx /= l;
        dy /= l;
      }
      this.stick.x = dx;
      this.stick.y = -dy;
      knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
    };
    pad.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      c = null;
      pad.setPointerCapture(id);
      move(e);
    });
    pad.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
    const end = () => {
      id = null;
      this.stick.x = this.stick.y = 0;
      knob.style.transform = '';
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
    jump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.touchJump = true;
      this.jumpPressedAt = performance.now() / 1000;
    });
    const up = () => (this.touchJump = false);
    jump.addEventListener('pointerup', up);
    jump.addEventListener('pointercancel', up);
  }

  /** Movement intent in screen terms: x = right, y = forward, length <= 1. */
  move() {
    const k = this.keys;
    let x = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('q') || k.has('arrowleft') ? 1 : 0);
    let y = (k.has('w') || k.has('z') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    x += this.stick.x;
    y += this.stick.y;
    const gp = this.#gamepad();
    if (gp) {
      x += gp.x;
      y += gp.y;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }

  #gamepad() {
    const pads = navigator.getGamepads?.() || [];
    for (const p of pads) {
      if (!p) continue;
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
      const a = p.buttons[0]?.pressed;
      if (a && !this._gpA) this.jumpPressedAt = performance.now() / 1000;
      this._gpA = a;
      this.gpJump = a;
      this.gpCam = dz(p.axes[2] || 0);
      return { x: dz(p.axes[0]), y: -dz(p.axes[1]) };
    }
    this.gpJump = false;
    this.gpCam = 0;
    return null;
  }

  get jump() {
    return this.keys.has(' ') || this.touchJump || this.gpJump;
  }

  /** Consumes a buffered jump press (within `window` seconds). */
  takeJump(windowSec = 0.13) {
    const now = performance.now() / 1000;
    if (now - this.jumpPressedAt <= windowSec) {
      this.jumpPressedAt = -10;
      return true;
    }
    return false;
  }

  takeDrag() {
    const d = { ...this.camDrag };
    this.camDrag.dx = this.camDrag.dy = 0;
    return d;
  }
}
