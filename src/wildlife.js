import { deer, hoofShadows } from './deer.js';
import { fishing } from './fishing.js';
import { onRoad } from './geography.js';
import { clamp, course, delta, distance } from './route.js';
import { v } from './model.js';

// Save order is stable. The first group browses across the verge from
// the northbound shoulder, in sight of the market road.
const ranges = [
  [11, 135, true],
  [17, 142],
  [-13, 155],
  [-147, 124, true],
  [-158, 127],
  [97, 169],
  [108, 178, true],
  [-322, 132],
  [-328, 142, true],
  [-456, 235],
  [-466, 242],
  [367, 130],
  [356, 127, true],
  [447, 287],
  [421, 316, true],
  [-34, 281, true],
  [-53, 285],
  [48, 308],
  [-392, 338],
  [-386, 344, true],
  [-356, 530],
  [-366, 538],
  [-41, 467],
  [-34, 481, true],
  [40, 563],
  [49, 568],
  [339, 479, true],
  [348, 485],
  [228, 592],
  [239, 590, true],
  [-184, 608],
  [-171, 605, true],
];
const flat = () => 1.25;
const food = (a) => (a.stag ? 3 : 2);
const maxHealth = (a) => (a.stag ? 68 : 54);
const quiet = (p) => p.grounded && !p.driving && !p.swimming && !p.transition && !p.roll && p.hp > 0;

