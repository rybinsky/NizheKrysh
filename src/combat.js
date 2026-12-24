import { lowerBody, crawling, bodyContact } from './stance.js';
import { formation } from './patrols.js';
import { worldLimit } from './bounds.js';
import { detects, report, approach } from './watch.js';
import { sweptCover, knockback } from './combatContact.js';
import { scars } from './scars.js';
import * as T from 'three';
import { audioBus } from './sound.js';
import { bandits, hands } from './combatArt.js';
import { v } from './model.js';
import { height } from './hydrodynamics.js';
import { docks } from './expedition.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = T.MathUtils.clamp;
export const guns = { pistol: 12, rifle: 30, shotgun: 6 };
const zoom = { pistol: 16, rifle: 24, shotgun: 11 };
const damage = { fists: 24, axe: 62, pistol: 43, rifle: 36, shotgun: 19 };
const cooldown = { pistol: 0.287, rifle: 0.116, shotgun: 0.88 };
const reach = { fists: 1.21, axe: 1.69, pistol: 68, rifle: 99, shotgun: 34 };
// Positions along the arc in normalised animation time. The center of
// the stroke crosses the reticle first, then follows through past it.
// Lateral/vertical offsets are in the view basis. Reach tapers on exit.
const melee = {
  fists: {
    duration: 0.43,
    cost: 8,
    cue: 0.21,
    through: 0.56,
    radius: 0.102,
    arc: [
      [0.42, 0, 0, 1],
      [0.42, 0.122, 0.015, 0.97],
      [0.465, -0.08, -0.02, 0.99],
      [0.51, -0.15, -0.04, 0.94],
      [0.56, -0.19, -0.061, 0.86],
    ],
  },
  axe: {
    duration: 0.78,
    cost: 13,
    cue: 0.34,
    through: 0.67,
    radius: 0.13,
    arc: [
      [0.53, 0, 0, 1],
      [0.53, 0.13, 0.085, 0.99],
      [0.53, 0.26, 0.17, 0.935],
      [0.557, -0.12, -0.104, 1],
      [0.59, -0.236, -0.212, 0.975],
      [0.63, -0.344, -0.321, 0.936],
      [0.67, -0.43, -0.416, 0.866],
    ],
  },
};

// Small, bounded search on demand. Diagonal edges are sampled so that a
// hunter cannot cut through the corner of a building or cross a thin wall.
function route(start, target, ground) {
  const open = [],
    seen = new Map();
  const step = 1.25;
  function add(i, j, prev, cost) {
    const id = i * 1024 + j;
    if ((seen.get(id)?.cost ?? Infinity) <= cost) return;
    const x = start.x + i * step,
      z = start.z + j * step;
    const y = ground(x, z);
    if (y == null || Math.max(Math.abs(x), Math.abs(z)) > worldLimit - 1) return;
    if (prev) {
      for (const f of [0.25, 0.5, 0.75])
        if (ground(prev.x + (x - prev.x) * f, prev.z + (z - prev.z) * f) == null) return;
    }
    const h = Math.hypot(target.x - x, target.z - z);
    const n = { i, j, x, z, h, cost, score: cost + 1.12 * h, prev, id };
    open.push(n);
    seen.set(id, n);
  }
  add(0, 0, null, 0);
  let best = null;
  for (let k = 0; k < 310 && open.length; k++) {
    let idx = 0;
    for (let i = 1; i < open.length; i++) if (open[i].score < open[idx].score) idx = i;
    const n = open[idx];
    open[idx] = open.at(-1);
    open.pop();
    if (seen.get(n.id) !== n) continue;
    if (!best || best.h > n.h) best = n;
    if (n.h < 1.16) break;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) if (i || j) add(n.i + i, n.j + j, n, n.cost + (i && j ? 1.768 : 1.25));
  }
  const path = [];
  for (let n = best; n?.prev; n = n.prev) path.push(n);
  return path;
}

