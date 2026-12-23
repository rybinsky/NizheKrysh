import { massRatio } from './hydrodynamics.js';
// Overlapping circles in the horizontal plane follow the narrowing waterline.
// Progressively correct the deepest contact, using the contact arm for yaw torque.
const stations = [
  [-3.83, 0.48],
  [-3.21, 0.96],
  [-2.41, 1.32],
  [-1.4, 1.58],
  [-0.25, 1.82],
  [0.92, 1.84],
  [2.12, 1.78],
  [2.83, 1.29],
];
const bound = [
  { x: 0, z: 123, w: 250, d: 4 },
  { x: 0, z: -123, w: 250, d: 4 },
  { x: 123, z: 0, w: 4, d: 250 },
  { x: -123, z: 0, w: 4, d: 250 },
];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function deepest(b, list) {
  const s = Math.sin(b.yaw),
    c = Math.cos(b.yaw);
  let best = null;
  for (let o of list) {
    const qx = o.x + (o.dx || 0),
      qz = o.z + (o.dz || 0);
    for (const [offset, width] of stations) {
      const z = offset * (b.scale || 1),
        radius = width * (b.scale || 1);
      const x = b.x - z * s,
        zz = b.z + z * c;
      let dx = x - qx,
        dz = zz - qz,
        r = radius;
      if (o.radius) r += o.radius;
      else {
        dx -= clamp(dx, -o.w / 2, o.w / 2);
        dz -= clamp(dz, -o.d / 2, o.d / 2);
      }
      const len = Math.hypot(dx, dz),
        depth = r - len;
      if (depth <= 0.0001 || depth <= (best?.depth || 0)) continue;
      const nx = len ? dx / len : -s,
        nz = len ? dz / len : c;
      best = { nx, nz, rx: x - b.x - nx * radius, rz: zz - b.z - nz * radius, depth, o };
    }
  }
  return best;
}
const invI = 1 / 6.3;
export function move(b, rects, dx, dz, angle, dt = 0) {
  // Broad phase once for the entire swept course, not every substep.
  const obstacles = [];
  const radius = 4.5 * (b.scale || 1);
  const reach = radius + Math.hypot(dx, dz) + Math.abs(angle) * radius + 0.5;
  for (let i = -bound.length; i < rects.length; i++) {
    const o = i < 0 ? bound[i + bound.length] : rects[i];
    if (o.gate && (b.key || b.cutter)) continue;
    if (
      Math.abs(o.x + (o.dx || 0) - b.x) > reach + (o.radius || o.w / 2) ||
      Math.abs(o.z + (o.dz || 0) - b.z) > reach + (o.radius || o.d / 2)
    )
      continue;
    obstacles.push(o);
  }
  b.solidImpulse = 0;
  if (!obstacles.length) {
    b.x += dx;
    b.z += dz;
    b.yaw += angle;
    return 0;
  }
  const mass = massRatio(b);
  const steps = Math.max(1, Math.ceil((Math.hypot(dx, dz) + Math.abs(angle) * 4.5) / 0.21));
  let hit = 0;
  for (let k = 0; k < steps; k++) {
    b.x += dx / steps;
    b.z += dz / steps;
    b.yaw += angle / steps;
    for (let j = 0; j < 7; j++) {
      const h = deepest(b, obstacles);
      if (!h) break;
      const { nx, nz, rx, rz, depth, o } = h;
      const movable = o.float,
        invMass = movable ? 7 * mass : 0;
      const s = Math.sin(b.yaw),
        c = Math.cos(b.yaw);
      const vn = b.speed * (s * nx - c * nz) + b.drift * (c * nx + s * nz);
      const arm = rx * nz - rz * nx;
      const rel = vn + arm * b.yawRate - (o.vx || 0) * nx - (o.vz || 0) * nz;
      const eff = 1 + invMass + arm * arm * invI;
      const dep = (depth + 0.00025) / (1 + invMass);
      b.x += nx * dep;
      b.z += nz * dep;
      if (movable) {
        o.dx -= nx * dep * invMass;
        o.dz -= nz * dep * invMass;
      }
      if (rel >= 0) continue;
      // Rubber fenders reduce rebound. Keep the full normal response for
      // separation, but transmit only half the bare impact to the crew.
      const restitution = movable ? 1.34 : 1.18;
      const rebound = b.armor ? 1.05 : restitution;
      const imp = (-rebound * rel) / eff;
      const transmitted = b.armor ? (imp * 0.5 * restitution) / rebound : imp;
      const tan = -nz * (b.speed * s + b.drift * c) + nx * (-b.speed * c + b.drift * s);
      const fr = clamp(-tan * 0.36, -imp * 0.32, imp * 0.32);
      const ix = nx * imp - nz * fr,
        iz = nz * imp + nx * fr;
      b.speed += ix * s - iz * c;
      b.drift += ix * c + iz * s;
      b.yawRate = clamp(b.yawRate + (rx * iz - rz * ix) * invI, -1.7, 1.7);
      const shock = transmitted / imp;
      b.vroll += shock * clamp((ix * c + iz * s) * 0.091, -0.65, 0.65);
      b.vpitch += shock * clamp((ix * s - iz * c) * 0.076, -0.52, 0.52);
      if (movable) {
        o.vx -= ix * invMass;
        o.vz -= iz * invMass;
        o.swing = clamp(imp * 0.3, 0, 0.6);
      }
      if (!movable) b.solidImpulse = Math.max(b.solidImpulse, transmitted);
      if (transmitted > hit) {
        hit = transmitted;
        b.hitX = b.x + rx;
        b.hitZ = b.z + rz;
      }
      // Continue the unused part of the frame along the new tangent, not
      // straight into the wall. Respect the original sweep resolution.
      const sweepRate = Math.hypot(b.speed, b.drift) + Math.abs(b.yawRate) * radius;
      const remaining = Math.min(dt, (steps * 0.21) / Math.max(0.001, sweepRate));
      dx = remaining * (b.speed * s + b.drift * c);
      dz = remaining * (-b.speed * c + b.drift * s);
      angle = remaining * b.yawRate;
    }
  }
  b.hit = Math.max(b.hit, Math.min(1.25, hit * 0.16));
  return hit;
}
export function moored(x, z) {
  return { x, z, w: 1.6, d: 1.6, radius: 0.76, float: true, dx: 0, dz: 0, vx: 0, vz: 0, swing: 0 };
}
export function tether(o, dt) {
  const n = Math.max(1, Math.ceil(dt * 60));
  for (let i = 0; i < n; i++) {
    const h = dt / n,
      stiff = 1.8 + Math.max(0, Math.hypot(o.dx, o.dz) - 2) * 3;
    o.vx -= h * (stiff * o.dx + 2.2 * o.vx);
    o.vz -= h * (stiff * o.dz + 2.2 * o.vz);
    o.dx += o.vx * h;
    o.dz += o.vz * h;
    o.swing *= Math.exp(-h * 2.2);
  }
}
