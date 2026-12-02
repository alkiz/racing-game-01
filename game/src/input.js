// input.js — keyboard + mouse state. Keys are polled each frame;
// clicks are queued with canvas coordinates and consumed by the UI.

export function makeInput(canvas) {
  const input = {
    keys: {},
    clicks: [],
    mouse: { x: 0, y: 0 },
    up: false, down: false, left: false, right: false,
    nitro: false, pause: false, mute: false, back: false,
  };
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'nitro',
  };
  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) { input.keys[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === 'KeyP') input.pause = true;
    if (e.code === 'KeyM') input.mute = true;
    if (e.code === 'Escape') input.back = true;
    if (e.code === 'Enter' || e.code === 'Space') input.confirm = true;
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) input.keys[KEYMAP[e.code]] = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width);
    const y = (e.clientY - r.top) * (canvas.height / r.height);
    input.clicks.push({ x, y });
    input.mouse.x = x; input.mouse.y = y;
  });
  // Poll: fold the held-keys map into named fields.
  input.poll = function () {
    this.up = !!this.keys.up;
    this.down = !!this.keys.down;
    this.left = !!this.keys.left;
    this.right = !!this.keys.right;
    this.nitro = !!this.keys.nitro;
  };
  // Consume one-shot flags after the frame read them.
  input.consumeEdges = function () {
    const out = { pause: this.pause, mute: this.mute, back: this.back, confirm: this.confirm };
    this.pause = false; this.mute = false; this.back = false; this.confirm = false;
    return out;
  };
  input.takeClicks = function () {
    const c = this.clicks;
    this.clicks = [];
    return c;
  };
  return input;
}
