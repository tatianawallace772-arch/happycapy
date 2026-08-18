// ---------------------------------------------------------------------------
// Keyboard / mouse input state.
// ---------------------------------------------------------------------------

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = {};
    this.mouse = { x: 0, y: 0, dx: 0, dy: 0, lmb: false, lmbPressed: false, rmb: false, rmbPressed: false, wheel: 0 };
    this.enabled = true;
    this._listeners = [];
    this._onKey = this._onKey.bind(this);
    this._onMouse = this._onMouse.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onContext = (e) => e.preventDefault();
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('keyup', this._onKey);
    window.addEventListener('mousemove', this._onMouse);
    canvas.addEventListener('mousedown', this._onMouse);
    window.addEventListener('mouseup', this._onMouse);
    canvas.addEventListener('wheel', this._onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this._onContext);
    window.addEventListener('blur', () => { this.keys = {}; this.mouse.lmb = false; this.mouse.rmb = false; });
  }

  _onKey(e) {
    if (!this.enabled && e.type === 'keydown') return;
    const k = e.key.toLowerCase();
    if (['tab', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      if (k !== 'tab') e.preventDefault();
    }
    if (e.type === 'keydown' && !e.repeat) {
      this.keys[k] = true;
      this._pressed = k;
      if (this.onKeyDown) this.onKeyDown(k, e);
    } else if (e.type === 'keyup') {
      this.keys[k] = false;
      if (this.onKeyUp) this.onKeyUp(k, e);
    }
  }

  _onMouse(e) {
    const m = this.mouse;
    if (e.type === 'mousemove') {
      m.dx = e.movementX || 0;
      m.dy = e.movementY || 0;
      m.x = e.clientX;
      m.y = e.clientY;
    } else if (e.type === 'mousedown') {
      if (e.button === 0) { m.lmb = true; m.lmbPressed = true; }
      if (e.button === 2) { m.rmb = true; m.rmbPressed = true; }
    } else if (e.type === 'mouseup') {
      if (e.button === 0) m.lmb = false;
      if (e.button === 2) m.rmb = false;
    }
    if (this.onMouseButton && (e.type === 'mousedown' || e.type === 'mouseup')) {
      this.onMouseButton(e.button, e.type === 'mousedown', e);
    }
  }

  _onWheel(e) {
    e.preventDefault();
    this.mouse.wheel += e.deltaY > 0 ? 1 : -1;
  }

  /** consume one-shot flags at end of frame */
  endFrame() {
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    this.mouse.lmbPressed = false;
    this.mouse.rmbPressed = false;
    this.mouse.wheel = 0;
    this._pressed = null;
  }

  isDown(key) { return !!this.keys[key]; }
  pressed(key) { return this._pressed === key; }

  dispose() {
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('keyup', this._onKey);
    window.removeEventListener('mousemove', this._onMouse);
    window.removeEventListener('mouseup', this._onMouse);
    this.canvas.removeEventListener('mousedown', this._onMouse);
    this.canvas.removeEventListener('wheel', this._onWheel);
  }
}
