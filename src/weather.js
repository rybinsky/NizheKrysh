import * as T from 'three';
import { roll } from './model.js';
import { birds } from './birds.js';
import { height } from './hydrodynamics.js';
export const breeze = {
  sun: new T.Vector3(),
  darkness: { value: 0 },
  time: { value: 0 },
  gust: { value: 0 },
  squall: { value: 0 },
  bodyAxis: { value: new T.Vector2() },
  trample: { value: new T.Vector4(0, -100, 0, 0.65) },
  rain: false,
};
export function climate(t, dt) {
  const w = breeze;
  w.time.value = t;
  w.squall.value += ((w.rain ? 1 : 0) - w.squall.value) * (1 - Math.exp(-dt * 0.46));
  w.gust.value = 0.81 + 0.35 * Math.sin(t * 1.17) + 0.21 * Math.sin(0.62 * t + 1.33) + 1.9 * w.squall.value;
}
// A curled blade with a folded midrib. The underside stays visible on
// tumbling leaves and where the curled tip lifts away from the soil.
export function autumnLeaf() {
  const pos = [],
    color = [],
    idx = [];
  const widths = [0.011, 0.094, 0.223, 0.301, 0.282, 0.31, 0.199, 0.179, 0.097, 0.071, 0.002];
  for (let n = 0; n < widths.length; n++) {
    const t = n / (widths.length - 1),
      x = 0.038 * Math.sin(5 * t);
    for (let side = -1; side <= 1; side++) {
      const edge = Math.abs(side);
      pos.push(
        x + side * widths[n] * (1 + side * 0.127),
        t - 0.5,
        0.024 + 0.51 * (t - 0.47) ** 2 + edge * widths[n] * (0.16 + 0.13 * side),
      );
      const light = 1.18 - 0.39 * edge + 0.17 * Math.cos(n * 1.1 + side);
      color.push(light, light, light * 0.85);
    }
    if (n) for (let j = n * 3 - 3; j < n * 3 - 1; j++) idx.push(j, j + 1, j + 3, j + 1, j + 4, j + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function environment(scene, trees, plots = [], geo) {
  const roofs = plots.map(({ x, z, w, d, base, floors }) => ({
    x,
    z,
    rx: w * 0.5 + 0.18,
    rz: d * 0.5 + 0.18,
    top: base + 3.2 * floors + 0.12,
  }));
  let houseRoofs = [];
  function sheltered(x, y, z) {
    if (geo && Math.abs(x - 38) < 3.74 && Math.abs(z - 135) < 2 && y < 4.87 - 0.36 * Math.abs(x - 38))
      return true;
    if (geo && Math.abs(x - 45.12) < 2.44 && Math.abs(z - 136.39) < 1.81 && y < 4.35) return true;
    if (geo && Math.abs(x - 30.91) < 1.75 && Math.abs(z - 138.77) < 0.69 && y < 3.56) return true;
    for (const r of houseRoofs)
      if (y < r.y + 0.4 && Math.abs(x - r.x) < 2.12 && Math.abs(z - r.z) < 2.12) return true;
    for (const r of roofs) if (y < r.top && Math.abs(x - r.x) < r.rx && Math.abs(z - r.z) < r.rz) return true;
    return false;
  }
  const fly = birds(scene, geo, sheltered);
  const leaves = new T.InstancedMesh(
    autumnLeaf(),
    new T.MeshStandardMaterial({ color: 0xfedf8d, vertexColors: true, side: T.DoubleSide }),
    630,
  );
  leaves.name = 'Листопад';
  leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);
  leaves.frustumCulled = false;
  scene.add(leaves);
  const temp = new T.Object3D();
  let seeds = trees,
    lastX = Infinity,
    lastZ = Infinity;
  const contact = (x, z, t, y) => {
    // Only probe the solid index once the particle reaches the local hill.
    if (y > (geo?.relief ? 10.5 : 1.82)) return 0;
    const ceiling = Math.max(1.8, geo?.relief?.(x, z) ?? 0);
    if (y > ceiling + 0.02) return 0;
    const ground = geo?.floor(x, z, ceiling, 0);
    return ground > 0.24 ? ground : height(x, z, t);
  };
  const toss = () => {
    const o = seeds[Math.floor(roll() * seeds.length)] || { x: 0, y: 4, z: 0 };
    return {
      x: o.x + roll() * 3 - 1.5,
      y: o.y + roll() * 2,
      z: o.z + roll() * 3 - 1.5,
      phase: roll() * 6.3,
      s: 0.042 + roll() * 0.068,
      rest: 0,
    };
  };
  const litter = Array.from({ length: leaves.count }, (_, i) => {
    leaves.setColorAt(i, new T.Color([0xde7024, 0xe9902b, 0x9c7223, 0xfdc942][i % 4]));
    const a = toss();
    a.y *= roll();
    a.x += roll() * 4;
    return a;
  });
  const rain = new T.BufferGeometry(),
    drop = new Float32Array(4400 * 6);
  const shower = new T.LineSegments(
    rain,
    new T.LineBasicMaterial({
      color: 0xcae3e8,
      vertexColors: true,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  rain.setAttribute('position', new T.BufferAttribute(drop, 3).setUsage(T.DynamicDrawUsage));
  const streak = new Uint8Array((drop.length / 3) * 4).fill(255);
  for (let i = 0; i < streak.length; i += 8) streak[i + 7] = 20;
  rain.setAttribute('color', new T.BufferAttribute(streak, 4, true));
  shower.frustumCulled = false;
  scene.add(shower);
  for (let i = 0; i < drop.length; i += 6) {
    drop[i] = roll() * 51;
    drop[i + 1] = roll() * 23;
    drop[i + 2] = roll() * 56;
  }
  const circles = new T.InstancedMesh(
    new T.RingGeometry(0.87, 1, 18),
    new T.MeshBasicMaterial({
      color: 0xbed8dc,
      transparent: true,
      opacity: 0.26,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    480,
  );
  circles.instanceMatrix.setUsage(T.DynamicDrawUsage);
  circles.frustumCulled = false;
  scene.add(circles);
  const rings = Array.from({ length: circles.count }, () => ({ x: 0, z: 0, age: 1 }));
  let nextRing = 0;
  function tick(t, dt, b) {
    houseRoofs = (b.builds || []).filter(
      (r) => r.type === 'roof' && Math.abs(r.x - b.x) < 32 && Math.abs(r.z - b.z) < 32,
    );
    fly.tick(t, dt, b, breeze.gust.value);
    // Reuse a fixed particle pool around nearby trees, including the
    // mainland. On a long jump the old leaves are outside the camera.
    const travel = (lastX - b.x) ** 2 + (lastZ - b.z) ** 2;
    if (travel > 64) {
      lastX = b.x;
      lastZ = b.z;
      seeds = trees.filter((o) => (o.x - b.x) ** 2 + (o.z - b.z) ** 2 < 45 ** 2);
      leaves.count = Math.min(litter.length, seeds.length * 12);
      for (let i = 0; i < leaves.count; i++) {
        const a = litter[i];
        if (travel < 65 ** 2 && (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 58 ** 2) continue;
        const next = (litter[i] = toss());
        next.y *= roll();
        next.x += roll() * 3;
      }
    }
    const gust = breeze.gust.value,
      wet = breeze.squall.value;
    for (let i = 0; i < leaves.count; i++) {
      let a = litter[i];
      const h = contact(a.x, a.z, t, a.rest ? 0 : a.y - 1.25 * dt),
        phase = t * 3 + a.phase;
      if (a.y > h && a.rest === 0) {
        a.x += dt * (gust * 1.13 + 0.74 * Math.sin(phase));
        a.z += dt * (gust * 0.55 + Math.sin(phase * 1.57));
        a.y = Math.max(h, a.y - (0.8 + 0.41 * Math.sin(phase * 0.75)) * dt);
        temp.rotation.set(phase * 0.92, a.phase, Math.sin(phase));
      } else {
        a.rest += dt;
        a.y = h + 0.006;
        a.x += 0.17 * dt * gust * (1 - 0.95 * wet);
        a.z += 0.11 * dt * (1 - 0.95 * wet);
        let dx = a.x - b.x,
          dz = a.z - b.z,
          r = Math.hypot(dx, dz);
        const radius = b.inCar ? 2.4 : 1.06;
        if (r < radius && r > 0.01 && (!b.grounded || Math.abs(b.y - h) < 0.28)) {
          const j = (dt * (radius - r) * Math.abs(b.speed) * 0.79 * (1 - 0.72 * wet)) / r;
          a.x += dx * j;
          a.z += dz * j;
          a.hop = Math.max(a.hop || 0, Math.min(1, j * r * 28));
        }
        a.hop = Math.max(0, (a.hop || 0) - dt * 3);
        const kick = Math.sin(a.hop * Math.PI);
        a.y += 0.094 * kick;
        temp.rotation.set(-1.57 + kick * 0.86, 0, a.phase + t * 0.12 + kick);
        if (a.rest > 5 + a.phase) litter[i] = toss();
      }
      temp.position.set(a.x, a.y, a.z);
      temp.scale.setScalar(sheltered(a.x, a.y, a.z) ? 0 : a.s);
      temp.updateMatrix();
      leaves.setMatrixAt(i, temp.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
    shower.visible = circles.visible = wet > 0.018;
    if (!shower.visible) return;
    shower.material.opacity = wet * 0.36;
    circles.material.opacity = wet * 0.42;
    for (let i = 0; i < drop.length; i += 6) {
      const x = (drop[i] = ((((drop[i] - b.x + dt * gust * 2.7 + 78) % 52) + 52) % 52) - 26 + b.x);
      const z = (drop[i + 2] = ((((drop[i + 2] - b.z + dt * gust + 84) % 56) + 56) % 56) - 28 + b.z);
      const speed = 13 + (i % 8);
      const y = drop[i + 1] - dt * speed;
      const impact = contact(x, z, t, y);
      // Recycle the streak at its wave crossing and leave one ring there.
      if (y < impact) {
        if (Math.abs(x - b.x) < 17 && Math.abs(z - b.z) < 17 && !sheltered(x, impact, z)) {
          const a = rings[nextRing++ % rings.length];
          const overshoot = (impact - y) / speed;
          a.x = x - overshoot * gust * 2.7;
          a.z = z - overshoot * gust;
          a.ground = impact > 0.24 ? impact : null;
          a.age = overshoot * 2.8;
        }
        drop[i + 1] = y + 23;
      } else drop[i + 1] = y;
      // Collapse a streak below the roof, retaining its simulated position.
      if (y < impact || sheltered(x, y, z)) {
        drop[i + 3] = x;
        drop[i + 4] = drop[i + 1];
        drop[i + 5] = z;
        continue;
      }
      drop[i + 3] = x - 0.0675 * gust;
      drop[i + 4] = y + speed * 0.025;
      drop[i + 5] = z - 0.025 * gust;
    }
    rain.attributes.position.needsUpdate = true;
    circles.count = 0;
    rings.forEach((a) => {
      if (a.age >= 1) return;
      a.age += dt * 2.8;
      temp.position.set(a.x, (a.ground ?? height(a.x, a.z, t)) + 0.019, a.z);
      temp.rotation.set(-Math.PI * 0.5, 0, 0);
      temp.scale.setScalar((a.ground ? 0.049 : 0.14) * a.age);
      temp.updateMatrix();
      circles.setMatrixAt(circles.count++, temp.matrix);
    });
    circles.instanceMatrix.needsUpdate = true;
  }
  tick.noise = fly.noise;
  return tick;
}
