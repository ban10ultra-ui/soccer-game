// Keyboard and mouse state for GOAL RUSH. The match reads this each frame;
// button clicks on the title and full-time screens come through as click points.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // keys that went down since the last frame
    this.mouseX = 640;
    this.mouseY = 360;
    this.mouseSeenAt = -10;
    this.mouseDown = false;
    this.mousePressed = false; // went down since the last frame (shoot / tackle with the mouse)
    this.clicks = [];
    this.time = 0;

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.toGame(e);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseSeenAt = this.time;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const p = this.toGame(e);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseSeenAt = this.time;
      this.mouseDown = true;
      this.mousePressed = true;
      this.clicks.push(p);
    });
    window.addEventListener('pointerup', () => {
      this.mouseDown = false;
    });
  }

  toGame(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  update(dt) {
    this.time += dt;
  }

  /** Movement vector from WASD / arrows, normalized; {x:0,y:0} when idle. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 0) { x /= len; y /= len; }
    return { x, y };
  }

  sprintHeld() {
    return this.keys.has('shift');
  }

  spaceHeld() {
    return this.keys.has(' ');
  }

  wasPressed(key) {
    return this.pressed.has(key);
  }

  /** Aim point for shots: the mouse when it has moved recently, else null. */
  aimPoint() {
    return this.time - this.mouseSeenAt < 4 ? { x: this.mouseX, y: this.mouseY } : null;
  }

  takeClicks() {
    const clicks = this.clicks;
    this.clicks = [];
    return clicks;
  }

  endFrame() {
    this.pressed.clear();
    this.mousePressed = false;
  }
}
