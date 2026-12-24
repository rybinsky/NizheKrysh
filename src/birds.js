import * as T from 'three';
import { birdBatch } from './birdArt.js';
import { onRoad } from './geography.js';

const { sin, cos, PI, atan2, hypot, exp } = Math;
const { smoothstep, clamp, lerp } = T.MathUtils;

// Sparse feeding sites. Only the birds in nearby clearings have an active rig.
const sites = [
  [35.8, 143.7],
  [39.6, 141.9],
  [8.5, 122],
  [-11, 164],
  [91, 151],
  [-121, 134],
  [-178, 99],
  [-276, 81],
  [-386, 123],
  [-469, 217],
  [-450, 314],
  [-465, 410],
  [-392, 519],
  [-318, 606],
  [-174, 621],
  [-78, 604],
  [49, 623],
  [180, 605],
  [339, 601],
  [413, 522],
  [477, 407],
  [453, 301],
  [493, 228],
  [491, 118],
  [376, 122],
  [291, 80],
  [165, 98],
  [-20, 248],
  [-95, 332],
  [-237, 311],
  [-348, 336],
  [34, 314],
  [116, 331],
  [236, 312],
  [383, 330],
  [-6, 403],
  [-26, 467],
  [18, 512],
  [32, 575],
];
const gap = (a, b) => hypot(a.x - b.x, a.z - b.z);
const turn = (a, b) => atan2(sin(b - a), cos(b - a));
function scareRadius(p) {
  return p.inCar || p.driving ? 18 : p.crouch ? 2.2 : 3.6 + Math.min(6, Math.abs(p.speed || 0) * 0.85);
}

