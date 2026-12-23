// In a restricted embedded browser coordinates stop at the viewport boundary.
// Only the outermost strip pans continuously; normal input is always relative.
export function edgeSpeed(position, size) {
  const rim = Math.min(22, size * 0.035);
  const toward = Math.max(0, 1 - (size - position) / rim) - Math.max(0, 1 - position / rim);
  return Math.sign(toward) * Math.min(1, toward * toward);
}
export function mouseLook(canvas, turn, onEscape) {
  const native = window.webkit?.messageHandlers?.controls;
  let active = false,
    captured = false,
    waiting = false,
    last = null,
    edgeX = 0,
    edgeY = 0;
  const reset = () => {
    last = null;
    edgeX = edgeY = 0;
  };
  function lock() {
    if (!active || native || captured || waiting || !canvas.requestPointerLock) return;
    waiting = true;
    try {
      canvas.requestPointerLock()?.catch(() => {
        waiting = false;
      });
    } catch {
      waiting = false;
    }
  }
  document.addEventListener('pointerlockerror', () => {
    waiting = false;
  });
  document.addEventListener('pointerlockchange', () => {
    const hadLock = captured;
    captured = document.pointerLockElement === canvas;
    waiting = false;
    reset();
    if (!active && captured) document.exitPointerLock();
    else if (active && hadLock && !captured) onEscape();
  });
  document.addEventListener('mousemove', (e) => {
    if (!active || native) return;
    if (captured) {
      turn(e.movementX, e.movementY);
      return;
    }
    const dx = last ? e.clientX - last.x : e.movementX,
      dy = last ? e.clientY - last.y : e.movementY;
    last = { x: e.clientX, y: e.clientY };
    edgeX = edgeSpeed(e.clientX, innerWidth);
    edgeY = edgeSpeed(e.clientY, innerHeight);
    if (Number.isFinite(dx + dy)) turn(dx, dy);
  });
  document.addEventListener('mouseleave', reset);
  if (native)
    window.kaskadLook = (dx, dy) => {
      if (active) turn(dx, dy);
    };
  return {
    enable() {
      reset();
      active = true;
      document.body.classList.add('playing');
      if (native) native.postMessage(true);
      else lock();
    },
    disable() {
      active = false;
      reset();
      document.body.classList.remove('playing');
      if (native) native.postMessage(false);
      else if (document.pointerLockElement === canvas) document.exitPointerLock();
    },
    tick(dt) {
      if (active && !native && !captured && (edgeX || edgeY)) turn(edgeX * dt * 850, edgeY * dt * 540);
    },
    get fallback() {
      return active && !native && !captured;
    },
  };
}
