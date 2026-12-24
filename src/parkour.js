import { clamp } from './route.js';
import { worldLimit } from './bounds.js';
import { sprintSpeed } from './gait.js';
const duration = 1.03;
// A full shoulder roll needs enough clearance to recover on both feet.
// Use the narrow and broad collision checks again while moving since a
// door or an actor can cross the line after the initial clearance test.
function support(p, geo, x, z) {
  const h = geo.relief?.(p.x, p.z);
  return Math.abs(h - p.y) < 0.001 ? geo.relief(x, z) : p.y;
}
function pass(p, r, geo, d, people) {
  const x = p.x + r.dx * d,
    z = p.z + r.dz * d;
  if (Math.max(Math.abs(x), Math.abs(z)) > worldLimit) return false;
  const y = support(p, geo, x, z);
  if (Math.abs(geo.floor(x, z, y + 0.08, 0) - y) > 0.08 || !geo.clear(x, y, z, 0.41)) return false;
  for (const a of people) {
    if (
      a.hp > 0 &&
      Math.abs(a.y - p.y) < 1.4 &&
      Math.hypot(a.x - x, a.z - z) < 0.62 &&
      (a.x - p.x) * r.dx + (a.z - p.z) * r.dz > 0
    )
      return false;
  }
  return true;
}
export function beginRoll(p, geo, f = 0, h = 0, people = []) {
  if (p.low || p.prone) return 'Сначала встань · Ctrl';
  if (p.roll || p.rollWait > 0) return 'Восстанови равновесие';
  if (!p.grounded || p.swimming || p.transition || p.driving) return 'Перекат только на земле';
  if (p.energy < 22 || p.tired) return 'Для переката нужно 22 энергии';
  const yaw = p.yaw + (h || f ? Math.atan2(h, f) : 0);
  const r = { u: 0, yaw, dx: Math.sin(yaw), dz: -Math.cos(yaw), length: 0, moved: 0 };
  const max = 2.12 + clamp(p.vx * r.dx + p.vz * r.dz, 0, sprintSpeed) * 0.155;
  for (let d = 0.08; d <= max; d += 0.08) {
    if (!pass(p, r, geo, d, people)) break;
    r.length = d;
  }
  if (r.length < 1.78) return 'Мало места для переката';
  p.roll = r;
  p.energy -= 22;
  p.crouch = false;
  p.takeoff = p.jumpBuffer = p.edgeGrace = 0;
  p.duck = p.vy = p.offset = p.landPower = p.landTime = 0;
  return '';
}
export function advanceRoll(p, geo, dt, people = []) {
  const r = p.roll;
  r.u = Math.min(1, r.u + dt / duration);
  // Foot drive, then weight travels over the shoulder, then recovery.
  const u = r.u;
  const distance = r.length * (u + u * (1 - u) * (0.3 + 1.38 * (u - 0.5)));
  const start = r.moved;
  while (distance - r.moved > 1e-7 && !r.stopped) {
    const d = Math.min(0.06, distance - r.moved);
    if (!pass(p, r, geo, d, people)) {
      r.stopped = true;
      break;
    }
    p.y = support(p, geo, p.x + r.dx * d, p.z + r.dz * d);
    p.x += r.dx * d;
    p.z += r.dz * d;
    r.moved += d;
  }
  p.speed = (r.moved - start) / Math.max(dt, 0.001);
  p.vx = p.speed * r.dx;
  p.vz = p.speed * r.dz;
  if (u === 1) {
    p.roll = null;
    p.rollWait = 0.32;
    p.speed = p.vx = p.vz = 0;
  }
}
export function dip(p) {
  if (p.takeoff) return 0.09 * Math.sin(Math.PI * p.takeoff);
  if (p.roll) return Math.sin(Math.PI * p.roll.u) * 0.43;
  return p.landPower ? Math.sin((Math.PI * p.landTime) / 0.32) * 0.12 * p.landPower : 0;
}