export function wildlife(scene, p, geo, { tell, save }) {
  const line = fishing(scene, p, geo, { tell, save });
  const surface = geo.relief ?? flat;
  const bodies = ranges.map(([x, z, stag = false], id) => {
    const art = deer(scene, stag, stag ? 1.025 : 0.874 + (id % 4) * 0.024, surface);
    const actor = {
      deer: true,
      stag,
      id,
      art,
      home: { x, z },
      name: art.root.name,
      get x() {
        return this.state.x;
      },
      get y() {
        return this.state.y;
      },
      get z() {
        return this.state.z;
      },
      get hp() {
        return this.state.hp;
      },
    };
    return { actor, sample: art.sample };
  });
  const shadows = hoofShadows(scene, bodies, surface);
  function dry(x, z) {
    const level = surface(x, z);
    return z > 116 && geo.floor(x, z, level + 0.01, 0) === level && geo.clear(x, level, z, 0.65);
  }
  // Probe the nose and rump as well as the feet. This uses the live
  // collision index, including a shelter placed after a herd spawned.
  function fits(x, z, yaw) {
    const dx = Math.sin(yaw) * 0.78,
      dz = -Math.cos(yaw) * 0.78;
    return dry(x, z) && dry(x + dx, z + dz) && dry(x - dx * 0.72, z - dz * 0.72);
  }
  function spawn(a) {
    const { home, id } = a;
    const yaw = id % 2 ? 1.27 : -1.31;
    let x = home.x,
      z = home.z;
    for (let k = 0; k < 56; k++) {
      const r = Math.sqrt(k) * 1.31;
      x = home.x + r * Math.sin(2.4 * k);
      z = home.z + r * Math.cos(2.4 * k);
      if (z > 120 && !onRoad(x, z, 7) && fits(x, z, yaw)) {
        return {
          id,
          x,
          y: surface(x, z),
          z,
          yaw,
          goal: yaw,
          hp: maxHealth(a),
          speed: 0,
          phase: (id % 7) / 7,
          alarm: 0,
          walk: false,
          change: 4.4 + (id % 5),
          graze: id % 2,
          fall: 0,
          taken: false,
          respawn: 0,
        };
      }
    }
    // No exposed surface in this region. Retry later without rendering a
    // carcass in the water or inside a player-built shelter.
    return { id, x, y: surface(x, z), z, hp: 0, taken: true, respawn: 30 };
  }
  function reset() {
    const data = (p.wildlife ||= {});
    const previous = data.animals;
    data.animals = bodies.map(({ actor: a }, i) => {
      const prior = previous?.[i];
      a.state = prior && (prior.taken || dry(prior.x, prior.z)) ? prior : spawn(a);
      a.state.y = surface(a.x, a.z);
      a.art.root.visible = false;
      return a.state;
    });
    line.reset();
    tick(0, 0);
  }
  function fright(a, x, z, length) {
    const d = a.state;
    d.alarm = Math.max(length, d.alarm);
    d.goal = Math.atan2(d.x - x, z - d.z) + 0.18 * Math.sin(d.id * 2.4);
    d.walk = false;
    d.change = 1.8;
  }
  function noise(x, z, radius) {
    for (const { actor: a } of bodies) {
      if (a.hp && (a.x - x) ** 2 + (a.z - z) ** 2 < radius * radius)
        fright(a, x, z, radius >= 30 ? 5.2 : 3.1);
    }
  }
  function hit(a, amount) {
    if (!a.hp || amount <= 0) return false;
    a.state.hp = Math.max(0, a.hp - amount);
    fright(a, p.x, p.z, 6);
    if (a.hp) return false;
    a.state.speed = 0;
    tell(a.name + ' · Подойди и нажми E, чтобы забрать мясо', 3.8);
    return true;
  }
  function advance(a, dt, gap) {
    const d = a.state;
    const sneaking = p.crouch || p.duck > 0.48;
    const warning = p.driving ? 23 : sneaking ? 4.6 : p.speed > 5 ? 19 : 10;
    if (gap < warning && d.alarm < 1.6) fright(a, p.x, p.z, 4.1);
    const fleeing = d.alarm > 0;
    d.alarm = Math.max(0, d.alarm - dt);
    if (!fleeing && (d.change -= dt) <= 0) {
      d.walk = !d.walk;
      d.change = d.walk ? 2 + 3.8 * Math.random() : 3.5 + 5.8 * Math.random();
      if (d.walk) {
        const far = distance(a, a.home) > 12;
        d.goal = far ? course(a, a.home) : delta(d.yaw + Math.random() * 2.8 - 1.4);
        if (far) d.change += 6;
      }
    }
    // A stationary, quiet observer can see the stag notice them before
    // reaching flight distance. Never turn the head more than anatomy allows.
    const listening = !fleeing && gap < warning * 1.9 && !d.walk;
    d.listen = (d.listen || 0) + (Number(listening) - (d.listen || 0)) * (1 - Math.exp(-dt * 5.2));
    const look = listening ? clamp(delta(course(a, p) - d.yaw), -1.28, 1.28) : 0;
    d.gaze = (d.gaze || 0) + (look - (d.gaze || 0)) * (1 - Math.exp(-dt * 4.7));
    const moving = fleeing || d.walk;
    const feed = !moving && gap > 1.7 * warning && d.change > 1.4;
    d.graze += (Number(feed) - d.graze) * (1 - Math.exp(-dt * (feed ? 1.2 : fleeing ? 13 : 3.6)));
    const target = fleeing ? (a.hp < maxHealth(a) ? 6.9 : 8.8) : d.walk ? 0.96 : 0;
    d.speed += clamp(target - d.speed, -8 * dt, (fleeing ? 13 : 1.8) * dt);
    if (d.speed < 0.001) return;
    const steer = (fleeing ? 5.6 : 1.55) * dt;
    const turning = delta(d.goal - d.yaw);
    let yaw = delta(d.yaw + clamp(turning, -steer, steer));
    // Match the distance advanced along the incline to the hoof cycle.
    const rise = surface(d.x + Math.sin(yaw) * 0.65, d.z - Math.cos(yaw) * 0.65) - d.y;
    const step = (dt * d.speed * 0.65) / Math.hypot(0.65, rise);
    // A sprint can end on the road. Let the animal return to the verge.
    const avoidRoad = !fleeing && !onRoad(d.x, d.z, 6);
    const possible = (angle, amount) => {
      const x = d.x + Math.sin(angle) * amount,
        z = d.z - Math.cos(angle) * amount;
      if (!fits(x, z, angle) || (avoidRoad && onRoad(x, z, 6))) return false;
      return !bodies.some(({ actor: b }) => b !== a && b.hp && (b.x - x) ** 2 + (b.z - z) ** 2 < 1.27);
    };
    if (!possible(yaw, step)) {
      // Look past a trunk or the edge of a bank, then turn in place until
      // the way is clear. The next movement still checks the entire body.
      const sign = a.id % 2 ? 1 : -1;
      for (const angle of [0.58, -0.58, 1.17, -1.17, 1.65, -1.65, 2.58, -2.58, Math.PI]) {
        const test = d.yaw + sign * angle;
        if (possible(test, Math.max(step, 0.54))) {
          d.goal = delta(test);
          yaw = delta(d.yaw + Math.sign(angle) * sign * steer);
          break;
        }
      }
      if (fits(d.x, d.z, yaw)) d.yaw = yaw;
      d.speed *= Math.exp(-5 * dt);
      return;
    }
    d.yaw = yaw;
    d.x += Math.sin(yaw) * step;
    d.z -= Math.cos(yaw) * step;
    d.y = surface(d.x, d.z);
  }
  function tick(t, dt) {
    line.tick(t, dt);
    for (const { actor: a } of bodies) {
      const d = a.state;
      const gap = distance(p, a);
      if (d.taken) {
        d.respawn = Math.max(0, d.respawn - dt);
        if (!d.respawn && distance(p, a.home) > 55) Object.assign(d, spawn(a));
        a.art.root.visible = false;
        continue;
      }
      a.art.root.visible = gap <= 138;
      if (!a.hp) d.fall = Math.min(1, d.fall + dt * 1.83);
      if (!a.art.root.visible) continue;
      if (a.hp) {
        // Keep even the fastest flight shorter than a collider diameter.
        const steps = Math.ceil(dt / 0.044);
        for (let i = 0; i < steps; i++) advance(a, dt / steps, gap);
      }
      a.art.pose(d, t, dt);
    }
    shadows(p);
  }
  const eye = v(),
    toward = v();
  function canTake(a) {
    if (
      a.hp ||
      a.state.taken ||
      a.state.fall < 1 ||
      !quiet(p) ||
      Math.abs(p.y - a.y) > 0.85 ||
      distance(a, p) > 2.3
    )
      return false;
    eye.set(p.x, p.y + 1.19, p.z);
    toward.set(a.x, a.y + 0.23, a.z).sub(eye);
    const gap = toward.length();
    return !geo.ray(eye, toward.normalize(), gap);
  }
  function interact() {
    if (line.active) return line.interact();
    if (!quiet(p)) return;
    const carcass = bodies.find(({ actor }) => canTake(actor))?.actor;
    if (!carcass) return line.interact();
    return [
      'Разделать · Мясо ×' + food(carcass),
      () => {
        if (!canTake(carcass)) return;
        carcass.state.taken = true;
        carcass.state.respawn = 240;
        carcass.art.root.visible = false;
        p.food.meat += food(carcass);
        tell('Сырое мясо ×' + food(carcass) + ' · Приготовь на огне');
        save();
      },
    ];
  }
  reset();
  return {
    bodies,
    reset,
    tick,
    hit,
    noise,
    interact,
    get fishing() {
      return line.active;
    },
  };
}
