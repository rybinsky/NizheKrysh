import { distance } from './route.js';
// Only a contact seen or heard by the squad is passed on. Recipients
// search the last reported point and cannot shoot without their own sight.
export function detects(b, p, d, dark = 0, rain = 0) {
  const front = ((b.x - p.x) * Math.sin(b.yaw) + (b.z - p.z) * Math.cos(b.yaw)) / Math.max(0.01, d);
  if (!b.alert && front < 0.15 && d > 3.75) return false;
  const light = p.inCar || p.beam ? 1 : 1 - 0.46 * dark;
  const range =
    (b.alert ? 40 : b.gun ? 31 : 24) *
    light *
    (1 - 0.22 * rain) *
    (1 - 0.44 * (p.duck || 0) - 0.18 * (p.low || 0));
  return d < range;
}
export function report(b, team, p, t) {
  if ((b.reportAt || 0) > t) return;
  b.reportAt = t + 3.8;
  for (const ally of team) {
    if (ally === b || !ally.hp || !ally.guard || ally.sees || distance(b, ally) > 25) continue;
    ally.alert = 7;
    ally.replan = 0;
    ally.wait = 0.33;
    ally.goal = { x: p.x, z: p.z };
  }
}
export function approach(b, p, d, ground) {
  if (b.gun || d < 6) return { x: p.x, z: p.z };
  // Avoid stacking in a single line of fire. When close, commit to pursuit.
  const side = b.id % 2 === 0 ? 1 : -1;
  const x = p.x + (side * 4.3 * (p.z - b.z)) / d,
    z = p.z - (side * 4.3 * (p.x - b.x)) / d;
  return ground(x, z) > 1 ? { x, z } : { x: p.x, z: p.z };
}
