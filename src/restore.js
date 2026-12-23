import { landRects } from './geography.js';
import { canDrive } from './road.js';
import { distance } from './route.js';

// 0.7 saved swimmers south of the quay, plus cars at the
// old road closure. Resolve only locations affected by the changed bank.
export function newBank(p, padding = 0) {
  return landRects.some(
    (b) => Math.abs(b.x - p.x) <= b.w / 2 + padding && Math.abs(b.z - p.z) <= b.d / 2 + padding,
  );
}

function relocate(point, valid) {
  if (valid(point)) return;
  for (let i = 1; i <= 48; i++) {
    const r = i * 0.5;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      const at = { ...point, x: point.x + Math.cos(a) * r, z: point.z + Math.sin(a) * r };
      if (valid(at)) {
        Object.assign(point, at);
        return;
      }
    }
  }
}

export function restoreRoad(p, geo) {
  const cars = [p.car, p.pickup].filter(Boolean);
  for (const car of cars) {
    relocate(
      car,
      (c) => canDrive(c, geo, []) && cars.every((other) => other === car || distance(other, c) > 4.9),
    );
  }
  if (p.inCar) {
    const c = cars[p.vehicleIndex || 0];
    if (c) Object.assign(p, { x: c.x, y: c.y, z: c.z });
    return;
  }
  if (p.driving || p.z < 72 || p.y > 1.4) return;
  if (p.y < 1.25 && newBank(p)) {
    Object.assign(p, { y: 1.25, swimming: false, grounded: true });
  }
  if (p.y !== 1.25) return;
  relocate(p, (q) => geo.ground(q.x, q.z) === 1.25 && cars.every((car) => distance(car, q) > 2.9));
}
