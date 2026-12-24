import * as T from 'three';
import { batch, group, mesh, box, rod, cyl, ring, basic, label, canvas } from './model.js';
import { halo, surface } from './textures.js';
import { breeze } from './weather.js';
import { clearing, postOwner, districts } from './community.js';
import { station } from './campaign.js';

function banner(parent, x, y, z, material, length, width) {
  const shape = new T.PlaneGeometry(length, width, 11, 6);
  material.side = T.DoubleSide;
  const sail = mesh(parent, shape, material, x + length * 0.5, y, z);
  const v = shape.attributes.position;
  const uv = shape.attributes.uv;
  return (t) => {
    for (let i = 0; i < v.count; i++) {
      const u = uv.getX(i),
        q = uv.getY(i);
      const a = Math.sin(u * 9 - t * 3.6 + q * 0.4) * 0.125 + Math.sin(17 * u + 1.7 * q - t * 5.3) * 0.041;
      v.setZ(i, u * (breeze.gust.value * a + 0.095));
      v.setY(i, (q - 0.5) * width - u * (0.17 - 0.5 * a));
    }
    v.needsUpdate = true;
    shape.computeVertexNormals();
  };
}
function fieldStand(p, geo, x, z) {
  const wood = surface(3, 0x8a6042),
    steel = surface(2, 0x546561),
    rope = 0x35271e,
    paint = surface(1, 0x546459);
  const base = group(p, x, 0, z);
  const cloth = surface(1, 0x877754, 0.99, 0);
  cloth.side = T.DoubleSide;
  const cover = new T.PlaneGeometry(7.8, 4.2, 30, 16).rotateX(-Math.PI / 2);
  const pos = cover.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i),
      b = pos.getZ(i);
    pos.setY(i, 3.68 - Math.abs(a) * 0.36 + 0.043 * Math.cos(a * 9 + b * 0.6) - 0.2 * (1 - (b * 0.48) ** 2));
  }
  cover.computeVertexNormals();
  mesh(base, cover, cloth, 0, 0, 0);
  function solid(x, z, w, d, h, b = 0) {
    geo.add({ x: x + base.position.x, z: z + base.position.z, bottom: 1.25 + b, top: 1.25 + h, w, d });
  }
  for (const side of [-1, 1]) {
    for (const dx of [-3.74, 0, 3.74]) {
      const h = 3.65 - 0.36 * Math.abs(dx);
      cyl(base, wood, dx, h * 0.5, side * 1.99, 0.071, h);
      solid(dx, side * 1.99, 0.16, 0.16, h);
      for (let k = 0; k < 4; k++) cyl(base, rope, dx, h - 0.07 - k * 0.037, side * 1.99, 0.088, 0.021);
    }
    rod(base, wood, [side * 3.74, 2.27, -2], [side * 3.74, 2.27, 2], 0.075);
    rod(base, wood, [side * 3.74, 2.24, -2], [0, 3.62, -2], 0.09);
  }
  solid(0, 0, 7.6, 4.1, 3.34, 2.24);
  rod(base, wood, [0, 3.67, -2], [0, 3.67, 2], 0.09);
  for (let i = 0; i < 17; i++) box(base, wood, -3.64 + i * 0.451, 1.12, -2.02, 0.439, 2.25, 0.113);
  solid(0, -2, 7.7, 0.21, 2.3);
  const board = label('СОСНОВЫЙ ЛОГ', '#273a31', '#ffe8c7', 6);
  box(base, board, 0, 2.79, 2.04, 3.32, 0.51, 0.07);
  for (const side of [-1, 1]) rod(base, rope, [side * 1.4, 2.97, 2.02], [side * 1.4, 3.21, 2.02], 0.017);
  // Maps, radio transceiver, enamel mugs and water canisters.
  for (let j = 0; j < 5; j++) box(base, wood, -1, 0.87, 0.09 + j * 0.19, 3.23, 0.065, 0.186);
  for (const a of [-2.44, 0.42])
    for (const b of [0.14, 0.8]) box(base, steel, a, 0.43, b, 0.074, 0.86, 0.074);
  solid(-1, 0.46, 3.23, 1, 0.91);
  box(base, 0xc3ad83, -1.45, 0.914, 0.46, 0.8, 0.006, 0.58).rotation.y = -0.2;
  box(base, paint, -0.1, 1.072, 0.4, 0.84, 0.33, 0.38);
  for (let i = 0; i < 5; i++)
    cyl(base, rope, -0.38 + i * 0.134, 1.002, 0.605, 0.038, 0.067).rotation.x = Math.PI / 2;
  box(base, basic(0xff9246), -0.14, 1.135, 0.599, 0.49, 0.081, 0.01);
  cyl(base, steel, 0.22, 1.58, 0.33, 0.012, 0.82);
  for (let i = 0; i < 4; i++) {
    const u = 1.11 + (i % 2) * 1.35,
      low = i < 2 ? 0 : 0.79;
    box(base, i % 3 ? paint : wood, u, 0.38 + low, 0, 1.25, 0.76, 0.98);
    box(base, wood, u, low + 0.766, 0, 1.29, 0.064, 1);
    for (const a of [-1, 1]) box(base, steel, u + a * 0.41, low + 0.39, 0, 0.069, 0.808, 1.03);
    if (i < 2) solid(u, 0, 1.31, 1.08, 1.58);
  }
  for (const a of [-1, 1]) {
    cyl(base, steel, 3.07, 0.54, a * 1.12, 0.343, 1.08);
    solid(3.07, a * 1.12, 0.7, 0.7, 1.08);
    for (const h of [0.06, 0.31, 0.78, 1.059]) cyl(base, rope, 3.07, h, a * 1.12, 0.352, 0.034);
  }
  batch(base);
}
// Convection lifts the embers and the same gust driving the canvas carries
// them sideways. One draw call, independent of the number of sparks.
function firepit(pit) {
  const stain = canvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 14, 64, 64, 64);
    g.addColorStop(0, '#100b05');
    g.addColorStop(0.45, '#190f0ae6');
    g.addColorStop(1, '#27130a00');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const charcoal = new T.MeshBasicMaterial({ map: stain, transparent: true, depthWrite: false });
  mesh(pit, new T.PlaneGeometry(2.6, 2.6), charcoal, 0, 0.009, 0).rotation.x = -Math.PI / 2;
  const sparks = new T.InstancedMesh(new T.SphereGeometry(1, 5, 3), basic(0xff923d), 34);
  sparks.frustumCulled = false;
  pit.add(sparks);
  const o = new T.Object3D(),
    color = new T.Color();
  return (t) => {
    for (let i = 0; i < sparks.count; i++) {
      const u = (i * 0.618 + t * (0.41 + 0.18 * Math.sin(i * 4.92))) % 1;
      const a = 2.4 * i + 2.18 * u,
        r = 0.18 + u * 0.34,
        l = 0.0065 * (1 - u * u);
      o.position.set(
        Math.sin(a) * r + u * u * breeze.gust.value * 0.95,
        0.24 + u * (1.4 + 0.67 * Math.cos(i)) + 0.25 * Math.sin(3 * u),
        Math.cos(a) * r,
      );
      o.rotation.z = -u * 0.77;
      o.scale.set(l, l * (1 + u * 5), l);
      o.updateMatrix();
      sparks.setMatrixAt(i, o.matrix);
      sparks.setColorAt(i, color.setRGB(4 * (1 - u), 1.95 * (1 - u) ** 3, 0.63 * (1 - u) ** 4));
    }
    sparks.instanceMatrix.needsUpdate = sparks.instanceColor.needsUpdate = true;
  };
}

