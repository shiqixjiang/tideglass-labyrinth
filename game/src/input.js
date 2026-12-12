// Keyboard, mouse and touch, translated into game intents. The game logic
// in main.js decides what each intent means on the current screen.

const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
};

/**
 * Wire every input source to `handlers`:
 *   direction(name, pressed)  held movement keys and the touch pad
 *   action(name)              'echo' | 'restart' | 'pause' | 'sound' | 'confirm'
 *   tap(x, y)                 a click/tap in logical 1280x800 coordinates
 *   swipe(name)               a touch swipe direction
 */
export function bindInput(canvas, handlers) {
  const held = new Set();

  window.addEventListener('keydown', (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.has(dir)) {
        held.add(dir);
        handlers.direction(dir, true);
      }
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'KeyE') {
      event.preventDefault();
      handlers.action('echo');
    } else if (event.code === 'KeyR') handlers.action('restart');
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.action('pause');
    else if (event.code === 'KeyM') handlers.action('sound');
    else if (event.code === 'Enter') handlers.action('confirm');
  });

  window.addEventListener('keyup', (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir && held.delete(dir)) handlers.direction(dir, false);
  });

  window.addEventListener('blur', () => {
    for (const dir of held) handlers.direction(dir, false);
    held.clear();
  });

  const toLogical = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 800,
    };
  };

  let pressStart = null;
  canvas.addEventListener('pointerdown', (event) => {
    pressStart = { ...toLogical(event.clientX, event.clientY), time: performance.now() };
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!pressStart) return;
    const end = toLogical(event.clientX, event.clientY);
    const dx = end.x - pressStart.x;
    const dy = end.y - pressStart.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 42) {
      handlers.swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    } else {
      handlers.tap(end.x, end.y);
    }
    pressStart = null;
  });

  // The on-screen direction pad (touch layouts only, see style.css).
  document.querySelectorAll('#dpad button').forEach((button) => {
    const dir = button.dataset.dir;
    const press = (event) => {
      event.preventDefault();
      handlers.direction(dir, true);
    };
    const release = (event) => {
      event.preventDefault();
      handlers.direction(dir, false);
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
  });
}
