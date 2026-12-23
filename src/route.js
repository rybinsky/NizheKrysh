import { move } from './contact.js';
import { driveHull, dynamics } from './hydrodynamics.js';
export const sites = [
  { x: 0, z: -7, name: 'Квартира 47', act: 'Спустить дрон' },
  { x: -62, z: 1, name: 'Трамвайное депо', act: 'Забрать резак' },
  { x: 47, z: 1, name: 'Телефонная станция', act: 'Подключиться к линии' },
  { x: -72, z: 57, name: 'Почтовый буй', act: 'Поднять капсулу' },
  { x: 75, z: -60, name: 'Почтовый буй', act: 'Поднять капсулу' },
  { x: 42, z: 69, name: 'Почтовый буй', act: 'Поднять капсулу' },
];
export const start = () => ({
  x: 0,
  z: 50,
  yaw: 0,
  speed: 0,
  key: null,
  cutter: false,
  mail: [false, false, false],
  ...dynamics(),
});
export const stationStart = () => ({
  ...start(),
  x: 114.15,
  z: 62.27,
  yaw: (37 * Math.PI) / 180,
  key: false,
  cutter: true,
});
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const distance = (b, s) => Math.hypot(b.x - s.x, b.z - s.z);
export const course = (b, s) => Math.atan2(s.x - b.x, b.z - s.z);
export function goal(b) {
  return b.key === null ? 0 : b.key || b.cutter ? 2 : 1;
}
export const opened = (b) => b.key === true || b.cutter;
export function steer(b, gas, turn, dt, rects, brake) {
  const heading = b.yaw;
  const step = Math.min(dt, 0.08);
  const [dx, dz] = driveHull(b, gas, turn, step, brake);

  const angle = b.yaw - heading;
  b.yaw = heading;
  const impulse = move(b, rects, dx, dz, angle, step);
  b.yaw = delta(b.yaw);
  b.impulse = impulse;
  return impulse > 0.6;
}
export const diveStart = () => ({ x: 0, y: 0, z: 11, vx: 0, vy: 0, vz: 0 });
export const phone = { x: 0, y: -3, z: -2.6 };
export function swim(d, h, f, up, dt) {
  const ease = 1 - Math.exp(-dt * 12);
  d.vx += (h * 3.4 - d.vx) * ease;
  d.vy += (up * 2.6 - d.vy) * ease;
  d.vz += (-f * 3.6 - d.vz) * ease;
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  const narrow = d.z < 1.35;
  const wall = narrow ? 2.065 : 4.1,
    bottom = narrow ? -3.94 : -4.2,
    top = narrow ? -1.72 : 0.45;
  if (Math.abs(d.x) > wall) {
    d.x = clamp(d.x, -wall, wall);
    d.vx *= -0.24;
  }
  if (d.y > top || d.y < bottom) {
    d.y = clamp(d.y, bottom, top);
    d.vy *= -0.2;
  }
  let stop = narrow || (Math.abs(d.x) < 2.08 && d.y < -1.71 && d.y > -3.94) ? -1.32 : 1.35;
  if (d.x < -0.9 && d.y < -2.66) stop = Math.max(stop, -1.05);
  d.z += d.vz * dt;
  if (d.z < stop || d.z > 12) {
    d.z = clamp(d.z, stop, 12);
    d.vz *= -0.159;
  }
}
export function canPickUp(d) {
  return Math.hypot(d.x, d.y + 3, d.z + 2.6) < 2.45;
}
