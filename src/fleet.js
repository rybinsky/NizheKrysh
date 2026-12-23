import { worldLimit } from './bounds.js';
import { cutter } from './boat.js';
import { moorSkiff } from './skiffs.js';
import { surface } from './textures.js';
import { Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { basic, cyl, ball, group, batch, rod } from './model.js';
import { dynamics, floatHull, massRatio } from './hydrodynamics.js';
import { steer, distance, course, delta, clamp } from './route.js';
import { plotRoute } from './navigation.js';
import { chaseState, follow } from './camera.js';
import { raft, filters, contract, beacon, count } from './dispatch.js';
import { docks } from './expedition.js';
// All freight shares a single draw call. Cases are stowed in order, so a
// change in inventory only changes the number of visible instances.
function deckCases() {
  const shell = 0x42655d,
    trim = 0x202929,
    strap = 0xffbd20,
    buckle = 0xc8cdba;
  const parts = [
    [shell, 0, 0.26, 0, 0.44, 0.5, 0.54],
    [trim, 0, 0.038, 0, 0.456, 0.076, 0.552],
    [trim, 0, 0.479, 0, 0.456, 0.042, 0.552],
    [shell, 0, 0.532, 0, 0.452, 0.076, 0.55],
    [trim, 0, 0.584, 0, 0.065, 0.042, 0.221],
    [buckle, 0, 0.416, 0.277, 0.108, 0.056, 0.022],
  ];
  for (const sign of [-1, 1]) {
    const x = sign * 0.132;
    parts.push(
      [strap, x, 0.287, 0, 0.059, 0.582, 0.566],
      [trim, x, 0.297, 0.289, 0.082, 0.101, 0.023],
      [buckle, x, 0.302, 0.303, 0.06, 0.062, 0.02],
    );
  }
  const cases = new InstancedMesh(
    new RoundedBoxGeometry(1, 1, 1, 1, 0.045),
    new MeshStandardMaterial({ roughness: 0.69 }),
    2 * parts.length,
  );
  cases.name = 'Freight';
  cases.castShadow = cases.receiveShadow = true;
  let i = 0;
  const matrix = new Matrix4();
  for (const x of [-0.245, 0.245])
    for (const [color, dx, y, z, w, h, d] of parts) {
      cases.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x + dx, y, z));
      cases.setColorAt(i++, new Color(color));
    }
  cases.computeBoundingSphere();
  return cases;
}
// Supplemental foam fenders fit the gaps between the existing tyre bumpers.
function fenderKit(b) {
  const g = group(b.mesh);
  g.name = 'Fenders';
  const rubber = 0x253239,
    rope = 0xd7ceaf,
    band = 0xe59939;
  const small = b.scale < 1;
  const r = small ? 0.094 : 0.165,
    h = small ? 0.22 : 0.42;
  const y = small ? 0.256 : 0.59;
  for (const sign of [-1, 1])
    for (const z of small ? [-0.5, 1.08] : [-1.57, 0.22]) {
      const x = sign * (small ? 0.918 : z < 0 ? 1.765 : 1.852);
      cyl(g, rubber, x, y, z, r, h);
      for (const d of [-1, 1]) {
        ball(g, rubber, x, y + (d * h) / 2, z, r, r * 0.65, r);
        cyl(g, band, x, y + d * h * 0.32, z, r * 1.025, h * 0.118);
      }
      rod(g, rope, [x, y + h / 2, z], [x - sign * r, small ? 0.55 : 1.14, z], r * 0.12);
    }
  batch(g);
  return g;
}
export function fleet(scene, blocks, geo, tell, impact = () => {}, outposts = []) {
  const materials = { wood: surface(3), tar: surface(2, 0x454649), bar: surface(2), warm: basic(0xffd88d) };
  const boats = [
    [5, 42, 0],
    [-4, 43, 0],
    [-48, 18, Math.PI],
    [29, -43, Math.PI],
    [56, 18, 1.2],
    [-68, -40, -0.6],
  ].map(([x, z, yaw], i) => {
    const scale = i ? 0.55 : 1;
    return {
      x,
      z,
      yaw,
      scale,
      openWater: true,
      speed: 0,
      ...dynamics(),
      mesh: i ? moorSkiff(scene, x, z, i % 2 ? 1 : -1, materials, true, i) : cutter(scene),
      model: i,
      name: ['Каскад 07', 'Клёв 12', 'Маяк 31', 'Дозор 04', 'Стриж 26', 'Пульс 09'][i],
    };
  });
  const chase = chaseState();
  let active = null,
    path = [],
    view = 0,
    tilt = 0,
    zoom = 1,
    contacts = [];
  let captain,
    freightMesh,
    assist = 0;
  function equip(b, p) {
    b.freight = clamp(p.freight || 0, 0, 2);
    b.engine = !!p.engine || (b.model === 2 && !!b.freight);
    b.armor = !!p.armor || b.model === 3;
    if (b.freight) {
      freightMesh ??= deckCases();
      if (freightMesh.parent !== b.mesh) {
        b.mesh.add(freightMesh);
        if (b.scale < 1) freightMesh.position.set(0, 0.195, -0.62);
        else freightMesh.position.set(0, 0.71, 3.167);
      }
      freightMesh.count = (freightMesh.instanceMatrix.count / 2) * b.freight;
    } else freightMesh?.removeFromParent();
    if (b.armor) b.fenders ??= fenderKit(b);
    if (b.fenders) b.fenders.visible = b.armor;
  }
  function board(b, p) {
    equip(b, p);
    captain = p;
    active = b;
    path = [];
    p.driving = true;
    p.crouch = false;
    p.takeoff = p.landTime = p.landPower = p.duck = 0;
    p.swimming = false;
    p.transition = null;
    view = tilt = 0;
    zoom = 1;
    chase.angle = null;
    chase.deck = false;
    contacts = [...blocks];
    for (const o of boats)
      if (o !== b)
        for (const offset of [-2.4, 0, 2.4]) {
          contacts.push({
            x: o.x + Math.sin(o.yaw) * offset * o.scale,
            z: o.z - Math.cos(o.yaw) * offset * o.scale,
            w: 3 * o.scale,
            d: 3 * o.scale,
            radius: 1.52 * o.scale,
          });
        }
    tell('F  ·  Курс на цель     /     W  ·  Газ     /     E  ·  Действие', 4);
  }
  function landing() {
    if (!active || Math.abs(active.speed) > 1.85) return;
    const pier = piers.find((d) => Math.abs(active.x - d.x) < 7.2 && Math.abs(active.z - d.z) < 10.1);
    if (pier) {
      const x = clamp(active.x, pier.x - 1.9, pier.x + 1.9);
      const reach = Math.abs(active.x - pier.x) < 1 ? 4.89 : 4.4;
      const z = clamp(active.z, pier.z - reach, pier.z + reach);
      const dx = x - active.x,
        dz = z - active.z,
        d = Math.hypot(dx, dz);
      const c = Math.cos(active.yaw),
        s = Math.sin(active.yaw);
      if (
        d > 0.001 &&
        d < 4.79 &&
        Math.abs(dx * c + dz * s) < active.scale * 1.8 + 2.45 &&
        Math.abs(-dx * s + dz * c) < active.scale * 3.6 + 1.65 &&
        geo.clear(x, 0.7, z) &&
        !geo.ray({ x: active.x, y: 1.58, z: active.z }, { x: dx / d, y: 0, z: dz / d }, d)
      )
        return { x, y: 0.7, z };
    }
    let best = null,
      r = 4.79;
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        dx = Math.cos(a),
        dz = Math.sin(a);
      for (let d = 1.95 * active.scale + 0.38; d <= 4.79; d += 0.36) {
        if (d >= r) break;
        // Only exit where the same vessel is reachable from the landing point.
        if (
          Math.abs(Math.cos(a - active.yaw) * d) >= active.scale * 1.8 + 2.49 ||
          Math.abs(Math.sin(a - active.yaw) * d) >= active.scale * 3.6 + 1.69
        )
          continue;
        const x = active.x + d * dx,
          z = active.z + d * dz;
        const y = geo.floor(x, z, 1.46, 0.01);
        if (
          y >= 0.38 &&
          geo.clear(x, y, z) &&
          !geo.ray({ x: active.x, y: 1.58, z: active.z }, { x: dx, y: 0, z: dz }, d)
        ) {
          best = { x, y, z };
          r = d;
          break;
        }
      }
    }
    return best;
  }
  function leave(p) {
    if (!active) return;
    const b = active;
    if (Math.abs(b.speed) > 3.8) return tell('Сначала сбрось скорость · Пробел');
    let dst = landing();
    if (!dst) {
      for (const side of [-1, 1]) {
        const x = b.x + side * (b.scale * 2 + 0.53) * Math.cos(b.yaw),
          z = b.z + side * (b.scale * 2 + 0.53) * Math.sin(b.yaw);
        if (geo.clear(x, -0.9, z) && Math.max(Math.abs(x), Math.abs(z)) < worldLimit - 0.5) {
          dst = { x, y: -0.9, z };
          break;
        }
      }
    }
    if (!dst) return tell('Нет места для высадки. Сдай назад.');
    Object.assign(p, dst, {
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 0,
      yaw: b.yaw,
      pitch: -0.09,
      offset: 0,
      swimming: dst.y < 0,
      grounded: dst.y >= 0,
      driving: false,
    });
    // Float the boat back up on its springs instead of snapping to sea level.
    Object.assign(b, {
      speed: 0,
      drift: 0,
      yawRate: 0,
      accel: 0,
      rudder: 0,
      load: 0,
      hit: 0,
      freight: 0,
      engine: false,
      armor: false,
    });
    freightMesh?.removeFromParent();
    if (b.fenders) b.fenders.visible = false;
    active = null;
    path = [];
  }
  // Dock markers are offsets on the map, so use the actual pier geometry
  // for both clearance and the last straight leg.
  const harbours = [...docks, ...outposts];
  const piers = harbours.map((d) => {
    const rect = blocks.find(
      (o) => o.w === 5 && o.d === 10 && Math.abs(o.x - d.x) < 6 && Math.abs(o.z - d.z) < 2,
    );
    return { ...rect, out: d === docks[0] ? -1 : 1 };
  });
  function floatingObstacles(p, add) {
    if (!p.job) return;
    if (!p.medic && !p.passenger) add(raft, 1.36);
    for (let i = 0; i < 2; i++) if (!((p.delivered | p.cargo) & (1 << i))) add(filters[i], 0.61);
    if (count(p) === 3) add(beacon, 0.64);
    if (p.evacuated && !p.freight) add(contract(p), 0.6);
  }
  function route(target) {
    const b = active;
    if (!b) return;
    if (path.length) {
      path = [];
      tell('Ручное управление');
      return;
    }
    const hazards = contacts.slice();
    floatingObstacles(captain, (point, r) => {
      if (distance(target, point) > 0.1) hazards.push({ ...point, w: 2 * r, d: 2 * r });
    });
    const end = piers[harbours.findIndex((d) => d.x === target.x && d.z === target.z)];

    const offset = b.scale === 1 ? 5.25 : 4.42,
      margin = b.scale === 1 ? 4.66 : 2.78;
    const home = piers.find((d) => Math.abs(b.x - d.x) < 8 && Math.abs(b.z - d.z) < 10.5);
    if (home && home === end && landing()) return tell('У причала  ·  E высадиться');
    // Depart along the pier. If moored bow-in, reverse out before turning,
    // so neither the bow nor the stern sweeps through the jetty.
    let exit = b;
    if (home) {
      exit = { x: b.x, z: home.z + home.out * 12.5, openWater: true };
      exit.reverse = Math.abs(delta(course(b, exit) - b.yaw)) > Math.PI / 2;
    }
    if (!end) {
      path = plotRoute(exit, hazards, { x: target.x, z: target.z, afloat: true }, margin);
      if (path.length && exit !== b) path.unshift(exit);
      tell(path.length ? 'Курс на цель · Держи W до остановки' : 'Нет свободного подхода к цели', 3);
      return;
    }
    // Where both sides are occupied the tip is a third, bow-to landing.
    for (const side of [1, -1, 0]) {
      const x = end.x + side * offset;
      const aim = { x, z: end.z + end.out * (side ? 1.45 : 5 + 4.22 * b.scale), tip: side === 0 };
      // Check the whole berth, including both tips of other boat hulls.
      const approach = { x, z: end.z + end.out * 12.5, align: true };
      if (
        contacts
          .slice(blocks.length)
          .some(
            (o) =>
              Math.abs(x - o.x) < 1.96 * b.scale + o.radius + 0.32 &&
              (o.z - aim.z) * end.out > -4.4 * b.scale - o.radius &&
              (o.z - approach.z) * end.out < 4.4 * b.scale + o.radius,
          )
      )
        continue;
      const route = plotRoute(exit, hazards, approach, margin);
      if (!route.length) continue;
      path = route;
      if (exit !== b) path.unshift(exit);
      path.push(aim);
      break;
    }
    tell(
      path.length
        ? 'Курс проложен. Держи W, руль или тормоз отменят курс.'
        : 'Нет свободного подхода к причалу',
      3,
    );
  }
  function helm(b, gas) {
    const next = path[0],
      d = distance(b, next);
    const last = path.length === 1;
    const radius = next.afloat
      ? b.scale === 1
        ? 6.72
        : 4.8
      : next.tip
        ? 0.48
        : last
          ? 1.12
          : next.align
            ? 0.53
            : 2.15;
    if (d < radius) {
      // Settle at the alignment point before the final turn into a berth.
      if (!last && (!next.align || Math.abs(b.speed) < 0.42)) path.shift();
      if (last && !gas && Math.abs(b.speed) < 0.08) path = [];
      return { turn: 0, gas: 0, brake: true };
    }
    const a = delta(course(b, next) + (next.reverse ? Math.PI : 0) - b.yaw);
    const turn = clamp(a * 4.35 - b.yawRate * 0.42, -1, 1);
    const limit =
      last || next.align
        ? Math.min(last ? 4.8 : 12, Math.max(next.tip ? 0.85 : 1.24, (d - radius) * 2.3))
        : Math.max(4.3, (d - radius) * 2.8);
    const brake = Math.abs(a) > (last ? 0.105 : 0.235) || Math.abs(b.speed) > limit / massRatio(b);
    return { turn, brake, gas: brake ? 0 : next.reverse ? -gas : gas };
  }
  function tick(p, t, dt, input, cam) {
    const b = active;
    if (b) {
      equip(b, p);
      if (b.model === 5 && Math.abs(b.speed) < 0.18) p.hp = Math.min(100, p.hp + 1.1 * dt);
      let { gas, turn, brake } = input;
      if (turn || gas < 0 || brake) path = [];
      if (path.length) ({ gas, turn, brake } = helm(b, gas));
      // Route planning targets the floating object itself. Manual piloting
      // must still collide with its rim, even when it is not the current job.
      const fixed = contacts.length;
      function buoy(point, radius) {
        if (distance(b, point) < 9) contacts.push({ ...point, radius });
      }
      floatingObstacles(p, buoy);
      const cruise =
        p.turbines?.['ВЭУ-2'] &&
        gas > 0 &&
        Math.abs(b.speed) > 7 &&
        !contacts.some((o) => Math.abs(o.x - b.x) < o.w / 2 + 38 && Math.abs(o.z - b.z) < o.d / 2 + 38);
      const collided = steer(
        b,
        gas * (cruise ? 1.58 : 1) * (b.model === 4 ? 1.36 : b.scale < 1 ? 1.18 : 1),
        turn,
        dt,
        contacts,
        brake,
      );
      contacts.length = fixed;
      if (collided) {
        impact(b.impulse);
        if (b.solidImpulse > 0.6) {
          path = [];
          tell('Касание корпуса  ·  S задний ход', 1.4);
        }
      }
      Object.assign(p, {
        x: b.x,
        y: 0.48,
        z: b.z,
        yaw: b.yaw,
        speed: b.speed,
        energy: Math.min(100, p.energy + dt * 10),
      });
    }
    for (const o of boats) {
      floatHull(o, t, dt);
      o.mesh.position.set(o.x, o.y, o.z);
      o.mesh.rotation.set(o.pitch, -o.yaw, o.roll, 'YXZ');
      o.mesh.userData.animate?.(t, o, dt);
    }
    if (!b) return;
    view = delta(view);
    // Orbit towards the port quarter for the last few metres. The cabin
    // no longer hides a person alongside, and the helm is unaffected.
    const gap = input.focus ? distance(input.focus, b) : Infinity;
    const weight = chase.deck ? 0 : clamp((14 - gap) / 7.3, 0, 1) * clamp(1 - Math.abs(view) / 0.58, 0, 1);
    assist += (weight - assist) * (1 - Math.exp(-dt * (weight > assist ? 3.3 : 1.72)));
    follow(cam, chase, b, dt, {
      view: view + (chase.deck ? 0 : 1.33 * assist),
      tilt: tilt + assist * 0.67,
      zoom: b.scale === 1 ? zoom : zoom * 0.82,
    });
    if (chase.deck && b.scale < 1) cam.position.set(b.x, 1.47 + b.y, b.z);
  }
  return {
    boats,
    chase,
    board,
    leave,
    landing,
    route,
    cancelRoute() {
      path = [];
    },
    tick,
    get active() {
      return active;
    },
    get path() {
      return path;
    },
    center() {
      view = tilt = 0;
    },
    look(dx, dy) {
      view = chase.deck ? clamp(view + dx * 0.0028, -1.39, 1.39) : delta(view + dx * 0.0028);
      tilt = clamp(tilt + dy * 0.013, -2.8, 3.5);
    },
    wheel(d) {
      zoom = clamp(zoom + d * 0.001, 0.8, 1.6);
    },
  };
}
