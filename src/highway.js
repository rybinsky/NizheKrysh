import { roads } from './geography.js';
import { distance } from './route.js';

export const network = [[-110, 90, 110, 90], [0, 72, 0, 116], ...roads];
const vertices = new Map();
function junction(x, z) {
  const key = x.toFixed(3) + ',' + z.toFixed(3);
  if (!vertices.has(key)) vertices.set(key, { x, z, links: [] });
  return vertices.get(key);
}
// Split the road polylines at real crossings. Sample the straights as well
// so a driver can join from the shoulder and reroute after missing a turn.
for (const [x, z, u, v] of network) {
  const dx = u - x,
    dz = v - z;
  const way = new Set([0, 1]);
  const n = Math.ceil(Math.hypot(dx, dz) / 9);
  for (let i = 1; i < n; i++) way.add(i / n);
  for (const [a, b, c, d] of network) {
    const det = dx * (d - b) - dz * (c - a);
    if (Math.abs(det) < 0.00001) continue;
    const t = ((a - x) * (d - b) - (b - z) * (c - a)) / det;
    const q = ((a - x) * dz - (b - z) * dx) / det;
    if (t > 0 && t < 1 && q >= 0 && q <= 1) way.add(t);
  }
  let prev = null;
  for (const t of [...way].sort((a, b) => a - b)) {
    const next = junction(x + t * dx, z + t * dz);
    if (prev && prev !== next) {
      prev.links.push(next);
      next.links.push(prev);
    }
    prev = next;
  }
}
const points = [...vertices.values()];
const nearest = (p) => points.reduce((a, b) => (distance(a, p) < distance(b, p) ? a : b));
export function routeRoad(p, goal) {
  const start = nearest(p),
    end = nearest(goal);
  const cost = new Map([[start, 0]]),
    back = new Map(),
    open = new Set([start]);
  while (open.size) {
    let best,
      score = Infinity;
    for (const pt of open) {
      const value = cost.get(pt) + distance(pt, end);
      if (value < score) {
        score = value;
        best = pt;
      }
    }
    if (best === end) {
      const path = [];
      for (let pt = best; pt; pt = back.get(pt)) path.unshift({ x: pt.x, z: pt.z });
      return path;
    }
    open.delete(best);
    for (const pt of best.links) {
      const next = cost.get(best) + distance(best, pt);
      if (next >= (cost.get(pt) ?? Infinity)) continue;
      cost.set(pt, next);
      back.set(pt, best);
      open.add(pt);
    }
  }
  return [];
}

export function roadGuidance() {
  let last = null,
    path = [],
    goal = null;
  return (p, target) => {
    if (!target || distance(p, target) < 24 || p.swimming || (p.driving && !p.inCar)) return [];
    if (!last || distance(last, p) > 5 || target.x !== goal.x || target.z !== goal.z) {
      path = routeRoad(p, target);
      last = { x: p.x, z: p.z };
      goal = target;
    }
    return path;
  };
}
export function turnMarker(p, path) {
  if (!path.length) return;
  const range = 18 + Math.abs(p.speed) * 1.2;
  const at = path.find((q) => distance(q, p) > range) || path.at(-1);
  return { point: { ...at, y: 1.65 }, label: 'По шоссе', detail: 'Золотая линия · Маршрут по дороге' };
}
