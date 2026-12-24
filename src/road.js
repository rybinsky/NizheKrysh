import { supportPlane } from './slope.js';
import { gravity } from './hydrodynamics.js';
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
export const halfTrack = 0.826,
  axle = 1.33;
const flat = () => 1.25;
// Three overlapping sections avoid the large empty corners of a single
// axis-aligned box when the chassis is parked diagonally.
export function hull(c, sample) {
  const s = Math.sin(c.yaw),
    co = Math.cos(c.yaw);
  return [-1.31, 0, 1.31].map((d) => {
    const x = c.x + s * d,
      z = c.z - co * d,
      bottom = sample?.(x, z) ?? c.y;
    return { x, z, w: 1.91, d: 1.91, bottom, top: bottom + (d === 1.31 ? 1.22 : 2.02) };
  });
}
export function canDrive(c, geo, people = []) {
  const sample = geo.relief ?? flat;
  const center = sample(c.x, c.z);
  const s = Math.sin(c.yaw),
    co = Math.cos(c.yaw);
  // Four tyres must have support. Sample bumper corners separately, so
  // a thin post cannot slide between tyre tracks on a swept turn.
  for (const w of [-halfTrack, 0, halfTrack]) {
    let previous;
    for (const d of [-1.93, -axle, -0.665, 0, 0.665, axle, 1.93]) {
      const x = c.x + s * d + co * w,
        z = c.z - co * d + s * w;
      const y = sample(x, z);
      // Keep the tyre support test even where the relief field continues
      // across a shoreline. A geometric height alone does not imply land.
      if (
        (previous !== undefined && Math.abs(y - previous) > 0.29) ||
        (d === 0 && Math.abs(y - center) > 0.35) ||
        !geo.clear(x, y + 0.05, z, 0.42) ||
        Math.abs(geo.floor(x, z, y + 0.07, 0.01) - y) > 0.09
      )
        return false;
      previous = y;
    }
  }
  for (const a of people) {
    if (a.aboard || a.hp <= 0 || Math.abs(a.y - center) > 1.9 || distance(a, c) > 3) continue;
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
  const sample = geo.relief ?? flat;
  c.y = sample(c.x, c.z);
  if (!dt) return 0;
  let impact = 0;
  for (let k = 0; k < n; k++) {
    const slope = supportPlane(sample, c, axle, halfTrack);
    const normal = Math.cos(slope.pitch) * Math.cos(slope.roll);
    const paved = asphalt(c),
      grip = (paved ? (c.pickup ? 0.91 : 1) : c.pickup ? 0.84 : 0.71) * (1 - 0.32 * wet) * normal;
    const abs = Math.abs(c.speed),
      previous = c.speed;
    c.steer = approach(c.steer, turn * clamp(0.72 - abs * 0.026, 0.32, 0.72), h * (turn ? 1.85 : 2.65));
    // On loose ground rolling resistance rises but inertia is preserved.
    // Never erase half the speed in a single frame when crossing a verge.
    const drag = (paved ? 0.46 : 1.36) + abs * abs * (paved ? 0.0085 : 0.014);
    const limit = paved ? (c.pickup ? 22.5 : 25) : c.pickup ? 15.3 : 13.2;
    // Gravity is independent of available tyre grip. Apply the brakes
    // afterwards, allowing them to hold the vehicle still on a grade.
    const braking = brake || gas * previous < 0;
    c.speed -= h * gravity * Math.sin(slope.pitch);
    if (braking) c.speed = approach(c.speed, 0, h * grip * (brake ? 10.4 : 7.7));
    else if (gas && c.speed <= limit) {
      const engine = gas > 0 ? (c.pickup ? 5.8 : 6.25) : 3.9;
      c.speed += h * gas * Math.min(engine * (0.64 + 0.36 * grip), gravity * grip);
    }
    c.speed = clamp(approach(c.speed, 0, h * drag), -5.6, Math.max(previous, limit));
    const requested = (c.speed * Math.tan(c.steer)) / (2 * axle);
    const yawRate = clamp(requested, (-9 * grip) / Math.max(abs, 1), (9 * grip) / Math.max(abs, 1));
    const sideForce =
      c.speed * yawRate + gravity * Math.sin(slope.roll) * Math.cos(slope.pitch) * Math.min(1, abs * 0.35);
    c.slip += ((-0.24 * sideForce) / grip - c.slip) * (1 - Math.exp(-h * 8 * grip));
    c.roll += (yawRate * c.speed * 0.009 - c.roll) * (1 - Math.exp(-h * 6));
    c.pitch += (clamp((c.speed - previous) / h, -10, 6) * 0.006 - c.pitch) * (1 - Math.exp(-h * 8));
    if (abs < 0.001 && Math.abs(c.speed) < 0.001) {
      c.slip = 0;
      continue;
    }
    const yaw = delta(c.yaw + yawRate * h),
      co = Math.cos(yaw),
      s = Math.sin(yaw);
    const along = c.speed * Math.cos(slope.pitch),
      across = c.slip * Math.cos(slope.roll);
    const x = c.x + h * (s * along + co * across),
      z = c.z + h * (-co * along + s * across);
    const next = { x, z, y: sample(x, z), yaw };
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
    const y = geo.relief?.(x, z) ?? c.y;
    if (
      Math.abs(y - c.y) > 0.42 * Math.hypot(w, d) ||
      !geo.clear(x, y, z, 0.37) ||
      Math.abs(geo.floor(x, z, y + 0.06, 0.04) - y) > 0.07
    )
      continue;
    if (crowd.some((a) => !a.aboard && a.hp > 0 && distance(a, { x, z }) < 0.81)) continue;
    const gap = Math.hypot(w, d, y - c.y);
    if (
      geo.ray(
        { x: c.x, y: c.y + 0.88, z: c.z },
        { x: (x - c.x) / gap, z: (z - c.z) / gap, y: (y - c.y) / gap },
        gap,
      )
    )
      continue;
    return { x, z, y };
  }
}
