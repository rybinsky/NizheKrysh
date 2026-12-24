import { onRoad } from './geography.js';
import { clamp, delta, distance } from './route.js';
export const depot = { x: -80, z: 100, y: 1.25 };
export const bunker = { x: 80, z: 100, y: 1.25 };
export const patrol = [
  { x: -74, z: 103, y: 1.25, gun: true, guard: true },
  { x: -86, z: 99, y: 1.25, gun: false, guard: true },
  { x: -75, z: 109, y: 1.25, gun: false, guard: true },
];
export const initialCar = () => ({
  x: 0,
  y: 1.25,
  z: 78,
  yaw: Math.PI,
  speed: 0,
  steer: 0,
  pitch: 0,
  roll: 0,
  slip: 0,
});
export const asphalt = ({ x, z }) =>
  (Math.abs(x) <= 110 && Math.abs(z - 90) < 5) || (Math.abs(x) < 5 && z >= 72 && z <= 116) || onRoad(x, z);
export const roadStock = [
  ['metal', -87, 108],
  ['wood', -81, 106],
  ['cloth', -69, 98],
  ['cloth', 75, 101],
  ['metal', 86, 101],
  ['wood', 79, 106],
  ['wood', 89, 108],
  ['cloth', 9, 80],
  ['metal', -8, 80],
  ['wood', 11, 100],
  ['metal', -12, 100],
].map(([type, x, z]) => ({ type, x, y: 1.25, z, yaw: x * 0.65 }));
// Three overlapping sections avoid the large empty corners of a single
// axis-aligned box when the chassis is parked diagonally.
export function hull(c) {
  const s = Math.sin(c.yaw),
    co = Math.cos(c.yaw);
  return [-1.31, 0, 1.31].map((d) => ({
    x: c.x + s * d,
    z: c.z - co * d,
    w: 1.91,
    d: 1.91,
    bottom: c.y,
    top: c.y + (d === 1.31 ? 1.22 : 2.02),
  }));
}
export function canDrive(c, geo, people) {
  const s = Math.sin(c.yaw),
    co = Math.cos(c.yaw);
  // Four tyres must have support. Sample bumper corners separately, so
  // a thin post cannot slide between tyre tracks on a swept turn.
  for (const d of [-1.89, -1.26, -0.63, 0, 0.63, 1.26, 1.89]) {
    for (const w of [-0.73, 0, 0.73]) {
      const x = c.x + s * d + co * w,
        z = c.z - co * d + s * w;
      if (!geo.clear(x, c.y + 0.05, z, 0.37) || Math.abs(geo.floor(x, z, c.y + 0.07, 0.01) - c.y) > 0.09)
        return false;
    }
  }
  for (const a of people) {
    if (a.aboard || a.hp <= 0 || Math.abs(a.y - c.y) > 1.9 || distance(a, c) > 3) continue;
    const dx = a.x - c.x,
      dz = a.z - c.z;
    if (Math.abs(dx * co + dz * s) < 1.34 && Math.abs(dx * s - dz * co) < 2.52) return false;
  }
  return true;
}
const approach = (a, b, n) => a + clamp(b - a, -n, n);
// Kinematic bicycle model, bounded lateral acceleration and a separately
// damped slip velocity on loose surfaces. Distances and speed are in SI.
export function drive(c, dt, { gas, turn, brake, wet = 0 }, geo, people = []) {
  const n = Math.max(1, Math.ceil(dt * 100)),
    h = dt / n;
  let impact = 0;
  for (let k = 0; k < n; k++) {
    const paved = asphalt(c),
      grip = (paved ? (c.pickup ? 0.91 : 1) : c.pickup ? 0.84 : 0.71) * (1 - 0.32 * wet);
    const abs = Math.abs(c.speed),
      previous = c.speed;
    c.steer = approach(c.steer, turn * clamp(0.72 - abs * 0.026, 0.32, 0.72), h * (turn ? 1.85 : 2.65));
    // On loose ground rolling resistance rises but inertia is preserved.
    // Never erase half the speed in a single frame when crossing a verge.
    const drag = (paved ? 0.46 : 1.36) + abs * abs * (paved ? 0.0085 : 0.014);
    const limit = paved ? (c.pickup ? 22.5 : 25) : c.pickup ? 15.3 : 13.2;
    if (brake || gas * c.speed < 0) c.speed = approach(c.speed, 0, h * grip * (brake ? 10.4 : 7.7));
    else if (gas && c.speed <= limit) {
      const engine = gas > 0 ? (c.pickup ? 5.8 : 6.25) : 3.9;
      c.speed += h * gas * engine * (0.64 + 0.36 * grip);
    }
    c.speed = clamp(approach(c.speed, 0, h * drag), -5.6, Math.max(previous, limit));
    const requested = (c.speed * Math.tan(c.steer)) / 2.66;
    const yawRate = clamp(requested, (-9 * grip) / Math.max(abs, 1), (9 * grip) / Math.max(abs, 1));
    c.slip += ((-0.24 * c.speed * yawRate) / grip - c.slip) * (1 - Math.exp(-h * 8 * grip));
    c.roll += (yawRate * c.speed * 0.009 - c.roll) * (1 - Math.exp(-h * 6));
    c.pitch += (clamp((c.speed - previous) / h, -10, 6) * 0.006 - c.pitch) * (1 - Math.exp(-h * 8));
    if (abs < 0.001 && Math.abs(c.speed) < 0.001) {
      c.slip = 0;
      continue;
    }
    const yaw = delta(c.yaw + yawRate * h),
      co = Math.cos(yaw),
      s = Math.sin(yaw);
    const next = {
      x: c.x + h * (s * c.speed + co * c.slip),
      z: c.z + h * (-co * c.speed + s * c.slip),
      y: c.y,
      yaw,
    };
    if (canDrive(next, geo, people)) Object.assign(c, next);
    else {
      impact = Math.max(impact, abs);
      c.speed = abs > 1 ? -c.speed * 0.09 : 0;
      c.slip = 0;
      break;
    }
  }
  return impact;
}
export function exitSpot(c, geo, crowd) {
  for (const [w, d] of [
    [-1.69, 0.27],
    [1.69, 0.27],
    [-1.87, -1.3],
    [1.87, -1.3],
    [0, -3.06],
    [0, 3.06],
  ]) {
    const x = c.x + d * Math.sin(c.yaw) + w * Math.cos(c.yaw),
      z = c.z - d * Math.cos(c.yaw) + w * Math.sin(c.yaw);
    if (!geo.clear(x, c.y, z, 0.37) || Math.abs(geo.floor(x, z, c.y + 0.06, 0.04) - c.y) > 0.07) continue;
    if (crowd.some((a) => !a.aboard && a.hp > 0 && distance(a, { x, z }) < 0.81)) continue;
    if (
      geo.ray(
        { x: c.x, y: c.y + 0.88, z: c.z },
        { x: (x - c.x) / Math.hypot(w, d), z: (z - c.z) / Math.hypot(w, d), y: 0 },
        Math.hypot(w, d),
      )
    )
      continue;
    return { x, z, y: c.y };
  }
}
