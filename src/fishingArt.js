import * as T from 'three';
import { v, group, mesh, cyl, ball, rod, ring, basic, batch, TAU } from './model.js';
import { height } from './hydrodynamics.js';

const { smoothstep, lerp } = T.MathUtils;
const { sin, cos } = Math;

// The lip is the pivot: the body follows the line out of the water and
// the caudal fin keeps beating while the catch swings below the hook.
function perch(parent) {
  const fish = group(parent);
  const p = [],
    indices = [],
    colors = [];
  const rings = [
    [0, 0, 0],
    [0.033, 0.025, 0.038],
    [0.109, 0.052, 0.075],
    [0.174, 0.057, 0.092],
    [0.208, 0.057, 0.089],
    [0.242, 0.054, 0.081],
    [0.283, 0.044, 0.068],
    [0.318, 0.034, 0.055],
    [0.361, 0.022, 0.033],
    [0.397, 0.016, 0.023],
    [0.42, 0, 0],
  ];
  rings.forEach(([z, w, h], i) => {
    for (let j = 0; j < 16; j++) {
      const a = (j * TAU) / 16;
      p.push(w * cos(a), h * sin(a), z);
      const tint = new T.Color(0xece1b0).lerp(new T.Color(0x405e47), (sin(a) + 1) * 0.5);
      if (i >= 3 && i % 2) tint.multiplyScalar(1 - 0.68 * smoothstep(sin(a), -0.58, 0.12));
      colors.push(tint.r, tint.g, tint.b);
      if (i) {
        const k = i * 16 + j,
          l = i * 16 + ((j + 1) % 16);
        indices.push(k - 16, l - 16, k, l - 16, l, k);
      }
    }
  });
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  mesh(
    fish,
    shape,
    new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.28, roughness: 0.23 }),
    0,
    0,
    0,
  );
  const tail = group(fish, 0, 0, 0.38);
  for (const s of [-1, 1]) {
    ball(fish, 0xdea846, s * 0.037, 0.018, 0.069, 0.009, 0.016, 0.016);
    ball(fish, 0x141616, s * 0.044, 0.018, 0.069, 0.005, 0.009, 0.009);
    ball(fish, 0xbd542e, s * 0.054, -0.022, 0.15, 0.006, 0.022, 0.057).rotation.x = 0.39;
    ball(tail, 0xce5f30, 0, s * 0.027, 0.058, 0.009, 0.024, 0.074).rotation.x = -s * 0.51;
  }
  ball(fish, 0x655c34, 0, 0.077, 0.214, 0.009, 0.046, 0.093);
  ball(fish, 0xe17a32, 0, -0.071, 0.248, 0.008, 0.036, 0.048);
  return { fish, tail };
}

