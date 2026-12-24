import { clamp, delta } from './route.js';
import { worldLimit } from './bounds.js';

// Apply the same change in height to the weapon, eyesight and the point
// enemies track. The knees bend before the chest descends onto the elbows.
export const lowerBody = (p) => 0.46 * (p.duck || 0) + 0.665 * (p.low || 0);
export const crawling = (p) => !!(p.prone || p.low);

export function changeStance(p, geo, crowd = [], crouch = false) {
  if (!p.grounded || p.takeoff || p.roll || p.transition || p.driving || p.swimming)
    return 'Нужна твёрдая опора';
  if (!p.prone && !crouch) {
    if (!geo.canProne(p, p.x, p.y, p.z, p.yaw, crowd)) return 'Мало места, чтобы лечь';
    p.crawlYaw = p.yaw;
    p.crouch = p.prone = true;
    p.jumpBuffer = 0;
    return '';
  }
  if (!geo.clear(p.x, p.y, p.z)) return 'Слишком низко, выползи на открытое место';
  p.prone = false;
  p.crouch = crouch;
  return '';
}

// Closest point on the centreline of the prone body. The same contact
// keeps a pedestrian away from both the player's head and their boots.
export function bodyContact(p, other) {
  if (!p.low) return p;
  const dx = Math.sin(p.crawlYaw),
    dz = -Math.cos(p.crawlYaw);
  const d = clamp((other.x - p.x) * dx + (other.z - p.z) * dz, -0.81 * p.low, 0.81 * p.low);
  return { x: p.x + d * dx, z: p.z + d * dz };
}

// The collision envelope runs along the body. Test the front, pelvis,
// boots and intervals between them, including support where the bank ends.
export function crawlSpace(floor, clear, relief) {
  return (p, x, y, z, yaw, people = []) => {
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    const base = relief(x, z),
      onSlope = Math.abs(base - y) < 0.01;
    for (let i = -2; i <= 2; i++) {
      const u = x + sin * i * 0.405,
        v = z - cos * i * 0.405;
      const ground = onSlope ? relief(u, v) : y;
      if (
        Math.max(Math.abs(u), Math.abs(v)) > worldLimit ||
        Math.abs(floor(u, v, ground + 0.05, 0) - ground) > 0.065 ||
        !clear(u, ground, v, i === -2 ? 0.292 : 0.382, 0.69)
      )
        return false;
    }
    for (const a of people) {
      if (!a.hp || a.aboard || Math.abs(a.y - y) > 1.25) continue;
      const dx = a.x - x,
        dz = a.z - z;
      if (Math.abs(dx) > 1.56 || Math.abs(dz) > 1.56) continue;
      const d = clamp(dx * sin - dz * cos, -0.81, 0.81);
      const next = (dx - sin * d) ** 2 + (dz + cos * d) ** 2;
      if (next < 0.62 ** 2) {
        const before = bodyContact(p, a);
        if (!p.low || next <= (a.x - before.x) ** 2 + (a.z - before.z) ** 2) return false;
      }
    }
    return true;
  };
}

export function shiftStance(p, dt, input, clear, canProne) {
  if (!crawling(p)) return;
  if (!p.grounded || p.swimming) {
    p.low = p.lowerTime = 0;
    p.crouch = p.prone = false;
    return;
  }
  if ((input.run || input.jump) && clear(p.x, p.y, p.z)) p.prone = p.crouch = false;
  // Sweep a long body through turns. Looking around stays free even if a
  // wall temporarily prevents the feet from following the camera.
  let diff = clamp(delta(p.yaw - p.crawlYaw), -dt * 3.65, dt * 3.65);
  while (Math.abs(diff) > 0.00001) {
    const angle = clamp(diff, -0.115, 0.115);
    const next = delta(p.crawlYaw + angle);
    if (!canProne(p, p.x, p.y, p.z, next, input.people)) break;
    p.crawlYaw = next;
    diff -= angle;
  }
  p.lowerTime = clamp((p.lowerTime || 0) + (p.prone ? dt / 0.71 : -dt / 0.54), 0, 1);
  const r = clamp((p.lowerTime - 0.16) / 0.84, 0, 1);
  p.low = r * r * (3 - 2 * r);
  if (!p.prone && !p.low) p.lowerTime = 0;
}
