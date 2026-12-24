import { crawling, crawlSpace, shiftStance } from './stance.js';
import { advanceRoll } from './parkour.js';
import { clamp } from './route.js';
import { height, gravity } from './hydrodynamics.js';
import { worldLimit } from './bounds.js';
import { cadence, exertion, targetPace } from './gait.js';
const step = 0.575,
  tall = 1.72,
  radius = 0.285,
  CELL = 6;
const key = (x, z) => (x + 256) * 512 + z;
const inBounds = (x, z) => Math.max(Math.abs(x), Math.abs(z)) <= worldLimit;
const inside = (o, x, z, r = 0) => Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r;
function segment(a, v, b, m, r = 0) {
  let low = 0,
    high = m;
  for (const axis of ['x', 'y', 'z']) {
    const min = (axis === 'y' ? b.bottom : b[axis] - b[axis === 'x' ? 'w' : 'd'] * 0.5) - r;
    const max = (axis === 'y' ? b.top : b[axis] + b[axis === 'x' ? 'w' : 'd'] * 0.5) + r;
    const speed = v[axis];
    if (Math.abs(speed) < 1e-8) {
      if (a[axis] < min || a[axis] > max) return Infinity;
      continue;
    }
    const near = (min - a[axis]) / speed,
      far = (max - a[axis]) / speed;
    low = Math.max(low, Math.min(near, far));
    high = Math.min(high, Math.max(near, far));
    if (low > high) return Infinity;
  }
  return low;
}
// Static geometry is indexed once. Moving door leaves and shattered glass
// keep their entry and can be ignored without rebuilding the broad phase.
export function space(solids, panes = []) {
  const cells = new Map(),
    vacant = [];
  function insert(o, keys) {
    for (
      let i = Math.floor((o.x - o.w * 0.5 - 0.69) / CELL);
      i <= Math.floor((o.x + o.w * 0.5 + 0.69) / CELL);
      i++
    )
      for (
        let j = Math.floor((o.z - o.d * 0.5 - 0.69) / CELL);
        j <= Math.floor((o.z + o.d * 0.5 + 0.69) / CELL);
        j++
      ) {
        const k = key(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(o);
        keys?.push(k);
      }
  }
  // A placed structure can straddle a cell boundary. Keep the exact keys
  // for its lifetime so demolition removes it from every query at once.
  const placed = new Map();
  function add(block) {
    if (!placed.has(block)) {
      const keys = [];
      insert(block, keys);
      placed.set(block, keys);
    }
    return block;
  }
  function remove(block) {
    const keys = placed.get(block);
    if (!keys) return false;
    for (const k of keys) {
      const list = cells.get(k);
      list.splice(list.indexOf(block), 1);
      if (!list.length) cells.delete(k);
    }
    placed.delete(block);
    return true;
  }
  for (const o of solids) insert(o);
  for (const pane of panes)
    insert({
      pane,
      x: pane.x,
      z: pane.z,
      w: pane.nz ? pane.w : 0.05,
      d: pane.nx ? pane.w : 0.05,
      bottom: pane.y - pane.h * 0.5,
      top: pane.y + pane.h * 0.5,
    });
  const nearby = (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || vacant;
  const inactive = (o) => o.open || o.pane?.broken;
  let terrain;
  const relief = (x, z) => terrain?.sample(x, z) ?? 1.25;
  function setRelief(field) {
    terrain = field;
  }
  function ray(origin, dir, max = 120, radius = 0) {
    let best = max,
      hit = null;
    let i = Math.floor(origin.x / CELL),
      j = Math.floor(origin.z / CELL);
    const sx = Math.sign(dir.x),
      sz = Math.sign(dir.z),
      dx = sx ? CELL / Math.abs(dir.x) : Infinity,
      dz = sz ? CELL / Math.abs(dir.z) : Infinity;
    let nextX = sx ? ((i + Number(sx > 0)) * CELL - origin.x) / dir.x : Infinity;
    let nextZ = sz ? ((j + Number(sz > 0)) * CELL - origin.z) / dir.z : Infinity;
    // A diagonal can cross both a row and a column every cell length.
    const limit = 3 + Math.ceil((4 * worldLimit) / CELL);
    for (let k = 0; k < limit; k++) {
      for (const o of cells.get(key(i, j)) || vacant) {
        if (inactive(o) && !(radius && o.pane)) continue;
        const t = segment(origin, dir, o, best, radius);
        if (t < best) {
          hit = o;
          best = t;
        }
      }
      if (Math.min(nextX, nextZ) >= best) break;
      if (nextX < nextZ) {
        i += sx;
        nextX += dx;
      } else {
        j += sz;
        nextZ += dz;
      }
    }
    if (terrain && best > 0) {
      const t = terrain.ray(origin, dir, best, radius);
      if (t < best) {
        const x = origin.x + dir.x * t,
          z = origin.z + dir.z * t;
        return { distance: t, solid: { x, z, w: 0.6, d: 0.6, bottom: -3, top: relief(x, z), terrain: true } };
      }
    }
    return hit ? { distance: best, pane: hit.pane, solid: hit } : null;
  }
  function floor(x, z, maxY = 1.87, r = radius) {
    let y = -Infinity;
    for (const o of nearby(x, z)) {
      if (inactive(o) || !inside(o, x, z, r)) continue;
      const top = o.terrain && terrain ? relief(x, z) : o.top;
      if (top <= maxY + 0.001 && top > y) y = top;
    }
    return y;
  }
  function clear(x, y, z, r = radius, height = tall) {
    if (terrain && y >= 1.249 && relief(x, z) > y + 0.005) return false;
    for (const o of nearby(x, z)) {
      if (!inactive(o) && o.top > y + 0.005 && o.bottom < y + height - 0.005 && inside(o, x, z, r))
        return false;
    }
    return true;
  }
  function ground(x, z) {
    if (!inBounds(x, z)) return null;
    const y = Math.max(-0.9, floor(x, z, Math.max(1.56, relief(x, z)), 0.33));
    return clear(x, y, z, 0.32) ? y : null;
  }
  const canProne = crawlSpace(floor, clear, relief);
  function stepTo(p, x, z, people) {
    if (!inBounds(x, z) || (p.x === x && p.z === z)) return;
    let y = p.y;
    if (terrain && p.grounded && Math.abs(p.y - relief(p.x, p.z)) < 0.001) {
      const h = relief(x, z);
      if (h > 1.25 || p.y > 1.25) y = h;
    }
    if (crawling(p)) {
      if (!canProne(p, x, y, z, p.crawlYaw, people) || (p.low < 0.98 && !clear(x, y, z))) return;
    } else if (!clear(x, y, z)) {
      if (!p.grounded) return;
      y = floor(x, z, p.y + step);
      if (!(y > p.y) || !clear(x, y, z)) return;
      p.offset += p.y - y;
    }
    p.x = x;
    p.z = z;
    p.y = y;
  }
  function climb(p, x, y, z, duration = 0.43, lift = 0.37) {
    if (!inBounds(x, z) || !clear(x, y, z)) return false;
    p.takeoff = p.jumpBuffer = p.edgeGrace = 0;
    p.transition = { x0: p.x, y0: p.y, z0: p.z, x, y, z, elapsed: 0, duration, lift };
    p.speed = p.vy = p.vx = p.vz = 0;
    p.offset = 0;
    p.energy = Math.max(0, p.energy - 6);
    return true;
  }
  function ledge(p) {
    const dx = Math.sin(p.yaw),
      dz = -Math.cos(p.yaw);
    for (const d of [0.63, 0.95, 1.27]) {
      const x = p.x + dx * d,
        z = p.z + dz * d;
      const y = floor(x, z, p.y + (p.swimming ? 2.55 : 1.64), 0.01);
      if (y <= p.y + 0.15 || !clear(x, y, z)) continue;
      if (!clear(p.x, y, p.z, 0.17) || !clear((p.x + x) * 0.5, y, (p.z + z) * 0.5, 0.17)) continue;
      return { x, y, z };
    }
  }
  function vault(p, w) {
    if (!w.broken) return false;
    const out = (p.x - w.x) * w.nx + (p.z - w.z) * w.nz > 0 ? -1 : 1;
    const x = w.x + out * w.nx * 0.89,
      z = w.z + out * w.nz * 0.89;
    const y = w.floor ?? w.y - 1.78;
    return climb(p, x, y, z, 0.54, 0.79);
  }
  function walk(p, input, dt, t, hurt = () => {}) {
    if (p.landPower && (p.landTime += dt) >= 0.32) p.landTime = p.landPower = 0;
    p.rollWait = Math.max(0, (p.rollWait || 0) - dt);
    if (p.roll) return advanceRoll(p, { clear, floor, relief }, dt, input.people);
    if (p.transition) {
      const q = p.transition;
      q.elapsed += dt;
      let u = Math.min(1, q.elapsed / q.duration);
      u = u * u * (3 - 2 * u);
      // Pull the torso up before shifting the pelvis over a high quay.
      // Windows and ladders use the separate vault and ladder arcs.
      const pull = q.y - q.y0 > 0.58 && q.y - q.y0 < 2.6;
      const across = pull ? u * u * (0.3 + 0.7 * u) : u;
      p.x = q.x0 + (q.x - q.x0) * across;
      p.z = q.z0 + (q.z - q.z0) * across;
      p.y = q.y0 + (q.y - q.y0) * (pull ? 1 - (1 - u) ** 3 : u) + q.lift * Math.sin(Math.PI * u);
      if (u >= 1) {
        p.transition = null;
        p.swimming = false;
        p.grounded = Math.abs(floor(p.x, p.z, p.y + 0.03) - p.y) < 0.04;
      }
      return;
    }
    shiftStance(p, dt, input, clear, canProne);
    const low = crawling(p);
    const { f, h } = input,
      run = input.run && !low,
      jump = input.jump && !low,
      amount = Math.hypot(f, h);
    // Allow a press just before landing or one frame past the lip. Consume
    // both windows at takeoff so a second tap cannot create an air jump.
    p.jumpBuffer = jump ? 0.115 : Math.max(0, (p.jumpBuffer || 0) - dt);
    p.edgeGrace = p.grounded ? 0.09 : Math.max(0, (p.edgeGrace || 0) - dt);
    if (p.swimming) p.edgeGrace = 0;
    // A planted jump loads both legs first. A moving jump takes off
    // on the existing step so the player can still jump at a ledge.
    if (p.takeoff && !p.grounded) p.takeoff = 0;
    if ((p.jumpBuffer || p.takeoff) && (p.grounded || p.swimming || p.edgeGrace)) {
      const l = (p.grounded || p.swimming) && ledge(p);
      if (l && climb(p, l.x, l.y, l.z)) return;
      p.jumpBuffer = 0;
      if (!p.swimming && p.energy >= 8) {
        if (p.takeoff || (p.grounded && !amount && p.speed < 0.52 && !p.crouch))
          p.takeoff = Math.min(1, (p.takeoff || 0) + dt / 0.14);
        if (!p.takeoff || p.takeoff >= 1) {
          p.takeoff = p.landTime = p.landPower = p.edgeGrace = 0;
          p.vy = 4.08;
          p.energy -= 8;
          p.grounded = false;
        }
      }
    }
    if (p.energy < 8) p.takeoff = 0;
    if (p.energy < 1) p.tired = true;
    if (p.energy >= 23) p.tired = false;
    if (p.swimming || jump || run) p.crouch = false;
    p.duck =
      (p.duck || 0) + (((p.crouch || low) && p.grounded ? 1 : 0) - (p.duck || 0)) * (1 - Math.exp(-dt * 13));
    const sprint = !input.aim && !input.melee && amount > 0 && run;
    const pace =
      (low ? (p.low > 0.97 ? (input.aim ? 0.29 : 0.71) : 0) : targetPace(p, input, sprint)) *
      (input.encumbrance ?? 1);
    const speed = pace / Math.max(1, amount);
    const dx = (Math.sin(p.yaw) * f + Math.cos(p.yaw) * h) * speed;
    const dz = (-Math.cos(p.yaw) * f + Math.sin(p.yaw) * h) * speed;
    // Less braking on wet planks. In the air only a small correction is possible.
    const wet = clamp(input.wet || 0, 0, 1);
    const contact = p.y < 1.1 ? 15 - 7 * wet : 17 - 5 * wet;
    const traction = (amount ? 34 : 46) * (1 - wet * 0.28);
    const n = Math.max(1, Math.ceil(dt * 80)),
      s = dt / n;
    let travelled = 0;
    for (let k = 0; k < n; k++) {
      const ox = p.x,
        oz = p.z;
      // Integrate velocity and travel over the same interval. Using only
      // end-of-frame speed makes a 12 Hz sprint start and stop too sharply.
      // Cap the change in momentum during a sprint reversal. Sliding and
      // steering share the same budget, even with diagonal input.
      const rate = p.swimming
        ? 4.3
        : p.grounded
          ? Math.min(contact, traction / Math.max(0.01, Math.hypot(dx - p.vx, dz - p.vz)))
          : amount
            ? 1.45
            : 0.24;
      const damp = 1 - Math.exp(-s * rate);
      const ax = (dx - p.vx) * damp,
        az = (dz - p.vz) * damp;
      p.vx += ax;
      p.vz += az;
      stepTo(p, p.x + dx * s - ax / rate, p.z, input.people);
      stepTo(p, p.x, p.z + dz * s - az / rate, input.people);
      if (p.x === ox && s > 0) p.vx = 0;
      if (p.z === oz && s > 0) p.vz = 0;
      travelled += Math.hypot(p.x - ox, p.z - oz);
      const prev = p.y;
      p.vy = Math.max(-30, p.vy - gravity * s);
      p.y += s * p.vy;
      const surface = height(p.x, p.z, t) * 0.61 - 0.945;
      const land = floor(
        p.x,
        p.z,
        Math.max(prev + 0.025, terrain && prev > 1.22 ? relief(p.x, p.z) : -Infinity),
      );
      p.grounded = p.swimming = false;
      if (p.vy > 0) {
        if (!clear(p.x, p.y, p.z)) {
          p.vy = 0;
          p.y = prev;
        }
      } else if (
        p.y <=
        Math.max(land, surface) + (land < surface && p.y < -0.63 && p.vy > -0.8 ? 0.022 : 0)
      ) {
        if (land >= surface) {
          if (p.vy < -2.1) {
            p.landPower = clamp(-p.vy / 4.05, 0.4, 1);
            p.landTime = 0;
          }
          if (p.vy < -9) hurt(Math.round((p.vy * p.vy - 81) * 0.33));
          p.grounded = true;
          p.y = land;
        } else {
          if (p.vy < -2.5) {
            p.splash = clamp(-p.vy / 9, 0.1, 1.6);
            p.vx *= 0.58;
            p.vz *= 0.58;
            if (p.vy < -15) hurt(Math.round((p.vy * p.vy - 225) * 0.12));
          }
          p.swimming = true;
          p.y = surface;
        }
        p.vy = 0;
      }
    }
    p.speed = Math.hypot(p.vx, p.vz);
    exertion(p, dt, amount > 0, sprint, travelled, pace);
    if (p.swimming) p.stepPhase += travelled * 1.36;
    else if (low) p.stepPhase += (2 * Math.PI * travelled) / 0.785;
    else if (dt > 0 && p.grounded) p.stepPhase += Math.PI * 2 * cadence(travelled / dt) * dt;
    p.offset *= Math.exp(-dt * 15);
  }
  return {
    add,
    remove,
    nearby,
    canProne,
    clear,
    floor,
    ground,
    relief,
    setRelief,
    ray,
    walk,
    climb,
    ledge,
    vault,
  };
}
export function location(p, plots) {
  const house = plots.find(
    (h) => inside(h, p.x, p.z) && p.y > h.base - 0.42 && p.y < h.base + h.floors * 3.2 - 0.32,
  );
  return house ? { house, level: Math.max(0, Math.floor((p.y - house.base + 0.32) / 3.2)) } : null;
}