function spinningRod(parent) {
  const grip = group(parent),
    shaft = group(grip);
  const graphite = new T.MeshStandardMaterial({ color: 0x313534, roughness: 0.38, metalness: 0.43 });
  const alloy = new T.MeshStandardMaterial({ color: 0xd0d1c7, roughness: 0.25, metalness: 0.61 });
  const brass = new T.MeshStandardMaterial({ color: 0xdca053, roughness: 0.34, metalness: 0.48 });
  const sleeve = 0x39453d,
    glove = 0x574032;
  const hands = group(grip);
  for (const [x, y, z, s] of [
    [0, 0, 0, 1],
    [-0.165, -0.12, 0.025, -1],
  ]) {
    const hand = group(hands, x, y, z);
    rod(hand, sleeve, [0.34 * s, -0.36, 0.4], [0.03 * s, -0.047, 0.067], 0.068);
    ball(hand, glove, 0, 0, 0.022, 0.065, 0.073, 0.073);
    for (let i = 0; i < 4; i++) {
      ball(hand, glove, -s * 0.026, -0.01, 0.041 - i * 0.028, 0.035, 0.046, 0.017);
    }
    ball(hand, 0x745644, s * 0.033, 0.043, -0.019, 0.023, 0.022, 0.058).rotation.y = 0.41 * s;
  }
  batch(hands);
  const fixed = group(shaft);
  rod(fixed, 0xab7c53, [0, 0, 0.24], [0, 0, -0.19], 0.027);
  for (const z of [-0.19, -0.108, 0.096, 0.221]) rod(fixed, graphite, [0, 0, z], [0, 0, z + 0.021], 0.029);
  rod(fixed, alloy, [0, 0, 0], [0, -0.12, -0.025], 0.011);
  rod(fixed, brass, [0, -0.113, 0.011], [0, -0.113, -0.083], 0.045);
  rod(fixed, graphite, [0, -0.113, -0.081], [0, -0.113, -0.112], 0.053);
  ring(fixed, alloy, 0, -0.113, -0.076, 0.054, 0.004);
  const crank = group(shaft, 0, -0.113, -0.027);
  rod(crank, graphite, [0, 0, 0], [-0.1, 0, 0.048], 0.009);
  rod(crank, brass, [-0.1, 0, 0.048], [-0.15, 0, 0.048], 0.013);
  batch(fixed);
  const pieces = [];
  let parentPiece = shaft;
  for (let i = 0; i < 8; i++) {
    const piece = group(parentPiece, 0, 0, i ? -0.262 : -0.151);
    const r = 0.015 - 0.00158 * i;
    mesh(piece, new T.CylinderGeometry(r - 0.00158, r, 0.263, 9), graphite, 0, 0, -0.131).rotation.x =
      -Math.PI / 2;
    cyl(piece, i === 7 ? 0xff4d0b : brass, 0, 0, -0.244, r + 0.001, 0.029).rotation.x = -Math.PI / 2;
    if (i % 2) ring(piece, alloy, 0, -0.016, -0.255, 0.018 - 0.00135 * i, 0.002);
    pieces.push(piece);
    parentPiece = piece;
  }
  const tip = group(parentPiece, 0, -0.016, -0.255);
  function bend(angle, force, spin) {
    shaft.rotation.x = angle;
    crank.rotation.x = spin;
    pieces.forEach((piece, i) => {
      piece.rotation.x = -(0.004 + force * (i + 1) * 0.026);
    });
  }
  return { grip, bend, tip, hands };
}

