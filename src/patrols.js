import { lowerBody } from './stance.js';
import { Vector3 } from 'three';
import { knockback } from './combatContact.js';
import { distance, delta } from './route.js';
import { clearing, companions, conclude, defense, home, postOwner, districts } from './community.js';
import { station } from './campaign.js';

// Reuse the same three combat bodies for every attack. They stay at the
// end of the save array to preserve all original patrol indices.
export const reservePatrol = [true, false, true].map((gun, i) => ({
  x: clearing.x + i,
  y: 1.25,
  z: clearing.z,
  gun,
  raid: true,
  guard: true,
}));
export const occupiers = districts.flatMap((id) =>
  [true, false].map((gun) => ({
    x: station[id].x,
    y: 1.25,
    z: station[id].z,
    gun,
    occupied: id,
    guard: true,
  })),
);
export function occupy(id, bots, geo) {
  const q = station[id];
  const detachment = bots.filter((b) => b.occupied === id);
  detachment.forEach((b, i) => {
    if (deploy(b, q, geo, i + 1, 7)) {
      b.hp = 100;
      b.fall = 0;
    }
  });
}
export function squad(make) {
  return [...companions, { name: 'Дозорный' }].map(({ name }, i) => ({
    name,
    id: 90 + i,
    mate: true,
    civilian: true,
    gun: true,
    art: make(true, i % 3),
    x: clearing.x + 5 + i,
    y: 1.25,
    z: clearing.z + 3,
    hp: 0,
    yaw: 0,
    fall: 0,
    stun: 0,
    cool: 0,
    alert: 0,
    swing: 0,
    windup: 0,
    path: [],
    replan: 0,
  }));
}
function deploy(b, q, geo, idx, r) {
  for (let j = 0; j < 42; j++) {
    const angle = idx * 2.1 + j * 0.61;
    const x = q.x + Math.cos(angle) * (r + j * 0.12),
      z = q.z + Math.sin(angle) * (r + j * 0.12),
      y = geo.ground(x, z);
    if (y == null || y < 0.6 || !geo.clear(x, y, z, 0.46)) continue;
    Object.assign(b, {
      x,
      z,
      y,
      path: [],
      replan: 0,
      wait: 0,
      goal: null,
      alert: 0,
      windup: 0,
      fall: 0,
      stun: 0,
      vision: 0,
      sees: false,
      swing: 0,
      cool: 1,
      pushX: 0,
      pushZ: 0,
      patrol: 0,
      committed: null,
    });
    return true;
  }
  return false;
}

export function defend(p, t, geo, bots, mates, tell) {
  const c = p.community,
    e = c.event;
  if (!e || !['siege', 'raid'].includes(e.kind) || t < e.start) return;
  const guards = bots.filter((b) => b.raid);
  const close = distance(e, p) < 100;
  const local = e.kind === 'raid',
    power = local ? defense(p) : (c.fort[e.target] || 0) * 3;
  if (!e.spawned && close) {
    const count = power >= 6 ? 2 : 3;
    let placed = 0;
    for (const [i, b] of guards.entries()) {
      const k = i + e.round * 3;
      if (i < count && deploy(b, e, geo, k, 23)) {
        b.hp = 100;
        b.raidGoal = { x: e.x, z: e.z };
        b.alert = 7;
        b.goal = b.raidGoal;
        placed++;
      }
    }
    if (placed) {
      e.spawned = true;
      e.arrived = t;
    }
  }
  if (e.spawned)
    for (const b of guards)
      if (b.hp > 0) {
        b.raidGoal = e;
        if (!b.alert && distance(b, e) > 3) {
          b.alert = 2;
          b.goal = e;
          b.wait = 0;
        }
      }
  const clear = e.spawned && guards.every((b) => !b.hp);
  if (!clear && t < e.end) return;
  const lost = guards.some((b) => b.hp > 0 && distance(b, e) < 7);
  const won = clear || power >= 6 || (e.spawned && close && !lost && t - (e.arrived ?? t) >= 30);
  for (const b of guards) {
    b.hp = 0;
    b.fall = 1;
    b.art.root.visible = false;
    b.raidGoal = null;
  }
  mates[3].hp = 0;
  if (!won && !local) occupy(e.target, bots, geo);
  tell(conclude(p, t, won), 6);
}

