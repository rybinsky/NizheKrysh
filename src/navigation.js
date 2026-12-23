import { worldLimit, harbourLimit } from './bounds.js';
import { distance, opened, goal, sites, course, delta, clamp } from './route.js';
// Lazy visibility graph. Expand static obstructions by the turning radius of
// the bow. The helmsman can clear each corner without precisely grazing it.
function obstacles(rects, b) {
  const edge = b.openWater ? worldLimit : harbourLimit;
  return rects.filter(
    (o) => !o.float && !(o.gate && opened(b)) && Math.abs(o.x) < edge && Math.abs(o.z) < edge,
  );
}
function visible(a, b, blocks, margin = 4.75) {
  for (const o of blocks) {
    const w = o.w / 2 + margin,
      h = o.d / 2 + margin;
    if (Math.abs(a.x - o.x) < w && Math.abs(a.z - o.z) < h) {
      if ((a.x - o.x) * (b.x - a.x) + (a.z - o.z) * (b.z - a.z) >= 0) continue;
    }
    let lo = 0,
      hi = 1;
    for (let k of ['x', 'z']) {
      const t = b[k] - a[k],
        d = o[k] - a[k],
        r = k === 'x' ? w : h;
      if (Math.abs(t) < 1e-6) {
        if (Math.abs(d) > r) lo = 2;
        continue;
      }
      lo = Math.max(lo, d / t - r / Math.abs(t));
      hi = Math.min(hi, d / t + r / Math.abs(t));
    }
    if (lo <= hi) return false;
  }
  return true;
}
export function plotRoute(b, rects, target = sites[goal(b)], margin = 4.75) {
  const blocks = obstacles(rects, b);
  const limit = (b.openWater ? worldLimit : harbourLimit) - 10;
  if (visible(b, target, blocks, margin)) return [target];
  const pts = [b, target];
  for (const o of blocks)
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        const x = o.x + dx * (o.w / 2 + margin + 1.9),
          z = o.z + dz * (o.d / 2 + margin + 1.9);
        if (Math.max(Math.abs(x), Math.abs(z)) > limit) continue;
        if (
          !blocks.some(
            (m) => Math.abs(x - m.x) < m.w / 2 + margin + 0.25 && Math.abs(z - m.z) < m.d / 2 + margin + 0.25,
          )
        )
          pts.push({ x, z });
      }
  const cost = pts.map(() => Infinity),
    prev = [],
    visited = new Set();
  cost[0] = 0;
  for (;;) {
    let next = -1,
      best = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const h = cost[i] + distance(pts[i], target);
      if (!visited.has(i) && h < best) {
        next = i;
        best = h;
      }
    }
    if (next === -1) return [];
    if (next === 1) break;
    visited.add(next);
    for (let j = 1; j < pts.length; j++) {
      const g = cost[next] + distance(pts[next], pts[j]);
      if (visited.has(j) || g >= cost[j]) continue;
      if (visible(pts[next], pts[j], blocks, margin)) {
        cost[j] = g;
        prev[j] = next;
      }
    }
  }
  const path = [];
  for (let i = 1; i; i = prev[i]) path.unshift(pts[i]);
  return path;
}
export function guidance(b, path) {
  if (path.length === 1 && distance(b, path[0]) < 9.6) return { turn: 0, brake: true, arrived: true };
  if (path.length > 1 && distance(b, path[0]) < 4.2) path.shift();
  const a = delta(course(b, path[0]) - b.yaw);
  return {
    turn: clamp(a * 4.35 - b.yawRate * 0.42, -1, 1),
    brake: Math.abs(a) > 0.48 || (path.length > 1 && distance(b, path[0]) < 11 && b.speed > 5),
  };
}