export function fishingArt(scene) {
  const root = group(scene);
  root.name = 'Рыбалка';
  root.visible = false;
  const { grip, bend, tip, hands } = spinningRod(root);
  const { fish, tail } = perch(root);
  const float = group(root);
  const paint = basic(0xff4711),
    cream = basic(0xfff4ca);
  ball(float, cream, 0, 0, 0, 0.054, 0.097, 0.054);
  cyl(float, 0x282727, 0, 0.093, 0, 0.012, 0.206);
  cyl(float, paint, 0, 0.179, 0, 0.018, 0.081);
  cyl(float, cream, 0, 0.161, 0, 0.019, 0.018);
  cyl(float, paint, 0, 0.034, 0, 0.055, 0.037);
  const ripples = [0, 1].map(() => {
    const mat = new T.MeshBasicMaterial({ color: 0xe2fbec, transparent: true, depthWrite: false });
    const circle = mesh(root, new T.RingGeometry(0.965, 1, 38), mat, 0, 0, 0);
    circle.rotation.x = -Math.PI / 2;
    return circle;
  });
  const lineGeo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(25 * 3), 3).setUsage(T.DynamicDrawUsage);
  lineGeo.setAttribute('position', pos);
  const line = new T.Line(
    lineGeo,
    new T.LineBasicMaterial({ color: 0xc6d4b8, transparent: true, opacity: 0.83 }),
  );
  line.frustumCulled = false;
  root.add(line);
  const start = v(),
    hook = v(),
    water = v();
  function update(p, c, t, strain, castTime) {
    const age = c.elapsed,
      winding = c.stage === 'reel',
      bite = c.stage === 'bite';
    const throwBack = smoothstep(age, 0, 0.19) - smoothstep(age, 0.19, 0.37);
    const hookSet = winding ? 1 - smoothstep(age - c.hooked, 0, 0.44) : 0;
    const lift = smoothstep(c.landing, 0, 0.98);
    const tension = winding && strain ? 0.75 + 0.17 * sin(23 * t) : bite ? 0.31 : 0;
    const crank = c.last ? smoothstep(age - c.last, 0, 0.46) : 0;
    const sw = Math.sin(p.yaw),
      cw = Math.cos(p.yaw);
    grip.position.set(
      p.x + 0.19 * cw + 0.38 * sw,
      p.y + 1.24 - (p.duck || 0) * 0.46,
      p.z + 0.19 * sw - 0.38 * cw,
    );
    grip.rotation.y = -p.yaw;
    hands.visible = !p.third;
    bend(
      0.188 + 1.15 * throwBack + 0.66 * hookSet + 0.36 * lift + 0.015 * sin(t * 3.8),
      tension + 0.1 * lift,
      crank * TAU * 2,
    );
    tip.getWorldPosition(start);
    const lateral = winding ? 0.51 * sin(age * 5.8) : 0.025 * sin(2.12 * age);
    const reeled = c.reels ? (c.reels - 1 + crank) / 3 : 0;
    const reach = lerp(c.reach, 3.64, reeled) + 0.025 * cos(age * 3.63);
    const dx = sin(c.yaw),
      dz = -cos(c.yaw);
    water.set(c.x + reach * dx - lateral * dz, 0, c.z + reach * dz + lateral * dx);
    water.y = height(water.x, water.z, t);
    const flight = Math.min(1, Math.max(0, (age - 0.29) / (castTime - 0.29)));
    hook.copy(start).lerp(water, flight);
    hook.y += flight * (1 - flight) * 3.84 - 0.29 * (1 - flight);
    if (bite || winding) hook.y -= (bite ? 0.135 : 0.078) + 0.066 * sin(t * 24);
    if (lift) {
      hook.x = lerp(hook.x, grip.position.x + 0.92 * dx, lift);
      hook.z = lerp(hook.z, grip.position.z + 0.92 * dz, lift);
      hook.y = lerp(hook.y, grip.position.y + 0.32, lift) + 0.6 * sin(lift * Math.PI);
    }
    float.position.copy(hook);
    float.rotation.z = tension * 0.76 + sin(t * 5.24) * 0.14;
    float.visible = lift < 0.05;
    fish.visible = winding || lift > 0;
    fish.position.copy(hook);
    fish.rotation.set(
      0.04 + 1.48 * lift + 0.19 * sin(t * 18),
      Math.PI - c.yaw + 0.42 * sin(t * 15),
      0.24 * cos(t * 16),
      'YXZ',
    );
    tail.rotation.y = 0.65 * sin(t * 29);
    ripples.forEach((circle, i) => {
      const phase = ((age - castTime) * (bite || winding ? 1.58 : 0.68) + i / 2) % 1;
      circle.visible = flight === 1 && lift < 0.23;
      circle.position.copy(water);
      circle.position.y += 0.031;
      circle.scale.setScalar(0.053 + phase * (winding ? 0.91 : 0.53));
      circle.material.opacity = (bite || winding ? 0.88 : 0.56) * (1 - phase);
    });
    const sag = winding && !strain ? 1.39 : winding || bite || lift ? 0.082 : 0.79;
    for (let i = 0; i < pos.count; i++) {
      const u = i / (pos.count - 1);
      pos.setXYZ(
        i,
        lerp(start.x, hook.x, u),
        lerp(start.y, hook.y, u) - sag * u * (1 - u),
        lerp(start.z, hook.z, u),
      );
    }
    pos.needsUpdate = true;
  }
  return { root, update };
}