// Feet disappear into grass at a distance. In the near field these small
// contact patches fade continuously as the bird hops or takes off.
function contact(scene, count) {
  const disc = new T.PlaneGeometry(0.35, 0.52, 8, 8).rotateX(-PI / 2);
  const pos = disc.attributes.position,
    shade = [];
  for (let i = 0; i < pos.count; i++)
    shade.push(
      0.016,
      0.014,
      0.012,
      0.63 * (1 - smoothstep(hypot(pos.getX(i) / 0.175, pos.getZ(i) / 0.26), 0, 1)),
    );
  disc.setAttribute('color', new T.Float32BufferAttribute(shade, 4));
  const mesh = new T.InstancedMesh(
    disc,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    count,
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  const stamp = new T.Object3D();
  return {
    start() {
      mesh.count = 0;
    },
    add(a, ground) {
      if (mesh.count >= count || a.y - ground > 0.4) return;
      stamp.position.set(a.x, ground + 0.012, a.z);
      stamp.rotation.y = a.yaw;
      stamp.scale.setScalar(a.size * (1 - smoothstep(a.y - ground, 0.01, 0.4)));
      stamp.updateMatrix();
      mesh.setMatrixAt(mesh.count++, stamp.matrix);
    },
    finish() {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function colony(scene, geo, sheltered) {
  const art = birdBatch(scene, false, 8);
  const shadows = contact(scene, 8);
  const birds = sites.map(([x, z], i) => ({
    home: { x, z },
    id: i,
    seed: i + 1844,
    size: 0.93 + 0.12 * sin(i * 3.1 + 2),
    ready: false,
  }));
  // Local random streams keep a nearby pair independent of the number of
  // other birds active and never change the world's placement sequence.
  const random = (a) => (a.seed = (Math.imul(a.seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const floor = (x, z) => geo.floor(x, z, Math.max(1.8, geo.relief?.(x, z) ?? 0), 0);
  function ground(x, z, a) {
    if (onRoad(x, z, 7)) return null;
    const y = floor(x, z);
    if (!Number.isFinite(y) || y < 0.65 || !geo.clear(x, y, z, 0.45) || sheltered(x, y, z)) return null;
    if (
      birds.some(
        (b) =>
          b !== a &&
          b.ready &&
          Math.abs((b.path?.x ?? b.x) - x) < 0.9 &&
          Math.abs((b.path?.z ?? b.z) - z) < 0.9,
      )
    )
      return null;
    return y;
  }
  function spawn(a) {
    for (let i = 0; i < 21; i++) {
      const x = a.home.x + 1.3 * Math.sqrt(i) * cos(2.4 * i),
        z = a.home.z + 1.3 * Math.sqrt(i) * sin(2.4 * i);
      const y = ground(x, z, a);
      if (y === null) continue;
      Object.assign(a, {
        x,
        y,
        z,
        ready: true,
        phase: a.id * 3,
        open: 0,
        yaw: random(a) * 6,
        pitch: 0,
        bank: 0,
        peck: 0,
        flap: 0,
        scan: 0,
        wait: 1 + 3 * random(a),
        trip: 9 + 21 * random(a),
        path: null,
        alarm: null,
      });
      return;
    }
    a.retry = 3;
  }
  // Test the whole flight arc, including the low part immediately before
  // landing. Both trunks and player-built walls are live in this index.
  function plan(a, p, alarm, hop) {
    const back = gap(a, a.home) > 5;
    const aim = alarm
      ? atan2(a.x - alarm.x, a.z - alarm.z)
      : back
        ? atan2(a.home.x - a.x, a.home.z - a.z)
        : random(a) * PI * 2;
    for (let i = 0; i < (hop ? 4 : 20); i++) {
      const d = hop
        ? 0.29 + 0.29 * random(a)
        : alarm
          ? 14 + random(a) * 13
          : back
            ? Math.min(22, gap(a, a.home))
            : 7 + random(a) * 6;
      const angle = aim + (random(a) - 0.5) * 0.85 + (i % 2 ? 1 : -1) * i * 0.28;
      const x = a.x + d * sin(angle),
        z = a.z + d * cos(angle);
      const y = ground(x, z, a);
      if (y === null || hypot(x - p.x, z - p.z) < scareRadius(p) + 0.7) continue;
      if (hop && Math.abs(y - a.y) > 0.055) continue;
      const duration = hop ? 0.26 + 0.06 * random(a) : 0.45 + d / (alarm ? 8.5 : 6.4);
      const lift = hop ? (9.81 * duration ** 2) / 8 : Math.min(6, d * 0.23) + 0.32;
      let safe = true;
      const samples = Math.ceil(d / 0.59);
      for (let j = 1; j < samples; j++) {
        const u = j / samples,
          px = lerp(a.x, x, u),
          pz = lerp(a.z, z, u);
        const py = lerp(a.y, y, u) + 4 * u * (1 - u) * lift;
        if (py < (geo.relief?.(px, pz) ?? 0) || !geo.clear(px, py, pz, 0.53) || sheltered(px, py, pz)) {
          safe = false;
          break;
        }
      }
      if (!safe) continue;
      a.path = {
        x,
        y,
        z,
        fromX: a.x,
        fromY: a.y,
        fromZ: a.z,
        yaw: atan2(-sin(angle), -cos(angle)),
        elapsed: 0,
        duration,
        lift,
        hop,
      };
      a.alarm = null;
      a.wait = 0.98 + 3.7 * random(a);
      if (!hop) a.trip = 11 + 25 * random(a);
      return true;
    }
    return false;
  }
  function advance(a, p, t, dt) {
    const distance = gap(a, p);
    const near = distance < scareRadius(p);
    a.trip -= dt;
    a.retry = Math.max(0, (a.retry || 0) - dt);
    if (!a.path) {
      a.wait -= dt;
      if (a.retry === 0) {
        const alarm = a.alarm || (near ? p : null);
        if (alarm || a.trip <= 0 || a.wait <= 0) {
          if (!plan(a, p, alarm, !alarm && a.trip > 0)) a.retry = 0.4;
        }
      }
    }
    const path = a.path;
    let open = 0,
      peck = 0,
      scan = 0,
      bank = 0,
      pitch = 0;
    if (path) {
      path.elapsed += dt;
      const u = Math.min(1, path.elapsed / path.duration);
      const f = path.hop ? u : lerp(u, smoothstep(u, 0, 1), 0.82);
      a.x = lerp(path.fromX, path.x, f);
      a.z = lerp(path.fromZ, path.z, f);
      a.y = lerp(path.fromY, path.y, f) + 4 * f * (1 - f) * path.lift;
      const delta = turn(a.yaw, path.yaw);
      a.yaw += delta * (1 - exp(-dt * 15));
      if (!path.hop) {
        const flare = smoothstep(u, 0.81, 0.99);
        open = smoothstep(path.elapsed, 0, 0.18) * (1 - 0.6 * flare);
        pitch = 0.4 * cos(PI * u) + 0.96 * flare;
        bank = clamp(-delta * 0.23, -0.36, 0.36) * sin(PI * u);
        a.flap = 1 - 0.85 * smoothstep(u, 0.35, 0.65) * (1 - flare);
      }
      if (u === 1) {
        // A car can reach the planned landing point during flight.
        a.path = null;
        if (ground(a.x, a.z, a) === null) {
          a.ready = false;
          return;
        }
        if (gap(a, p) < scareRadius(p) || a.alarm) plan(a, p, a.alarm || p, false);
      }
    } else {
      const time = t + a.id * 5.4;
      const quiet = distance > scareRadius(p) + 1.1;
      peck = quiet
        ? Math.max(0, sin(time * 5.16 + sin(time * 2))) ** 4 * smoothstep(cos(time * 1.41), -0.8, -0.1)
        : 0;
      scan = quiet
        ? 0.65 * sin(2.76 * time + 0.7 * sin(time * 3.9))
        : clamp(turn(a.yaw, atan2(a.x - p.x, a.z - p.z)), -1.1, 1.1);
      if (ground(a.x, a.z, a) === null) {
        a.ready = false;
        return;
      }
    }
    a.open = Math.max(open, a.open * exp(-dt * 13));
    a.peck = Math.max(peck, a.peck * exp(-dt * 22));
    a.phase += dt * (21 + 1.8 * sin(a.id));
    a.scan += (scan - a.scan) * (1 - exp(-dt * 10));
    a.bank = bank;
    a.pitch += (pitch - a.pitch) * (1 - exp(-dt * 18));
    art.pose(a);
    if (distance < 21) shadows.add(a, floor(a.x, a.z));
  }
  return {
    noise(x, z, radius) {
      for (const a of birds) if (a.ready && hypot(x - a.x, z - a.z) < radius) a.alarm = { x, z };
    },
    tick(t, dt, p) {
      shadows.start();
      for (const a of birds) {
        if ((a.home.x - p.x) ** 2 + (a.home.z - p.z) ** 2 > 85 ** 2) {
          a.ready = false;
          continue;
        }
        if (!a.ready) {
          if (a.retry > 0) {
            a.retry -= dt;
            continue;
          }
          spawn(a);
        }
        if (a.ready) advance(a, p, t, dt);
      }
      shadows.finish();
      art.finish();
    },
  };
}

export function birds(scene, geo, sheltered = () => false) {
  const crows = geo?.clear && colony(scene, geo, sheltered);
  const art = birdBatch(scene, true, 7);
  const gulls = Array.from({ length: 7 }, (_, i) => ({
    x: 0,
    z: 0,
    phase: i * 3.4,
    size: 1.17 + 0.07 * cos(i),
    open: 1,
    peck: 0,
    escape: 0,
    alarm: 0,
  }));
  function noise(x, z, radius) {
    crows?.noise(x, z, radius);
    for (const a of gulls) if (hypot(a.x - x, a.z - z) < radius) a.alarm = 3.1;
  }
  function tick(t, dt, p, gust = 1) {
    crows?.tick(t, dt, p);
    if (p.x * p.x + p.z * p.z < 154 ** 2)
      gulls.forEach((g, i) => {
        // Two gulls hunt just above the open channel. The others alternate
        // powered climbs with banked glides higher over the harbour.
        const low = i < 2,
          rate = low ? 0.39 + i * 0.031 : 0.19 + 0.008 * i;
        const a = t * rate + 1.43 * i + 0.8;
        const rx = low ? 15 - i * 2 : 27 + cos(i * 2) * 7,
          rz = low ? 8.6 - i * 1.4 : rx * 0.63;
        g.x = rx * cos(a) + (low ? -1 : 5);
        g.z = rz * sin(a) + (low ? 25 : -9);
        g.alarm = Math.max(0, g.alarm - dt);
        const climb =
          g.alarm > 0
            ? 7
            : low
              ? 8 * (1 - smoothstep(gap(g, p), p.driving ? 12 : 1, p.driving ? 25 : 15))
              : 0;
        const change = clamp((climb - g.escape) * 2.4, -2.8, 4.8);
        g.escape += dt * change;
        const rise = low ? 1.52 : 1.16;
        g.y = (low ? 2.33 + i * 1.1 : 16 + (i % 4) * 1.21) + rise * cos(a * 2 + i) + g.escape;
        const vx = -rx * rate * sin(a),
          vz = rz * rate * cos(a);
        const vy = -rise * rate * 2 * sin(a * 2 + i) + change;
        const speed = hypot(vx, vz);
        g.yaw = atan2(-vx, -vz);
        g.bank = atan2(rx * rz * rate ** 3, speed * 9.81) + 0.046 * gust * cos(a * 3);
        g.pitch = atan2(vy, speed) * 0.78;
        g.scan = 0.23 * sin(t * 1.51 + i);
        g.phase += dt * (14.8 + i * 0.18);
        g.flap = smoothstep(sin(t * 0.89 + i) + vy * 0.78, -0.12, 0.92);
        art.pose(g);
      });
    art.finish();
  }
  return { noise, tick };
}