export function encampment(scene, geo) {
  const root = group(scene, 0, 1.25, 0);
  fieldStand(root, geo, 38, 135);
  const mat = surface(3, 0x68503a),
    metal = surface(2, 0x453e36),
    wire = 0x242624;
  const pit = group(root, 34, 0, 140);
  geo.add({ x: 34, z: 140, w: 1.28, d: 1.28, bottom: 1.25, top: 2.26 });
  const sparks = firepit(pit);
  const stones = surface(1, 0x756c58);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    mesh(
      pit,
      new T.DodecahedronGeometry(0.204, 0),
      stones,
      Math.cos(a) * 0.67,
      0.063,
      Math.sin(a) * 0.67,
      1,
      0.85,
      1,
    ).rotation.y = a;
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    rod(
      pit,
      mat,
      [Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5],
      [-0.13 * Math.cos(a), 0.31, -0.13 * Math.sin(a)],
      0.085,
    );
  }
  for (let i = 0; i < 3; i++)
    rod(pit, metal, [Math.sin(i * 2.094) * 0.64, 0, Math.cos(i * 2.094) * 0.64], [0, 1.62, 0], 0.026);
  for (let i = 0; i < 9; i++)
    ring(pit, metal, 0, 1.56 - i * 0.048, 0, 0.031, 0.008).rotation.y = (i * Math.PI) / 2;
  ring(pit, wire, 0, 0.951, 0, 0.24, 0.016);
  cyl(pit, metal, 0, 0.81, 0, 0.25, 0.29);
  cyl(pit, wire, 0, 0.96, 0, 0.252, 0.05);
  for (const [x, z] of [
    [30, 137],
    [44, 141],
    [31, 152],
  ]) {
    cyl(root, mat, x, 2.1, z, 0.092, 4.2);
    geo.add({ x, z, w: 0.19, d: 0.19, bottom: 1.25, top: 5.47 });
  }
  const light = basic(0xffd386);
  light.color.multiplyScalar(2.5);
  const bulbs = [];
  for (const [x, z, u, v] of [
    [30, 137, 44, 141],
    [30, 137, 31, 152],
  ]) {
    const loc = (i) => [
      x + ((u - x) * i) / 20,
      4.14 - 0.86 * Math.sin((Math.PI * i) / 20),
      z + ((v - z) * i) / 20,
    ];
    for (let i = 0; i < 20; i++) {
      rod(root, wire, loc(i), loc(i + 1), 0.014);
      if (i % 2) continue;
      const [a, y, b] = loc(i);
      cyl(root, wire, a, y - 0.061, b, 0.043, 0.13);
      mesh(root, new T.SphereGeometry(0.071, 8, 7), light, a, y - 0.17, b, 0.89, 1.21, 0.89);
      bulbs.push(halo(root, a, y - 0.16, b, 1.28, 0xffba68, 0.52));
    }
  }
  batch(root);
  const gold = halo(pit, 0, 0.4, 0, 2.42, 0xff6323, 0.8);
  const fire = new T.PointLight(0xff7f32, 9, 10, 1.5);
  fire.position.set(34, 2.07, 140);
  scene.add(fire);
  const glowing = Array.from({ length: 22 }, (_, i) =>
    halo(pit, 0, 0, 0, 1, i % 3 ? 0xff7720 : 0xffc456, 0.9),
  );
  const vapor = Array.from({ length: 12 }, () => halo(pit, 0, 0, 0, 1, 0xb8b4a7, 0.2));
  const cloth = surface(1, 0xc07a44);
  const flag = banner(root, 44, 3.59, 141, cloth, 1.75, 0.91);
  const cargo = group(root, 39.78, 1.6, 135);
  const tarp = surface(1, 0x7c885e);
  for (const sign of [-1, 1]) {
    box(cargo, tarp, sign * 0.56, 0.21, 0, 1.06, 0.42, 0.75);
    for (const strap of [-0.32, 0.32]) box(cargo, wire, sign * 0.56 + strap, 0.22, 0, 0.058, 0.429, 0.76);
    box(cargo, 0xe7dfbf, sign * 0.56, 0.23, 0.38, 0.32, 0.17, 0.01);
  }
  batch(cargo);
  const sentries = districts.map((id) => {
    const s = station[id];
    const mat = surface(1, 0x777878);
    const out = group(scene, s.x, 1.25, s.z - 0.75);
    cyl(out, metal, 0, 2.9, 0, 0.044, 3);
    const flap = banner(out, 0, 3.92, 0, mat, 1.74, 0.82);
    return (p, t) => {
      out.visible = distanceTo(p, s) < 190;
      if (!out.visible) return;
      mat.color.setHex({ works: 0x448dc1, people: 0x56b890, ash: 0xb43620 }[postOwner(p, id)] || 0xa39472);
      flap(t + s.x);
    };
  });
  function distanceTo(p, q) {
    return Math.hypot(p.x - q.x, p.z - q.z);
  }
  return (p, t) => {
    for (const update of sentries) update(p, t);
    root.visible = distanceTo(p, clearing) < 195;
    const sky = breeze.darkness.value;
    fire.intensity = 8 + sky * 6 + Math.cos(t * 21) * 1.8 + Math.sin(t * 13);
    if (!root.visible) return;
    cargo.visible = !!p.community.corridor;
    cloth.color.setHex({ works: 0x448dc1, people: 0x56b890 }[p.community.ally] || 0xc07a44);
    flag(t);
    if (distanceTo(p, clearing) > 78) return;
    sparks(t);
    for (const b of bulbs) b.material.opacity = 0.37 + sky * 0.42;
    gold.material.opacity = 0.72 + 0.13 * Math.sin(18 * t);
    glowing.forEach((o, i) => {
      const u = (i * 0.426 + t * (1.38 + 0.43 * Math.sin(7 * i))) % 1;
      o.position.set(
        0.275 * Math.sin(71 * i) * (1 - u) + u * u * 0.16 * breeze.gust.value,
        0.21 + 0.52 * u,
        0.25 * Math.sin(39 * i) * (1 - u),
      );
      o.scale.set(0.39 * (1 - u) + 0.08, 0.79 * (1 - u) + 0.05, 1);
      o.material.opacity = Math.min(1, (1 - u) * 1.6);
    });
    vapor.forEach((o, i) => {
      const u = (i * 0.583 + t * 0.236) % 1;
      o.position.set(
        u * (breeze.gust.value * 1.43 + 0.3 * Math.cos(i)),
        0.71 + 3.94 * u,
        0.32 * Math.sin(9 * u + i),
      );
      o.scale.setScalar(0.68 + 3.6 * u);
      o.material.opacity = 0.176 * Math.sin(u * Math.PI);
    });
  };
}