// Civilian silhouettes use the same collision capsules as the player.
// A comrade can only hit the first visible body on a ray from the muzzle.
export function crossesPlayer(p, from, dir, range) {
  if (p.low) {
    const dx = Math.sin(p.crawlYaw) * p.low * 0.37,
      dz = -Math.cos(p.crawlYaw) * p.low * 0.37;
    for (let i = -2; i <= 2; i++) {
      if (crossesTorso(p, p.x + i * dx, p.z + i * dz, from, dir, range)) return true;
    }
    return false;
  }
  return crossesTorso(p, p.x, p.z, from, dir, range);
}
function crossesTorso(p, x, z, from, dir, range) {
  const along = (x - from.x) * dir.x + (z - from.z) * dir.z;
  const slope = dir.x * dir.x + dir.z * dir.z;
  if (slope < 1e-6) return false;
  const d = along / slope;
  if (d < 0 || d >= range) return false;
  const y = from.y + d * dir.y - p.y;
  const height = p.roll ? 1.1 : 1.86 - lowerBody(p);
  return y > -0.03 && y < height && Math.hypot(x - from.x - d * dir.x, z - from.z - d * dir.z) < 0.42;
}
export function formation(mates, bots, api, ground, move, visible, trace, injury, fx) {
  const from = new Vector3(),
    end = new Vector3(),
    dir = new Vector3();
  function shoot(a, foe, p) {
    a.art.muzzle.getWorldPosition(from);
    end.set(foe.x, foe.y + 1.21, foe.z);
    const d = dir.copy(end).sub(from).length();
    if (!d) return;
    const chest = new Vector3(a.x, a.y + 1.34, a.z);
    const muzzle = from.clone().sub(chest);
    if (api.ray(chest, muzzle.clone().normalize(), muzzle.length())) return;
    // Combat traces exclude their player owner. Check the player's capsule
    // explicitly when a squadmate fires from behind the shoulder.
    dir.normalize();
    if (crossesPlayer(p, from, dir, d)) return;
    const hit = trace(a, true, d + 0.5, from, dir);
    if (hit.victim !== foe) return;
    fx.tracer(from, end, false);
    fx.sound('pistol', from);
    fx.strike(end, true);
    a.swing = 0.39;
    injury(foe, 22, a, 0.48, false);
    foe.stun = 0.11;
    foe.alert = 10;
    foe.goal = { x: a.x, z: a.z };
    if (!foe.hp) {
      foe.windup = 0;
      api.trophy?.(foe);
    }
  }
  return (p, t, dt) => {
    const c = p.community;
    if (!c) return;
    const e = c.event;
    for (let i = 0; i < mates.length; i++) {
      const a = mates[i],
        garrison = i === 3;
      const data = garrison
        ? e?.kind === 'siege' && e.spawned && postOwner(p, e.target) !== 'ash'
          ? (e.garrison ??= { hp: 100, role: 'guard' })
          : null
        : c.crew[i];
      const onDuty = data?.role === 'follow';
      const base = garrison ? e : data && !onDuty ? home(p) || clearing : clearing;
      if (garrison && !data) {
        a.art.root.visible = false;
        a.hp = 0;
        continue;
      }
      if (!a.initialized || a.binding !== data) {
        a.binding = data;
        a.initialized = true;
        const q = data?.pos;
        if (q && ground(q.x, q.z) != null) Object.assign(a, q);
        else deploy(a, base, api.geo, i + 1, 6.4);
        a.hp = data?.hp ?? 100;
        a.fall = a.hp ? 0 : 1;
      }
      if (!data && !a.hp) {
        a.recoverAt ??= t + 55;
        a.fall = Math.min(1, a.fall + dt * 1.6);
        if (t >= a.recoverAt) {
          a.hp = 55;
          a.fall = 0;
          delete a.recoverAt;
        }
      }
      if (data) {
        a.hp = data.hp;
        if (a.hp) {
          a.fall = 0;
          delete data.down;
        }
        data.pos ??= {};
        Object.assign(data.pos, { x: a.x, y: a.y, z: a.z });
        if (!a.hp) {
          data.down ??= t;
          a.fall = Math.min(1, a.fall + dt * 1.6);
          if (t - data.down > 95 && !garrison) {
            data.role = home(p) ? 'guard' : 'follow';
            data.hp = a.hp = 55;
            a.fall = 0;
            delete data.down;
            deploy(a, home(p) || clearing, api.geo, i + 1, 5);
          }
        }
      }
      if (onDuty && p.driving && a.hp) {
        a.aboard = true;
        a.art.root.visible = false;
        continue;
      }
      const center = onDuty ? p : base;
      if ((a.aboard || (distance(a, center) > 48 && distance(a, p) > 36)) && a.hp) {
        if (deploy(a, center, api.geo, i + 1, 3.1)) a.aboard = false;
      }
      const gap = distance(a, p);
      a.art.root.visible = gap < 82 && !a.aboard;
      if (!a.art.root.visible) continue;
      if (Math.abs(a.pushX) + Math.abs(a.pushZ) > 0.01) knockback(a, ground, dt);
      a.stun = Math.max(0, a.stun - dt);
      a.swing = Math.max(0, a.swing - dt);
      a.cool = Math.max(0, a.cool - dt);
      if (!a.hp) {
        a.art.pose(a, t, dt, false, false);
        continue;
      }
      let foe = null;
      let sight = 24;
      if (data)
        for (const b of bots) {
          const d = distance(a, b);
          if (
            b.hp &&
            d < sight &&
            (b.alert || b.raid || d < 9) &&
            visible(a, end.set(b.x, b.y + 1.35, b.z))
          ) {
            foe = b;
            sight = d;
          }
        }
      if (
        i === 1 &&
        data &&
        p.hp > 0 &&
        p.hp < 45 &&
        gap < 4 &&
        t >= (c.nextHeal || 0) &&
        p.stock.cloth >= 1
      ) {
        p.stock.cloth--;
        p.hp = Math.min(p.hp + 32, 100);
        c.nextHeal = t + 75;
        api.tell('Мира наложила повязку · +32 здоровья', 4);
      }
      const swim = a.y < 0;
      let moving = false;
      if (foe && !swim && !a.stun) {
        a.yaw = Math.atan2(a.x - foe.x, a.z - foe.z);
        a.alert = 3;
        if (!a.cool && !a.windup) a.windup = 0.52;
        if (a.windup > 0) {
          a.windup = Math.max(0, a.windup - dt);
          if (!a.windup) {
            a.cool = 1.54 + i * 0.18;
            shoot(a, foe, p);
          }
        }
      } else {
        a.windup = 0;
        const angle = onDuty ? p.yaw + [0.85, -0.85, 0][i] : i * 2.1 + 0.59 * Math.sin(0.24 * t + i);
        const r = onDuty ? 2.55 : 5.5;
        const goal = { x: center.x - r * Math.sin(angle), z: center.z + r * Math.cos(angle) };
        const d = distance(a, goal);
        a.alert = (onDuty && gap > 4) || gap < 1 ? 1 : 0;
        if (!a.stun && d > (onDuty ? 1 : 0.69) && (!onDuty || gap > 3.3 || gap < 1.35))
          moving = move(a, goal, swim ? 2.5 : a.alert ? Math.min(7.7, 3.7 + gap * 0.3) : 1.1, dt, t);
        if (!moving && gap < 7)
          a.yaw += delta(Math.atan2(a.x - p.x, a.z - p.z) - a.yaw) * Math.min(1, dt * 4);
      }
      a.art.pose(a, t, dt, moving, swim, p, foe);
      if (data) Object.assign(data.pos, { x: a.x, y: a.y, z: a.z });
    }
  };
}
