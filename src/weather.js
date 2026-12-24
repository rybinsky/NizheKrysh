import * as T from 'three';
import { roll, group } from './model.js';
import { height } from './hydrodynamics.js';
export const breeze = {
  darkness: { value: 0 },
  time: { value: 0 },
  gust: { value: 0 },
  squall: { value: 0 },
  rain: false,
};
export function climate(t, dt) {
  const w = breeze;
  w.time.value = t;
  w.squall.value += ((w.rain ? 1 : 0) - w.squall.value) * (1 - Math.exp(-dt * 0.46));
  w.gust.value = 0.81 + 0.35 * Math.sin(t * 1.17) + 0.21 * Math.sin(0.62 * t + 1.33) + 1.9 * w.squall.value;
}
export function foliageMotion(material, flex = 1) {
  material.customProgramCacheKey = () => 'wind:' + flex + ':' + material.vertexColors;
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { clockWind: breeze.time, gust: breeze.gust });
    sh.vertexShader =
      'uniform float clockWind,gust;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 float seed=0.;
 #ifdef USE_INSTANCING
 seed=dot(instanceMatrix[3].xz,vec2(.22,.079));
 #endif
 float phase=clockWind*1.93+seed;
 float flex=gust*${flex.toFixed(3)};
 float bend=uv.y*uv.y*(.022+.019*sin(phase)+.011*sin(phase*1.63+uv.y*2.));
 float leaf=sin(uv.x*36.+uv.y*14.+phase*4.)*sin(uv.x*8.+phase*2.3)*.0048;
 transformed.x+=(bend+leaf*uv.y)*flex;
 transformed.y+=leaf*flex*uv.y*.38;
 transformed.z+=bend*flex*.44;
 `,
      );
    // Thin meadow leaves transmit light. Bias both sides toward the sky
    // to stop backlit clusters turning black at low sun angles.
    if (material.vertexColors) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        normal=normalize(normal*.35+mat3(viewMatrix)*vec3(0.,.78,0.));
      `,
      );
      return;
    }
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `
 #include <map_fragment>
 diffuseColor.rgb*=1.-smoothstep(.35,1.,diffuseColor.g)*.74;`,
    );
  };
  return material;
}
function birds(scene) {
  // All feather and body parts share a mesh. Articulate the detached
  // skeletons first, then submit one instanced draw for the whole flock.
  const gulls = [];
  const parts = [];
  const colors = [];
  const piece = (parent, color, x, y, z, sx, sy, sz) => {
    const node = group(parent, x, y, z);
    node.scale.set(sx, sy, sz);
    parts.push(node);
    colors.push(new T.Color(color));
    return node;
  };
  for (let i = 0; i < 9; i++) {
    const body = new T.Group(),
      wings = [];
    piece(body, 0xebe3d1, 0, 0, 0, 0.099, 0.103, 0.33);
    piece(body, 0xececeb, 0, 0.082, -0.24, 0.097, 0.091, 0.15);
    piece(body, 0xd68635, 0, 0.077, -0.407, 0.022, 0.018, 0.069);
    piece(body, 0xd2cbc4, 0, 0.006, 0.286, 0.127, 0.028, 0.142);
    for (let k of [-1, 1]) {
      const inner = group(body),
        outer = group(inner, k * 0.42, 0.083, 0);
      piece(body, 0x231d15, k * 0.072, 0.105, -0.315, 0.012, 0.012, 0.012);
      piece(inner, 0xdad6cc, k * 0.244, 0.05, 0.01, 0.287, 0.036, 0.164).rotation.z = k * 0.24;
      piece(outer, 0xbdbcb7, k * 0.202, 0, 0.04, 0.29, 0.023, 0.111).rotation.y = -k * 0.34;
      piece(outer, 0x352f28, k * 0.43, 0, 0.124, 0.137, 0.018, 0.072).rotation.y = -k * 0.42;
      wings.push({ inner, outer, k });
    }
    gulls.push({ body, wings, escape: 0 });
  }
  const flock = new T.InstancedMesh(
    new T.SphereGeometry(1, 9, 6),
    new T.MeshStandardMaterial({ roughness: 0.84 }),
    parts.length,
  );
  flock.frustumCulled = false;
  flock.castShadow = flock.receiveShadow = true;
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage);
  colors.forEach((color, i) => flock.setColorAt(i, color));
  scene.add(flock);
  return (t, dt, player) => {
    gulls.forEach((gull, i) => {
      const { body, wings } = gull;
      // The low pair hunts in the open channel between the three piers.
      const low = i < 2;
      const rate = low ? 0.39 + i * 0.031 : 0.174 + 0.007 * i;
      const a = t * rate + 1.43 * i + 0.8;
      const rx = low ? 15 - i * 2 : 27 + Math.cos(i * 2) * 7,
        rz = low ? 8.6 - i * 1.4 : rx * 0.63;
      const x = rx * Math.cos(a) + (low ? -1 : 5);
      const z = rz * Math.sin(a) + (low ? 25 : -9);
      const rise = low ? 1.87 : 1.16;
      const phase = a * 2 + i;
      const near =
        1 -
        T.MathUtils.smoothstep(
          Math.hypot(x - player.x, z - player.z),
          player.driving ? 12 : 1,
          player.driving ? 25 : 15,
        );
      const climb = low ? near * 8 : 0;
      gull.escape += (climb - gull.escape) * (1 - Math.exp(-dt * (climb > gull.escape ? 4.2 : 1.1)));
      const y = (low ? 2.74 + i * 1.12 : 13 + (i % 4) * 1.21) + rise * Math.cos(phase) + gull.escape;
      body.position.set(x, y, z);
      const vx = -rx * rate * Math.sin(a),
        vz = rz * rate * Math.cos(a);
      const vy = -rise * rate * 2 * Math.sin(phase) + (climb - gull.escape) * 1.2;
      const speed = Math.hypot(vx, vz);
      const bank = Math.atan((rx * rz * rate ** 3) / (speed * 9.81));
      body.rotation.set(Math.atan2(vy, speed), Math.atan2(-vx, -vz), bank + 0.058 * Math.cos(a * 3), 'YXZ');
      for (const { inner, outer, k } of wings) {
        const u = t * (12.2 + 0.23 * i) + i * 3.81;
        const flap = T.MathUtils.smoothstep(Math.sin(t * 0.83 + i) + vy * 0.68, -0.15, 0.82);
        inner.rotation.z = k * (0.02 + flap * 0.56 * Math.sin(u));
        outer.rotation.z = k * (-0.176 + flap * 0.53 * Math.sin(u - 1.3));
      }
      body.updateMatrixWorld();
    });
    parts.forEach((part, i) => flock.setMatrixAt(i, part.matrixWorld));
    flock.instanceMatrix.needsUpdate = true;
  };
}
export function environment(scene, trees, plots = []) {
  const roofs = plots.map(({ x, z, w, d, base, floors }) => ({
    x,
    z,
    rx: w * 0.5 + 0.18,
    rz: d * 0.5 + 0.18,
    top: base + 3.2 * floors + 0.12,
  }));
  let houseRoofs = [];
  function sheltered(x, y, z) {
    for (const r of houseRoofs)
      if (y < r.y + 0.4 && Math.abs(x - r.x) < 2.12 && Math.abs(z - r.z) < 2.12) return true;
    for (const r of roofs) if (y < r.top && Math.abs(x - r.x) < r.rx && Math.abs(z - r.z) < r.rz) return true;
    return false;
  }
  const fly = birds(scene);
  const leafShape = new T.Shape();
  leafShape.moveTo(0, -0.58);
  leafShape.bezierCurveTo(-0.75, 0, -0.29, 0.28, 0, 0.61);
  leafShape.bezierCurveTo(0.12, 0.3, 0.62, 0.12, 0, -0.58);
  const leaves = new T.InstancedMesh(
    new T.ShapeGeometry(leafShape, 3),
    new T.MeshStandardMaterial({ color: 0xfedf8d, side: T.DoubleSide }),
    630,
  );
  leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);
  leaves.frustumCulled = false;
  scene.add(leaves);
  const temp = new T.Object3D();
  const seeds = trees.filter((o) => Math.abs(o.x) < 98 && Math.abs(o.z) < 99);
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
  return (t, dt, b) => {
    houseRoofs = (b.builds || []).filter(
      (r) => r.type === 'roof' && Math.abs(r.x - b.x) < 32 && Math.abs(r.z - b.z) < 32,
    );
    fly(t, dt, b);
    const gust = breeze.gust.value,
      wet = breeze.squall.value;
    for (let i = 0; i < litter.length; i++) {
      let a = litter[i];
      const h = a.y > 0.22 && !a.rest ? 0 : height(a.x, a.z, t),
        phase = t * 3 + a.phase;
      if (a.y > h && a.rest === 0) {
        a.x += dt * (gust * 1.13 + 0.74 * Math.sin(phase));
        a.z += dt * (gust * 0.55 + Math.sin(phase * 1.57));
        a.y -= (0.8 + 0.41 * Math.sin(phase * 0.75)) * dt;
        temp.rotation.set(phase * 0.92, a.phase, Math.sin(phase));
      } else {
        a.rest += dt;
        a.y = h + 0.023;
        a.x += 0.17 * dt * gust;
        a.z += 0.11 * dt;
        let dx = a.x - b.x,
          dz = a.z - b.z,
          r = Math.hypot(dx, dz);
        if (r < 4.3 && r > 0.01) {
          const j = (dt * (4.3 - r) * Math.abs(b.speed) * 0.23) / r;
          a.x += dx * j;
          a.z += dz * j;
        }
        temp.rotation.set(-1.57, 0, a.phase + t * 0.12);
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
      const impact = y < 0.18 ? height(x, z, t) : 0;
      // Recycle the streak at its wave crossing and leave one ring there.
      if (y < impact) {
        if (Math.abs(x - b.x) < 17 && Math.abs(z - b.z) < 17 && !sheltered(x, impact, z)) {
          const a = rings[nextRing++ % rings.length];
          const overshoot = (impact - y) / speed;
          a.x = x - overshoot * gust * 2.7;
          a.z = z - overshoot * gust;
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
      temp.position.set(a.x, height(a.x, a.z, t) + 0.019, a.z);
      temp.rotation.set(-Math.PI * 0.5, 0, 0);
      temp.scale.setScalar(0.14 * a.age);
      temp.updateMatrix();
      circles.setMatrixAt(circles.count++, temp.matrix);
    });
    circles.instanceMatrix.needsUpdate = true;
  };
}
