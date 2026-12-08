// input.js — keyboard + mouse state, edge-triggered presses, one job.
// Keys are read by code; mouse clicks aim a shot or a pass at the cursor.
export class Input {
  constructor(canvas) {
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this.anyKey = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
      this.anyKey = true;
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
      this.mouse.clicked = true;
      this.anyKey = true;
    });
    window.addEventListener('blur', () => this.down.clear());
  }
  held(code) { return this.down.has(code); }
  wasPressed(code) { return this.pressed.has(code); }
  axis(keys) {
    let x = 0, y = 0;
    if (this.held(keys.left)) x -= 1;
    if (this.held(keys.right)) x += 1;
    if (this.held(keys.up)) y -= 1;
    if (this.held(keys.down)) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }
  endFrame() { this.pressed.clear(); this.mouse.clicked = false; this.anyKey = false; }
}