function effects(scene, camera) {
  // Reuse short-lived tracers and fragments. A shot has both an initial
  // sharp transient and a separate delayed tail reflected across the bay.
  const pool = [],
    zaxis = v(0, 0, 1),
    shape = new T.BoxGeometry();
  let next = 0,
    noiseBuffer;
  function part(at, color, life) {
    const n = next++ % 84;
    if (!pool[n]) {
      const obj = new T.Mesh(shape, new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      scene.add(obj);
      pool[n] = { obj, velocity: v() };
    }
    const a = pool[n];
    a.life = a.full = life;
    a.obj.position.copy(at);
    a.obj.material.color.set(color);
    a.obj.material.opacity = 1;
    a.obj.visible = true;
    a.moving = false;
    return a;
  }
  function tracer(from, to, hostile) {
    const delta = to.clone().sub(from),
      a = part(from, hostile ? 0xff6423 : 0xffd483, hostile ? 0.108 : 0.063);
    a.obj.position.lerp(to, 0.5);
    a.obj.scale.set(0.013, 0.013, delta.length());
    a.obj.quaternion.setFromUnitVectors(zaxis, delta.normalize());
  }
  function strike(at, flesh) {
    if (flesh) return;
    for (let j = 0; j < 7; j++) {
      const a = part(at, 0xc2d5d8, 0.16 + Math.random() * 0.21);
      a.obj.scale.set(0.006, 0.009, 0.024);
      a.moving = true;
      a.velocity.set(Math.random() * 3 - 1.5, 0.7 + Math.random() * 2, Math.random() * 3 - 1.5);
      a.obj.quaternion.setFromUnitVectors(zaxis, a.velocity.clone().normalize());
    }
  }
  function tick(dt) {
    for (const a of pool) {
      if (!a.obj.visible) continue;
      a.life -= dt;
      if (a.life <= 0) {
        a.obj.visible = false;
        continue;
      }
      a.obj.material.opacity = a.life / a.full;
      if (a.moving) {
        a.obj.position.addScaledVector(a.velocity, dt);
        a.velocity.y -= 9.81 * dt;
      }
    }
  }
  function sound(name, from) {
    const bus = audioBus();
    if (!bus) return;
    const ctx = bus.context;
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.7), ctx.sampleRate);
      const s = noiseBuffer.getChannelData(0);
      for (let i = 0; i < s.length; i++) s[i] = Math.random() * 2 - 1;
    }
    let gain = 1,
      pan = 0;
    if (from) {
      const dir = from.clone().sub(camera.position);
      gain = 1 / (1 + dir.length() * 0.084);
      pan = dir.normalize().dot(v(1, 0, 0).applyQuaternion(camera.quaternion));
    }
    function noise(freq, duration, volume, delay = 0) {
      const src = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain(),
        p = ctx.createStereoPanner();
      src.buffer = noiseBuffer;
      f.type = 'lowpass';
      f.frequency.value = freq;
      p.pan.value = clamp(pan, -1, 1);
      const t = ctx.currentTime + delay;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(volume * gain, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      src.connect(f).connect(g).connect(p).connect(bus);
      src.start(t);
      src.stop(t + duration);
    }
    if (name === 'shotgun') {
      noise(4100, 0.166, 1.3);
      noise(190, 0.53, 2.45);
      noise(740, 0.576, 0.57, 0.092);
      noise(3100, 0.09, 0.52, 0.26);
      noise(1470, 0.128, 0.76, 0.413);
    } else if (guns[name]) {
      noise(6200, 0.128, 0.94);
      noise(320, 0.356, 1.84);
      noise(900, 0.378, 0.28, 0.106);
    } else if (name === 'reload') {
      noise(4700, 0.067, 0.3);
      noise(1900, 0.105, 0.41, 0.16);
    } else if (name === 'glass') {
      noise(11000, 0.137, 0.42);
      noise(7700, 0.438, 0.27, 0.071);
    } else if (name === 'chop') {
      noise(310, 0.24, 1.6);
      noise(3400, 0.104, 0.65);
      noise(6600, 0.12, 0.23, 0.05);
      noise(2900, 0.083, 0.12, 0.127);
    } else if (name === 'snap') {
      noise(1400, 0.24, 0.8);
      noise(4600, 0.14, 0.56, 0.08);
      noise(560, 0.38, 0.62, 0.22);
    } else if (name === 'chip') {
      noise(9200, 0.09, 0.57);
      noise(1710, 0.146, 0.38, 0.031);
      noise(6800, 0.105, 0.19, 0.089);
    } else if (name === 'fists' || name === 'axe') {
      const heavy = name === 'axe';
      noise(710, heavy ? 0.19 : 0.112, heavy ? 0.4 : 0.26);
      noise(heavy ? 2380 : 1630, heavy ? 0.127 : 0.071, 0.24, heavy ? 0.055 : 0.023);
    } else if (name === 'hit') {
      noise(190, 0.125, 1.3);
      noise(740, 0.085, 0.61, 0.007);
    } else noise(1130, 0.279, 0.465);
  }
  return { sound, tick, tracer, strike, clear: () => pool.forEach((a) => (a.obj.visible = false)) };
}

// Sample the currently posed skeleton. Each set of overlapping spheres is
// cached for one simulation tick, so a shotgun burst sees one coherent pose.
function hitVolumes(actor) {
  const root = actor.art?.root;
  const bones = {};
  root?.traverse((o) => {
    if (o.isBone || o.name === 'eye_l') bones[o.name] = o;
  });
  const points = [];
  function chain(from, to, radius, n, head = false) {
    if (!bones[from] || !bones[to]) return;
    for (let i = 0; i <= n; i++)
      points.push({ from: bones[from], to: bones[to], w: n ? i / n : 0, radius, head, center: v() });
  }
  chain('head', 'eye_l', 0.157, 1, true);
  chain('hip', 'neck', 0.228, 4);
  for (const k of ['l', 'r']) {
    chain('chest', k + 'Shldr', 0.144, 2);
    chain(k + 'Shldr', k + 'ForeArm', 0.111, 2);
    chain(k + 'ForeArm', k + 'Hand', 0.098, 2);
    chain(k + 'Hand', k + 'Mid1', 0.081, 1);
    chain(k + 'Thigh', k + 'Shin', 0.126, 3);
    chain(k + 'Shin', k + 'Foot', 0.107, 3);
    chain(k + 'Foot', k + 'Toes', 0.09, 1);
  }
  const end = v();
  let sampled = -1;
  return (frame) => {
    if (sampled === frame) return points;
    sampled = frame;
    // The lightweight fallback rig has no named anatomical joints.
    if (!bones.hip) {
      if (!points.length)
        for (let i = 0; i < 7; i++)
          points.push({ center: v(), radius: i === 0 ? 0.187 : i > 3 ? 0.19 : 0.273, head: i === 0 });
      for (let i = 0; i < points.length; i++)
        points[i].center.set(actor.x, actor.y + 1.628 - i * 0.25 - 0.47 * (actor.fall || 0), actor.z);
    } else {
      root.updateWorldMatrix(true, true);
      for (const a of points)
        a.center
          .setFromMatrixPosition(a.from.matrixWorld)
          .lerp(end.setFromMatrixPosition(a.to.matrixWorld), a.w);
    }
    return points;
  };
}

