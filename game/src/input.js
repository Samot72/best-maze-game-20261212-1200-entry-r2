// Keyboard + mouse: held directions, click-to-route, and the menu keys.
const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

export function attachInput(canvas, handlers) {
  const held = [];
  window.addEventListener('keydown', e => {
    if (KEY_DIRS[e.code]) {
      e.preventDefault();
      if (!held.includes(e.code)) held.push(e.code);
      const [dx, dy] = KEY_DIRS[e.code];
      handlers.onDirection(dx, dy);
    } else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); handlers.onConfirm(); }
    else if (e.code === 'KeyP' || e.code === 'Escape') handlers.onPause();
    else if (e.code === 'KeyR') handlers.onRestart();
    else if (e.code === 'KeyM') handlers.onMute();
  });
  window.addEventListener('keyup', e => {
    const i = held.indexOf(e.code);
    if (i >= 0) held.splice(i, 1);
    if (KEY_DIRS[e.code]) {
      if (held.length) { const [dx, dy] = KEY_DIRS[held[held.length - 1]]; handlers.onDirection(dx, dy); }
      else handlers.onDirection(0, 0);
    }
  });
  canvas.addEventListener('pointerdown', e => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    handlers.onClick(x, y);
  });
}