export function combat(scene, camera, spawns, api) {
  const model = hands(camera),
    makeBot = api.makeBot || bandits(scene),
    fx = effects(scene, camera);
  const bots = spawns.map((s, i) => ({ id: i, art: makeBot(!!s.gun) }));
  const status = { bots, tick, reload, noise, distract, reset, scars: scars(scene, api.ray) };
  const mates = api.mates || [];
  const bodies = [...bots, ...mates, ...(api.people || [])].map((actor) => ({
    actor,
    sample: hitVolumes(actor),
  }));
  bodies.push(...(api.wild?.bodies || []));
  const animateMates = formation(mates, bots, api, api.ground, move, visible, trace, injury, fx);
  let frame = 0;
  const surface = sweptCover(api.ray);
  const ground = api.ground,
    protectedAt = api.safe || (() => false);
  let delay,
    kick,
    pump,
    strike,
    nextHand,
    queued,
    held,
    loadName,
    loadFull,
    grace,
    unsafe,
    exhaust,
    weapon,
    lastX,
    lastZ;
  const eye = v(),
    sight = v(),
    origin = v(),
    dir = v(),
    forward = v();
  function reset() {
    for (const b of bots) {
      const s = spawns[b.id];
      Object.assign(b, {
        ...s,
        gun: !!s.gun,
        hp: s.raid || s.occupied ? 0 : 100,
        pushX: 0,
        pushZ: 0,
        yaw: b.id * 2.3,
        alert: 0,
        fall: s.raid || s.occupied ? 1 : 0,
        windup: 0,
        stun: 0,
        swing: 0,
        path: [],
        replan: 0,
        vision: 0,
        sees: false,
        cool: 1,
        patrol: 0,
        goal: null,
        wait: 0,
      });
      b.art.root.visible = true;
      b.art.pose(b, 0, 0, false, false);
    }
    Object.assign(status, {
      swing: 0,
      hand: 1,
      impact: 0,
      inReach: false,
      reachableActor: null,
      kick: 0,
      loading: 0,
      pump: 0,
      zoom: 0,
      recoil: 0,
      aim: 0,
      hit: 0,
      kill: false,
      danger: 0,
      focus: null,
      blocked: false,
      reloading: 0,
    });
    grace = 3;
    loadFull = 1;
    weapon = loadName = null;
    delay = kick = pump = unsafe = exhaust = 0;
    strike = null;
    nextHand = 1;
    held = queued = false;
    lastX = lastZ = null;
    model.root.visible = false;
    fx.clear();
    status.scars.restore([]);
  }
  function noise(x, z, radius) {
    api.wild?.noise(x, z, radius);
    api.birdNoise?.(x, z, radius);
    for (const b of bots)
      if (b.hp > 0 && Math.hypot(b.x - x, b.z - z) < radius) {
        b.alert = 12;
        b.replan = 0;
        b.goal = { x, z };
        b.wait = 0;
      }
  }
  function distract(x, z, radius) {
    let heard = false;
    for (const b of bots) {
      if (!b.hp || b.sees || b.windup || Math.hypot(b.x - x, b.z - z) > radius) continue;
      b.patrol = 6.4;
      b.alert = 0;
      b.goal = { x, z };
      b.replan = 0;
      b.wait = 0.24;
      b.yaw = Math.atan2(b.x - x, b.z - z);
      heard = true;
    }
    return heard;
  }
  function reload(p) {
    const name = p.weapon;
    if (
      !guns[name] ||
      p.swimming ||
      p.driving ||
      p.transition ||
      p.roll ||
      status.reloading > 0 ||
      p.ammo[name] >= guns[name]
    )
      return false;
    if (p.reserve[name] <= 0) {
      api.tell('Нет патронов в запасе');
      return false;
    }
    loadName = name;
    status.loading = 0;
    status.reloading = loadFull = name === 'shotgun' ? 0.56 : name === 'rifle' ? 1.84 : 1.25;
    fx.sound('reload');
    return true;
  }
  // The reticle lives in camera space. Use it to select a visible target,
  // then trace again from the body. The camera being above a barricade
  // must not let a round travel through it or let a wider angle add range.
  function prepareAim(p, gun, range, aim) {
    forward.copy(sight);
    // Both views use the same shoulder height. A first-person camera can
    // see over a sill while the barrel is still below its lip.
    const side = !gun ? 0 : p.third ? 0.174 : 0.102 * (1 - status.aim);
    origin.set(
      p.x + Math.cos(p.yaw) * side,
      p.y + (gun ? 1.447 : 1.39) - lowerBody(p),
      p.z + Math.sin(p.yaw) * side,
    );
    // A thin door may close between the torso and an offset shoulder.
    // Pull the muzzle inboard before selecting the final direction.
    if (side) {
      const chest = to.set(p.x, origin.y, p.z);
      if (api.ray(chest, obstruction.copy(origin).sub(chest).normalize(), side)) origin.copy(chest);
    }
    // An empty sight line at the shoulder camera's range limit is not
    // a physical target. Reach forward rather than punching sideways.
    if (!gun && aim.near > range + origin.distanceTo(eye) + 0.4) return;
    const toward = eye
      .clone()
      .addScaledVector(sight, Math.min(range + origin.distanceTo(eye), aim.near))
      .sub(origin);
    // Never swivel backwards to reach an object between camera and player.
    // At melee distance prefer a visible pane or enemy under the reticle.
    // Otherwise swing straight ahead, independent of chase camera offset.
    if (toward.dot(sight) > 0.005 && (gun || toward.length() <= range + 0.4)) {
      forward.copy(toward).normalize();
    }
  }
  function injury(a, amount, attacker, impulse, byPlayer) {
    if (!a.hp) return;
    a.hp = Math.max(0, a.hp - Math.round(amount));
    const scale = impulse / Math.max(0.01, distance(a, attacker));
    const yaw = a.art?.root.rotation.y ?? a.yaw ?? 0;
    const side = (attacker.x - a.x) * Math.cos(yaw) - (attacker.z - a.z) * Math.sin(yaw);
    a.hitSide = Math.abs(side) > 0.05 ? Math.sign(side) : status.hand;
    a.pushX = (a.x - attacker.x) * scale;
    a.pushZ = (a.z - attacker.z) * scale;
    if (!a.civilian) return;
    if (a.mate) {
      a.stun = 0.29;
      if (a.binding) a.binding.hp = a.hp;
      if (!a.hp)
        api.tell(
          a.name + (a.binding && a.id !== 93 ? ' · Ранение · Помоги через O' : ' · Тяжёлое ранение'),
          3,
        );
      return;
    }
    a.stun = 0.34;
    a.speed = 0;
    a.yield = null;
    a.alarm = 8;
    if (!a.hp) a.recovery = a.trader ? 22 : 48;
    api.fright?.(a.x, a.z, 15);
    a.threat = { x: attacker.x, z: attacker.z };
    if (byPlayer || distance(a, attacker) < 16)
      api.tell(!a.hp ? a.name + ' · Тяжёлое ранение · E помочь аптечкой' : a.name + ' · Ранение', 1.9);
  }
  const right = v(),
    up = v();
  // Slice the swing into fixed samples, not one ray per render frame.
  // Re-query bodies and scenery as the active window advances. Only the
  // first actual contact transfers force or changes durability.
  function sweep(p, aim, spec, hand, from = 0, until = 1) {
    prepareAim(p, false, reach[p.weapon], aim);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    for (const [u, x, y, scale] of spec.arc) {
      if (u <= from || u > until) continue;
      dir
        .copy(forward)
        .addScaledVector(right, x * hand)
        .addScaledVector(up, y)
        .normalize();
      const result = trace(p, false, reach[p.weapon] * scale, origin, dir, spec.radius);
      if (result.victim || result.cover) {
        if (!result.victim && result.cover.direction) dir.copy(result.cover.direction);
        return result;
      }
    }
    return null;
  }
  function meleeTick(p, dt, fire, aim, spec) {
    if (!strike) {
      if (!fire && !queued) return;
      queued = false;
      if (p.energy < spec.cost || p.tired) {
        if (!exhaust) api.tell('Переведи дух');
        exhaust = 1.6;
        return;
      }
      p.energy -= spec.cost;
      status.hand = p.weapon === 'axe' ? 1 : nextHand;
      nextHand = p.weapon === 'fists' ? -status.hand : 1;
      strike = { phase: 0, spent: false, energy: p.energy };
      status.swing = 1;
      return;
    }
    // A tap late in the recovery queues a single follow-up. Holding fire
    // still repeats and releasing it does not silently queue another hit.
    if (fire && !held && strike.phase > 1 - 0.115 / spec.duration) queued = true;
    const before = strike.phase;
    const u = (strike.phase = Math.min(1, before + dt / spec.duration));
    status.swing = 1 - u;
    if (before < spec.through) {
      // Endurance can't refill during exertion, but running and jumping
      // can still lower it further.
      p.energy = strike.energy = Math.min(p.energy, strike.energy);
    }
    if (before < spec.cue && u >= spec.cue) fx.sound(p.weapon);
    if (!strike.spent && u >= spec.arc[0][0] && before < spec.through) {
      const contact = sweep(p, aim, spec, status.hand, before, u);
      if (contact) {
        strike.spent = true;
        status.impact = 1;
        noise(p.x, p.z, p.weapon === 'axe' ? 14 : 8);
        resolve(p, contact);
      }
    }
    if (u >= 1) strike = null;
  }
  function shoot(p, aim) {
    const name = p.weapon;
    if (!p.ammo[name]) {
      if (!reload(p)) delay = 1.3;
      return;
    }
    delay = cooldown[name];
    p.ammo[name]--;
    if (name === 'shotgun') pump = 0.65;
    kick = 1;
    unsafe = 8;
    noise(p.x, p.z, name === 'shotgun' ? 76 : name === 'rifle' ? 68 : 52);
    fx.sound(name);
    prepareAim(p, true, reach[name], aim);
    resolve(p);
  }
  function resolve(p, contact) {
    const name = p.weapon,
      gun = !!guns[name],
      range = reach[name];
    const buck = name === 'shotgun';
    const count = buck ? 9 : 1;
    const phase = Math.random() * Math.PI * 2;
    // Resolve the whole burst before changing any glass or bot. A second
    // pellet cannot travel through a pane just broken by the first one.
    let wall = null;
    const hits = new Map(),
      glass = new Map();
    for (let i = 0; i < count; i++) {
      if (gun) dir.copy(forward);
      if (buck && i > 0) {
        const a = phase + i * 2.4;
        const spread = (0.068 - 0.028 * status.aim) * Math.sqrt(i / 8);
        dir
          .add(v(Math.cos(a) * spread, Math.sin(a) * spread, 0).applyQuaternion(camera.quaternion))
          .normalize();
      } else if (gun && !buck) {
        const spread = (1 - status.aim) * 0.007;
        dir
          .add(v(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread))
          .normalize();
      }
      const { near, victim, head, cover } = contact || trace(p, true, range);
      const point = origin.clone().addScaledVector(dir, victim ? near : (cover?.distance ?? near));
      if (gun && i % 4 === 0) {
        // Never draw a tracer behind a wall closer than the nominal muzzle.
        const from = origin.clone().addScaledVector(dir, Math.min(near * 0.5, p.third ? 0 : 0.469));
        fx.tracer(from, point, false);
      }
      if (victim || cover?.pane) fx.strike(point, !!victim);
      if (victim) {
        const h = hits.get(victim) || { amount: 0, critical: false };
        const falloff = buck ? clamp(1 - (near - 6) * 0.044, 0.21, 1) : 1;
        h.amount += damage[name] * falloff * (head ? (buck ? 1.32 : 2.5) : 1);
        h.critical ||= head;
        hits.set(victim, h);
      } else if (cover?.pane) glass.set(cover.pane, point);
      else if (cover?.solid) {
        status.scars.hit(point, dir, cover.solid, name);
        if (!wall || point.distanceToSquared(origin) < wall.distanceToSquared(origin)) wall = point;
      }
    }
    if (wall) fx.sound(gun ? 'chip' : name === 'axe' ? 'chop' : 'hit', wall);
    if (hits.size) {
      unsafe = 8;
      status.hit = 0.16;
      status.kill = false;
      fx.sound('hit');
      for (const [victim, h] of hits) {
        if (victim.deer) {
          if (api.wild.hit(victim, h.amount)) status.kill = true;
          continue;
        }
        injury(victim, h.amount, p, buck ? 2.8 : gun ? 0.8 : name === 'axe' ? 3.25 : 1.95, true);
        if (victim.civilian) continue;
        victim.stun = gun && !buck ? 0.105 : name === 'axe' ? 0.37 : 0.27;
        if (!gun || h.critical || buck) victim.windup = 0;
        victim.alert = 14;
        victim.goal = { x: p.x, z: p.z };
        if (!victim.hp) {
          status.kill = true;
          victim.windup = 0;
          api.drop(victim.x, victim.y, victim.z, victim.gun ? 'pistol' : 'axe');
        }
      }
    }
    for (const [pane, point] of glass) {
      api.breakPane(pane);
      noise(point.x, point.z, 28);
      fx.sound('glass', point);
    }
    if (name === 'axe' && (wall || hits.size || glass.size)) {
      const wear = wall ? 8 : hits.size ? 4 : 3;
      p.durability = Math.max(0, (p.durability ?? 100) - wear);
      if (!p.durability) {
        p.owned = p.owned.filter((item) => item !== 'axe');
        p.weapon = 'fists';
        fx.sound('snap');
        api.tell('Топор сломался. Новый можно найти в домах или купить на рынке.');
      }
    }
  }

  const to = v(),
    obstruction = v(),
    anchor = v();
  function trace(p, gun, range, start = origin, direction = dir, pad = gun ? 0 : melee.axe.radius) {
    const cover = surface(start, direction, range, pad);
    let near = cover ? Math.max(0, cover.distance - pad) : range,
      victim = null,
      head = false;
    for (const { actor: b, sample } of bodies) {
      if (b === p || b.art?.root.visible === false || (!b.hp && !b.civilian)) continue;
      // Broad phase includes running limbs and the camera's lateral offset.
      to.set(b.x, b.y + 0.94, b.z).sub(start);
      const depth = direction.dot(to);
      if (depth < -1.6 || depth > near + 1.6 || to.lengthSq() - depth * depth > 2.56) continue;
      for (const part of sample(frame)) {
        const radius = part.radius + pad;
        to.copy(part.center).sub(start);
        const d = direction.dot(to),
          missSq = to.lengthSq() - d * d;
        if (d < 0 || missSq > radius * radius) continue;
        const entry = Math.max(0.001, d - Math.sqrt(Math.max(0, radius * radius - missSq)));
        if (entry >= near) continue;
        // Require a clear path to the anatomical centre of this volume.
        // A sphere can overlap thin cover even when the actor is concealed.
        if (api.ray(start, obstruction.copy(to).normalize(), to.length() - 0.0001)) continue;
        // Arms and tools may be animated past a door. A hand sticking out
        // through a closed door is not an exposed target. Looking along
        // the limb still allows a real hand through an open window.
        anchor.set(b.x, b.y + (b.y < -0.2 ? 1.04 : 1.32), b.z);
        obstruction.copy(part.center).sub(anchor);
        const span = obstruction.length();
        if (span > 0.001 && api.ray(anchor, obstruction.multiplyScalar(1 / span), span - 0.0001)) continue;
        near = entry;
        victim = b;
        head = part.head && gun;
      }
    }
    return { near, victim, head, cover };
  }
  // Check from the chest to the muzzle as well as along the visible tracer.
  // A pistol held over a counter can fire, but not through a wall or a body.
  function intercept(b, from, end, gun) {
    const ray = end.clone().sub(from),
      len = ray.length();
    if (len < 0.001) return false;
    const hit = trace(b, gun, len, from, ray.normalize());
    if (!hit.cover && !hit.victim) return false;
    end
      .copy(from)
      .addScaledVector(
        hit.victim ? ray : hit.cover.direction || ray,
        hit.victim ? hit.near : hit.cover.distance,
      );
    if (hit.victim?.civilian) injury(hit.victim, gun ? 16 : 12, b, 1.3, false);
    fx.strike(end, !!hit.victim);
    return true;
  }
  function visible(b, target) {
    const eye = v(b.x, b.y + (b.y < -0.2 ? 1.14 : 1.574), b.z),
      ray = target.clone().sub(eye),
      length = ray.length();
    return length < 0.05 || !api.ray(eye, ray.normalize(), length - 0.036);
  }
  function move(b, goal, speed, dt, t) {
    if (!goal || distance(b, goal) < 0.27) return false;
    b.replan -= dt;
    if (b.replan <= 0) {
      b.replan = 1.13 + 0.105 * (b.id % 4);
      const d = distance(b, goal);
      let clear = true;
      for (let i = 0.34; i < d; i += 0.4) {
        if (ground(b.x + ((goal.x - b.x) * i) / d, b.z + ((goal.z - b.z) * i) / d) == null) {
          clear = false;
          break;
        }
      }
      b.path = clear ? [] : route(b, goal, ground);
    }
    while (b.path.length && distance(b, b.path.at(-1)) < 0.285) b.path.pop();
    const next = b.path.at(-1) || goal;
    const step = Math.min(speed * dt, distance(b, next));
    const dx = next.x - b.x,
      dz = next.z - b.z;
    let ax = dx / Math.hypot(dx, dz),
      az = dz / Math.hypot(dx, dz);
    for (const other of bots) {
      if (other === b || !other.hp) continue;
      const r = distance(b, other);
      if (r < 0.85 && r > 0.001) {
        ax += ((b.x - other.x) * 2 * (0.85 - r)) / r;
        az += ((b.z - other.z) * 2 * (0.85 - r)) / r;
      }
    }
    const n = Math.max(1, Math.hypot(ax, az)),
      x = b.x + (step * ax) / n,
      z = b.z + (step * az) / n;
    const y = ground(x, z);
    if (y == null) {
      // Slide along the edge instead of repeatedly approaching the same corner.
      b.replan = Math.min(b.replan, 0.29);
      if (ground(b.x, z) != null && Math.abs(b.z - z) > 0.0001) b.z = z;
      else if (ground(x, b.z) != null && Math.abs(b.x - x) > 0.0001) b.x = x;
      else return false;
    } else {
      b.x = x;
      b.z = z;
    }
    b.y += ((y ?? ground(b.x, b.z)) - b.y) * (1 - Math.exp(-dt * 13));
    b.yaw = Math.atan2(-ax, -az);
    return true;
  }
  function enemy(b, t, dt, p, safe, target) {
    const d = distance(b, p);
    const root = b.art.root;
    if (!b.windup && !b.swing) b.committed = null;
    if (!b.hp) {
      b.fall += dt;
      b.swing = 0;
      if (b.fall > 0.75) {
        root.visible = false;
        return;
      }
      b.art.pose(b, t, dt, false, false);
      return;
    }
    root.visible = d < 100;
    // Distant patrols sleep instead of routing through unseen scenery.
    if (d > 126 && !b.alert && !b.windup) return;
    for (const key of ['cool', 'stun', 'swing', 'alert', 'vision', 'wait', 'patrol'])
      b[key] = Math.max(0, b[key] - dt);
    if (Math.abs(b.pushX) + Math.abs(b.pushZ) > 0.01) knockback(b, ground, dt);
    const swim = ground(b.x, b.z) < -0.2;
    if (swim) b.y += (height(b.x, b.z, t) * 0.59 - 0.91 - b.y) * (1 - Math.exp(-dt * 12));
    if (b.vision <= 0) {
      b.vision = 0.185 + 0.021 * (b.id % 4);
      b.sees =
        !safe &&
        (b.guard
          ? detects(b, p, d, api.dark?.(), api.rain?.())
          : d < (b.alert ? 46 : (b.gun ? 26 : 21) * (1 - 0.5 * (p.duck || 0) - 0.18 * (p.low || 0)))) &&
        visible(b, target);
      if (b.sees) {
        if (!b.alert) b.replan = 0;
        b.alert = 11;
        if (b.guard) report(b, bots, p, t);
        b.goal = b.guard ? approach(b, p, d, ground) : { x: p.x, z: p.z };
        b.wait = 0;
      }
    }
    const alert = b.alert > 0;
    if (!alert && b.patrol <= 0) {
      const spawn = b.raidGoal || spawns[b.id];
      b.patrol = 4 + Math.random() * 5;
      b.wait = 0.55 + Math.random() * 1.3;
      b.goal = null;
      b.replan = 0;
      for (let i = 0; i < 7; i++) {
        const x = spawn.x + Math.random() * 13 - 6.5,
          z = spawn.z + Math.random() * 13 - 6.5;
        const y = ground(x, z);
        if (y != null && spawn.y < -0.2 === y < -0.2) {
          b.goal = { x, z };
          break;
        }
      }
    }
    const gun = b.gun && !swim;
    const canAttack =
      !safe && alert && b.sees && d < (gun ? 22 : 1.71) && (gun || Math.abs(target.y - b.y - 1.5) < 1.45);
    let moving = false;
    if (canAttack && !b.stun && !b.cool && b.windup <= 0 && grace <= 0) {
      b.windup = gun ? 0.93 : 0.54;
      b.committed = null;
    }
    if (b.windup > 0) {
      // A shoulder already turning into a chop cannot track a lateral
      // dodge. A shooter can keep tracking a little longer. Time the
      // commitment against the final part of the wind-up, even at 12fps.
      if (!b.committed && b.windup - dt <= (gun ? 0.17 : 0.28)) b.committed = target.clone();
      b.windup = Math.max(0, b.windup - dt);
      if (!b.windup) {
        b.cool = gun ? 2.09 : 1.56;
        if (canAttack && visible(b, target)) {
          b.swing = 0.39;
          let hit = true;
          const chest = v(b.x, b.y + 1.39, b.z);
          if (gun) {
            const from = b.art.muzzle.getWorldPosition(v());
            const point = b.committed.clone();
            hit = Math.random() < clamp(1 - d * 0.022 - (p.driving ? 0.21 : 0), 0.47, 0.94);
            if (!hit) point.x += Math.random() < 0.5 ? 1.4 : -1.4;
            // Compare perpendicular distance to the committed line so
            // stepping straight toward the shooter is still dangerous.
            const line = point.clone().sub(from).normalize();
            const displacement = target.clone().sub(from);
            const along = displacement.dot(line);
            displacement.addScaledVector(line, -along);
            if (
              along <= 0 ||
              Math.hypot(displacement.x, displacement.z) > 0.32 ||
              Math.abs(displacement.y) > 0.54 - 0.31 * (p.low || 0)
            )
              hit = false;
            if (hit) {
              // A retreating player may now stand behind a barrier past
              // the old aim point. Trace the entire committed shot.
              point.copy(from).addScaledVector(line, along);
              const gap = displacement.length();
              if (gap > 0.0001 && api.ray(point, displacement.normalize(), gap)) hit = false;
            }
            if (intercept(b, chest, from, true)) {
              hit = false;
              fx.tracer(chest, from, true);
            } else {
              if (intercept(b, from, point, true)) hit = false;
              fx.tracer(from, point, true);
            }
            fx.sound('pistol', from);
          } else {
            const locked = b.committed.clone().sub(chest).setY(0).normalize();
            const bearing = target.clone().sub(chest).setY(0).normalize();
            hit =
              locked.dot(bearing) > 0.83 &&
              chest.distanceTo(target) <= reach.axe + 0.16 &&
              !intercept(b, chest, target.clone(), false);
            fx.sound('axe', v(b.x, b.y + 1, b.z));
          }
          if (hit) {
            if (p.mate) injury(p, gun ? 12 : 15, b, 0.42, false);
            else api.hurt(gun ? 7 : 10, b);
          }
        }
      }
    }
    if (!b.stun && !b.wait && !b.windup && (!canAttack || d > (gun ? 14 : 1.2))) {
      moving = move(b, b.goal, swim ? 1.94 : alert ? 3.28 : 1.08, dt, t);
    }
    // Keep a gap between the player and pursuing bodies, even when the
    // player backs into a group. Never push enemies over a ledge.
    if (!p.driving && !p.transition && Math.abs(b.y - p.y) < 1.2) {
      const contact = bodyContact(p, b);
      const gap = distance(b, contact);
      if (gap < 0.69) {
        const nx = gap > 0.0001 ? (b.x - contact.x) / gap : Math.cos(p.yaw);
        const nz = gap > 0.0001 ? (b.z - contact.z) / gap : Math.sin(p.yaw);
        const x = b.x + nx * (0.69 - gap),
          z = b.z + nz * (0.69 - gap);
        const floor = ground(x, z);
        if (floor != null && Math.abs(floor - b.y) < 0.48) {
          b.x = x;
          b.z = z;
        }
      }
    }
    if (canAttack || b.windup) {
      const facing = (b.windup || b.swing) && b.committed ? b.committed : p;
      b.yaw = Math.atan2(b.x - facing.x, b.z - facing.z);
    }
    if (alert && d < 42 && !safe) status.danger++;
    if (root.visible) {
      if (d < 36 || alert || b.stun || !b.poseTime || t - b.poseTime > 1 / 19) {
        b.art.pose(b, t, b.poseTime ? Math.min(0.12, t - b.poseTime) : dt, moving, swim, p);
        b.poseTime = t;
      } else root.position.set(b.x, b.y, b.z);
    }
  }
  function tick(t, dt, p, fire, aim, boom = Infinity) {
    fx.tick(dt);
    delay = Math.max(0, delay - dt);
    kick *= Math.exp(-dt * 15);
    status.impact = Math.max(0, status.impact - dt / (weapon === 'axe' ? 0.215 : 0.14));
    grace = Math.max(0, grace - dt);
    unsafe = Math.max(0, unsafe - dt);
    exhaust = Math.max(0, exhaust - dt);
    status.hit = Math.max(0, status.hit - dt);
    if (weapon !== p.weapon || p.driving) {
      weapon = p.weapon;
      if (loadName !== weapon || p.driving) {
        status.reloading = 0;
        loadName = null;
      }
      kick = status.swing = status.impact = pump = 0;
      strike = null;
      queued = false;
      nextHand = 1;
    }
    pump = Math.max(0, pump - dt);
    status.zoom = zoom[weapon] || 0;
    if (p.swimming || p.driving || p.transition || p.roll) status.reloading = 0;
    if (loadName === 'shotgun' && fire && p.ammo.shotgun > 0) status.reloading = 0;
    if (status.reloading > 0) {
      status.reloading = Math.max(0, status.reloading - dt);
      if (!status.reloading) {
        const n = Math.min(
          loadName === 'shotgun' ? 1 : Infinity,
          p.reserve[loadName],
          guns[loadName] - p.ammo[loadName],
        );
        p.reserve[loadName] -= n;
        p.ammo[loadName] += n;
        fx.sound('reload');
        if (loadName === 'shotgun' && !fire && p.ammo.shotgun < 6 && p.reserve.shotgun > 0)
          status.reloading = loadFull;
      }
    }
    camera.getWorldPosition(eye);
    camera.getWorldDirection(sight);
    const ready =
      (!crawling(p) || (p.prone && p.low > 0.97 && guns[weapon] && Math.cos(p.yaw - p.crawlYaw) > 0.94)) &&
      !status.fishing &&
      !p.swimming &&
      !p.driving &&
      !status.reloading &&
      !p.transition &&
      !p.roll &&
      p.hp > 0;
    status.aim += ((ready && aim && guns[weapon] ? 1 : 0) - status.aim) * (1 - Math.exp(-dt * 16));
    if (p.roll) status.aim = 0;
    frame++;
    const focus = trace(p, true, 110, eye, sight);
    status.focus = focus.victim;
    status.blocked = false;
    if (focus.victim) {
      prepareAim(p, !!guns[weapon], 110, focus);
      status.blocked = trace(p, true, 110, origin, forward).victim !== focus.victim;
    }
    status.inReach = false;
    status.reachableActor = null;
    if (!ready) {
      strike = null;
      queued = false;
      status.swing = status.impact = 0;
    } else if (melee[weapon]) {
      const spec = melee[weapon];
      const contact = sweep(p, focus, spec, strike ? status.hand : weapon === 'axe' ? 1 : nextHand);
      status.inReach = !!contact;
      status.reachableActor = contact?.victim || null;
      if (focus.victim && contact?.cover && !contact.victim) status.blocked = true;
      if (!delay) meleeTick(p, dt, fire, focus, spec);
    } else if (fire && !delay) shoot(p, focus);
    held = fire;
    status.scars.tick(dt);
    const speed = lastX == null ? 0 : Math.hypot(p.x - lastX, p.z - lastZ) / Math.max(dt, 0.001);
    lastX = p.x;
    lastZ = p.z;
    status.recoil = kick * (weapon === 'shotgun' ? 1 : weapon === 'pistol' ? 0.68 : 0.45);
    status.kick = kick;
    status.pump = pump;
    status.loading = status.reloading > 0 ? 1 - status.reloading / loadFull : 0;
    if (
      status.fishing ||
      (crawling(p) && !guns[weapon]) ||
      (p.third && boom > 0.75) ||
      p.roll ||
      p.transition
    )
      model.root.visible = false;
    else
      model.animate(
        p,
        t,
        dt,
        speed,
        kick,
        status.swing,
        status.aim,
        status.reloading / loadFull,
        pump,
        status.hand,
        status.impact,
      );
    if (p.landingGrace > 0) p.firstApproachDone = true;
    const landing =
      unsafe <= 0 &&
      p.stage === 0 &&
      distance(p, docks[1]) < 38 &&
      (p.driving ? !p.firstApproachDone : p.landingGrace > 0);
    const safe = unsafe <= 0 && (landing || protectedAt(p.x, p.z));
    status.danger = 0;
    const target = p.swimming
      ? v(p.x, p.y + 1.1, p.z)
      : p.driving
        ? v(p.x, p.y + 1.58, p.z)
        : p.third
          ? v(p.x, p.y + 1.404 - lowerBody(p), p.z)
          : eye.clone().add(v(0, -0.18, 0));
    if (p.roll) target.set(p.x, p.y + 1.404 - 0.704 * Math.sin(Math.PI * p.roll.u), p.z);
    animateMates(p, t, dt);
    for (const b of bots) {
      // A boat motor can raise an alert between ticks. During arrival,
      // release that pursuit as well as suppressing direct line of sight.
      if (landing && (b.alert || b.windup || b.sees)) {
        b.alert = b.windup = b.vision = 0;
        b.sees = false;
        b.goal = null;
        b.path.length = 0;
      }
      const ally = mates.find(
        (a) =>
          a.hp > 0 &&
          a.binding &&
          a.art.root.visible &&
          b.hp &&
          distance(a, b) < Math.min(distance(p, b), b.gun ? 22 : 8) &&
          visible(b, v(a.x, a.y + 1.33, a.z)),
      );
      if (ally) enemy(b, t, dt, ally, false, v(ally.x, ally.y + 1.33, ally.z));
      else enemy(b, t, dt, p, safe, target);
    }
  }
  reset();
  return status;
}
