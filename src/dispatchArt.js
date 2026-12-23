import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, ball, cyl, rod, mesh, group, canvas } from './model.js';
import { surface, halo, wire } from './textures.js';
import { inhabitant } from './actors.js';
import { raft, filters, contract, count, beacon, clinic } from './dispatch.js';
import { height } from './hydrodynamics.js';
import { delta } from './route.js';
import { breeze } from './weather.js';

const floor = clinic.y;
const tank = { x: 4.42, z: 56.9 };
const steel = 0x889696,
  dark = 0x263236,
  cream = 0xe9dec7,
  teal = 0x256661,
  brass = 0xe2a445;
const solid = (x, z, w, d, low, high) => ({ x, z, w, d, bottom: floor + low, top: floor + high });
const tankBody = { ...solid(tank.x, tank.z, 1.73, 1.73, 0.28, 2.39), open: true };
const aerial = { ...solid(5.28, 52.42, 0.18, 0.18, 2.73, 6.48), open: true };
// A narrow kiosk on the verge opposite the armourer. The footpath, the
// doors of house 02 and the lane down the middle stay clear.
export const stationBlockers = [
  solid(3.55, 53.5, 0.61, 2.31, 0, 1.01),
  solid(5.29, 53.5, 0.45, 2.31, 0, 2.42),
  ...[-1, 1].map((s) => solid(4.42, 53.5 + s * 1.1, 2.13, 0.115, 0, 2.37)),
  solid(4.42, 53.5, 2.85, 2.76, 2.29, 2.85),
  solid(tank.x, tank.z, 1.77, 2.15, 0, 0.28),
  tankBody,
  aerial,
];

// One coloured mesh per independently moving prop, in its own local frame.
// Use the same weathered paint map for changes of colour and hand-sized trim.
function finish(root) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert(),
    parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld.clone().premultiply(inverse));
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) o.material.color.toArray(rgb, i * 3);
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(geo);
  });
  root.clear();
  const material = surface(1, 0xffffff, 0.65, 0.13, 0.004);
  material.vertexColors = true;
  mesh(root, mergeGeometries(parts), material, 0, 0, 0);
  for (const g of parts) g.dispose();
  return root;
}
function rounded(g, m, x, y, z, w, h, d, r) {
  return mesh(g, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z);
}
function plate(g, text, x, y, z, w, h, bg = '#134c49') {
  const map = canvas(512, 128, (c, W, H) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = c.fillStyle = '#f4eccf';
    c.lineWidth = 3;
    c.strokeRect(6, 6, W - 12, H - 12);
    c.font = '900 80px Arial';
    c.textAlign = 'center';
    c.fillText(text, W / 2, 92, W - 49);
    for (let j = 0; j < 600; j++) {
      c.fillStyle = j % 2 ? '#05102b48' : '#eeeac132';
      c.fillRect((j * 37.66) % W, (j * 93.467) % H, 1 + (j % 4), 1 + (j % 3));
    }
  });
  const mat = new T.MeshStandardMaterial({
    map,
    roughness: 0.5,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
  });
  mesh(g, new T.PlaneGeometry(w, h), mat, x, y, z).rotation.y = -Math.PI / 2;
  return mat;
}

function outpost(scene) {
  const base = group(scene, clinic.x, floor, clinic.z);
  const booth = group(base);
  const back = 0.87;
  box(booth, teal, back, 1.21, 0, 0.45, 2.42, 2.24);
  box(booth, teal, -0.87, 0.49, 0, 0.53, 0.98, 2.25);
  box(booth, cream, -0.87, 0.973, 0, 0.61, 0.075, 2.31);
  for (const s of [-1, 1]) {
    const z = s * 1.1;
    box(booth, teal, 0, 0.58, z, 2.11, 1.16, 0.1);
    for (const x of [-0.95, 0.94]) {
      cyl(booth, steel, x, 1.21, z, 0.061, 2.42);
      cyl(booth, brass, x, 1.2, z, 0.064, 0.05);
    }
    rod(booth, steel, [-0.95, 1.88, z], [-0.43, 2.42, z], 0.031);
    rod(booth, steel, [0.95, 1.21, z], [0.95, 2.4, z], 0.043);
    box(booth, cream, -1.142, 0.5 + 0.37 * s, 0, 0.034, 0.047, 2.213);
    // Pale canvas end walls with narrow seams and roll-up ties.
    box(booth, cream, 0.38, 1.78, z, 1.12, 1.26, 0.044);
    for (const x of [-0.04, 0.74]) box(booth, teal, x, 1.79, z, 0.047, 1.27, 0.062);
  }
  for (let j = -9; j <= 9; j++) box(booth, 0x37766d, -1.139, 0.496, j * 0.109, 0.024, 0.64, 0.042);
  box(booth, teal, -0.14, 2.53, 0, 2.54, 0.117, 2.72).rotation.z = 0.128;
  for (let j = -6; j <= 6; j++)
    box(booth, 0x417e70, -0.14, 2.598, 0.204 * j, 2.55, 0.033, 0.047).rotation.z = 0.128;
  box(booth, cream, -1.38, 2.32, 0, 0.075, 0.129, 2.719);
  box(booth, dark, -1.21, 2.661, 0, 0.1, 0.611, 2.24);
  for (let j = -2; j <= 2; j++) box(booth, cream, -1.423, 2.308, 0.52 * j, 0.014, 0.028, 0.451);
  // A projecting cross can be seen from the dock as well as from spawn.
  box(booth, steel, -0.962, 2.173, 1.43, 0.043, 0.067, 0.76);
  rounded(booth, teal, -0.962, 1.9, 1.584, 0.102, 0.484, 0.484, 0.048);
  finish(booth);
  const sign = plate(base, 'МЕДПУНКТ', -1.266, 2.66, 0, 2.18, 0.556);
  const lamp = new T.MeshBasicMaterial({ color: 0xb9ffcc });
  box(base, lamp, -1.015, 1.9, 1.584, 0.015, 0.33, 0.108);
  box(base, lamp, -1.015, 1.9, 1.584, 0.016, 0.108, 0.33);
  const glow = halo(base, -1.05, 1.9, 1.584, 1.53, 0x78f9c2, 0.52);
  const shutter = group(base);
  for (let i = 0; i < 15; i++)
    box(shutter, i % 2 ? 0x596362 : 0x6b7875, -0.61, 1.05 + i * 0.091, 0, 0.056, 0.092, 2.13).rotation.z =
      0.21;
  box(shutter, brass, -0.673, 1.09, 0, 0.071, 0.027, 0.29);
  finish(shutter);
  plate(shutter, 'ЗАКРЫТО', -0.664, 1.63, 0, 0.96, 0.285, '#7b3b24');

  const medicine = group(base);
  for (const h of [1.02, 1.43, 1.84]) {
    box(medicine, cream, 0.53, h, 0, 0.296, 0.047, 2.15);
    for (let i = -5; i <= 5; i++) {
      const z = i * 0.18;
      if (i % 3 === 0) {
        box(medicine, 0xb38754, 0.51, h + 0.128, z, 0.21, 0.21, 0.167);
        box(medicine, cream, 0.401, h + 0.159, z, 0.017, 0.06, 0.081);
      } else {
        cyl(medicine, i % 2 ? 0x714326 : teal, 0.51, h + 0.105, z, 0.052, 0.16);
        cyl(medicine, cream, 0.51, h + 0.116, z, 0.053, 0.073);
        cyl(medicine, brass, 0.51, h + 0.197, z, 0.04, 0.044);
      }
    }
  }
  rounded(medicine, cream, -0.84, 1.139, 0.71, 0.348, 0.254, 0.48, 0.039);
  box(medicine, teal, -1.017, 1.139, 0.71, 0.01, 0.157, 0.046);
  box(medicine, teal, -1.018, 1.139, 0.71, 0.01, 0.046, 0.157);
  for (const i of [0, 1, 2]) cyl(medicine, cream, -0.88, 1.049, -0.6 - i * 0.109, 0.044, 0.079);
  finish(medicine);

  const footing = group(base, 0, 0, tank.z - clinic.z);
  for (let i = -4; i <= 4; i++) box(footing, 0x966841, 0, 0.201, i * 0.235, 1.77, 0.155, 0.213);
  for (const x of [-0.71, 0, 0.71]) box(footing, dark, x, 0.061, 0, 0.13, 0.122, 2.14);
  finish(footing);
  const cistern = group(base, 0, 0, tank.z - clinic.z);
  cyl(cistern, 0x418792, 0, 1.21, 0, 0.798, 1.76);
  ball(cistern, 0x57999e, 0, 2.079, 0, 0.799, 0.209, 0.799);
  for (const h of [0.33, 0.62, 1.23, 1.82, 2.073]) cyl(cistern, steel, 0, h, 0, 0.826, 0.083);
  cyl(cistern, dark, 0, 2.282, 0, 0.236, 0.137);
  for (let s of [-1, 1]) {
    box(cistern, steel, 0, 1.184, s * 0.807, 0.09, 1.802, 0.047);
    rod(cistern, steel, [0, 0.334, 0.81 * s], [-0.721, 0.334, 0.81 * s], 0.036);
  }
  box(cistern, cream, -0.802, 1.55, 0, 0.062, 0.388, 1.167);
  rod(cistern, brass, [-0.731, 0.652, 0], [-1.021, 0.652, 0], 0.048);
  cyl(cistern, brass, -1.021, 0.582, 0, 0.045, 0.18);
  cyl(cistern, brass, -0.921, 0.746, 0, 0.021, 0.188);
  box(cistern, 0xba4727, -0.921, 0.837, 0, 0.075, 0.047, 0.211);
  wire(
    cistern,
    dark,
    [
      [0, 0.55, 0.72],
      [0, 0.39, 0.97],
      [0.461, 0.31, 0.998],
      [0.798, 0.33, 0.64],
      [0.829, 1.57, 0],
      [0.555, 2.173, 0],
      [0.167, 2.19, 0],
    ],
    0.038,
  );
  finish(cistern);
  plate(cistern, 'ПИТЬЕВАЯ', -0.841, 1.551, 0, 1.12, 0.331, '#123954');

  const mast = group(base, 0.86, 0, -1.08);
  cyl(mast, steel, 0, 4.39, 0, 0.052, 3.58);
  for (let i = 0; i < 6; i++) {
    cyl(mast, i % 2 ? cream : 0xbb5227, 0, 5.045 + i * 0.24, 0, 0.056, 0.24);
    rod(mast, steel, [-0.64 - i * 0.039, 3.851, i * 0.202], [0.64 + i * 0.039, 3.851, i * 0.202], 0.015);
  }
  rod(mast, dark, [0, 3.851, -0.101], [0, 3.851, 1.124], 0.024);
  wire(
    mast,
    dark,
    [
      [0, 3.85, 0.93],
      [0.08, 3.04, 0.724],
      [0.14, 2.73, 0],
    ],
    0.019,
  );
  finish(mast);
  const flash = halo(mast, 0, 6.435, 0, 1.87, 0xff5922, 0.9);
  ball(mast, new T.MeshBasicMaterial({ color: 0xff6939 }), 0, 6.435, 0, 0.071);
  const string = group(mast);
  for (let i = 0; i <= 6; i++) {
    const u = i / 6;
    ball(string, cream, -2.18, 2.194 - u * (1 - u) * 0.6, 2.19 * u, 0.053, 0.064, 0.053);
  }
  wire(
    string,
    dark,
    [
      [-2.18, 2.23, 0],
      [-2.18, 2.08, 1.095],
      [-2.18, 2.23, 2.19],
    ],
    0.012,
  );
  finish(string);
  for (const z of [0, 1.095, 2.19]) halo(string, -2.19, z === 1.095 ? 2.019 : 2.19, z, 1.12, 0xffc57a, 0.56);
  return (t, p) => {
    base.visible = (p.x - clinic.x) ** 2 + (p.z - clinic.z) ** 2 < 76 * 76;
    tankBody.open = !p.water;
    aerial.open = p.stage !== 2;
    if (!base.visible) return;
    shutter.visible = !p.medic;
    medicine.visible = glow.visible = !!p.medic;
    sign.emissiveIntensity = p.medic ? 0.49 : 0.08;
    lamp.color.set(p.medic ? 0xb9ffcc : 0x8e9894);
    mast.visible = p.stage === 2;
    flash.visible = t % 2.1 < 0.24;
    cistern.visible = !!p.water;
  };
}

function lifeRaft(scene) {
  const g = group(scene, raft.x, 0, raft.z);
  const rim = [
    [-0.54, -1.107],
    [0.54, -1.107],
    [0.908, -0.67],
    [0.908, 0.67],
    [0.54, 1.107],
    [-0.54, 1.107],
    [-0.908, 0.67],
    [-0.908, -0.67],
  ];
  rounded(g, dark, 0, 0.057, 0, 1.755, 0.178, 2.118, 0.078);
  for (let i = 0; i < rim.length; i++) {
    const [x, z] = rim[i],
      [u, v] = rim[(i + 1) % rim.length];
    for (const [h, m] of [
      [0.061, 0x383531],
      [0.326, 0xf8661e],
    ]) {
      rod(g, m, [x, h, z], [u, h, v], 0.18);
      ball(g, m, x, h, z, 0.181);
    }
    rod(
      g,
      cream,
      [x * 0.58 + u * 0.42, 0.326, z * 0.58 + v * 0.42],
      [x * 0.42 + u * 0.58, 0.326, z * 0.42 + v * 0.58],
      0.183,
    );
    wire(
      g,
      brass,
      [
        [x * 1.08, 0.454, z * 1.08],
        [(x + u) * 0.617, 0.227, (z + v) * 0.597],
        [u * 1.08, 0.454, v * 1.08],
      ],
      0.019,
    );
  }
  for (let i = -3; i <= 3; i++) box(g, 0x676253, i * 0.193, 0.153, 0, 0.186, 0.021, 1.81);
  cyl(g, steel, -0.76, 1.419, -0.68, 0.025, 2.28);
  cyl(g, brass, -0.76, 2.492, -0.68, 0.078, 0.147);
  rounded(g, teal, 0.44, 0.308, 0.551, 0.416, 0.291, 0.479, 0.043);
  box(g, cream, 0.44, 0.457, 0.551, 0.063, 0.012, 0.297);
  box(g, cream, 0.44, 0.457, 0.551, 0.291, 0.012, 0.063);
  finish(g);
  const flare = halo(g, -0.76, 2.55, -0.68, 2.89, 0xffb632, 0.84);
  const flag = mesh(
    g,
    new T.PlaneGeometry(0.721, 0.382, 9, 3),
    new T.MeshStandardMaterial({ color: 0xff6729, side: T.DoubleSide }),
    -1.12,
    2.195,
    -0.68,
  );
  const cloth = flag.geometry.attributes.position;
  return {
    g,
    animate(t) {
      flare.material.opacity = t % 1.88 < 0.44 ? 0.95 : 0.17;
      for (let i = 0; i < cloth.count; i++) {
        const u = 0.36 - cloth.getX(i);
        cloth.setZ(
          i,
          u *
            (0.21 * Math.sin(5.12 * t - u * 8.5) + 0.065 * breeze.gust.value * Math.cos(8.33 * t - u * 10.2)),
        );
      }
      cloth.needsUpdate = true;
      flag.geometry.computeVertexNormals();
    },
  };
}

function container(scene, paid = false) {
  const g = group(scene),
    safety = paid ? 0xe56c18 : 0xffbb27;
  rounded(g, dark, 0, 0.025, 0, 1.237, 0.277, 0.968, 0.121);
  rounded(g, paid ? 0xb45b29 : 0x397067, 0, 0.344, 0, 1.04, 0.419, 0.768, 0.062);
  rounded(g, dark, 0, 0.55, 0, 1.06, 0.055, 0.786, 0.012);
  rounded(g, paid ? 0xa65329 : 0x518373, 0, 0.609, 0, 1.053, 0.086, 0.779, 0.019);
  for (const s of [-1, 1]) {
    box(g, safety, s * 0.321, 0.376, 0, 0.101, 0.569, 0.799);
    box(g, steel, 0, 0.438, s * 0.392, 0.231, 0.118, 0.022);
    box(g, dark, 0, 0.453, s * 0.405, 0.123, 0.037, 0.016);
    rod(g, safety, [s * 0.568, 0.11, -0.4], [s * 0.568, 0.11, 0.4], 0.083);
  }
  cyl(g, dark, 0, 0.716, 0, 0.078, 0.139);
  cyl(g, cream, 0, 0.848, 0, 0.066, 0.127);
  finish(g);
  halo(g, 0, 0.87, 0, 1.99, paid ? 0xff942a : 0x90fff3, 0.76);
  return g;
}

// Bow, stern and two sides read the same wave field as the hull solver.
function float(g, point, t, r) {
  const { x, z } = point;
  const north = height(x, z - r, t),
    south = height(x, z + r, t);
  const west = height(x - r, z, t),
    east = height(x + r, z, t);
  g.position.set(x, (north + south + west + east) / 4, z);
  g.rotation.set((north - south) / (2 * r), 0.16 * Math.sin(0.68 * t + x), (east - west) / (2 * r), 'ZXY');
}

function channel(scene) {
  const g = group(scene, beacon.x, 0, beacon.z);
  const red = 0xc73c21;
  cyl(g, dark, 0, 0.047, 0, 0.78, 0.55);
  cyl(g, red, 0, 0.395, 0, 0.728, 0.32);
  cyl(g, cream, 0, 0.411, 0, 0.736, 0.082);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.0944,
      x = Math.cos(a),
      z = Math.sin(a);
    rod(g, steel, [x * 0.48, 0.461, z * 0.48], [x * 0.211, 2.049, z * 0.211], 0.051);
    rod(
      g,
      steel,
      [x * 0.48, 0.461, z * 0.48],
      [0.211 * Math.cos(a + 2.0944), 2.049, 0.211 * Math.sin(a + 2.0944)],
      0.028,
    );
  }
  cyl(g, dark, 0, 2.065, 0, 0.329, 0.093);
  cyl(g, cream, 0, 2.19, 0, 0.187, 0.221);
  cyl(g, dark, 0, 2.62, 0, 0.24, 0.064);
  rod(g, steel, [0, 2.62, 0], [0, 3.72, 0], 0.025);
  for (let i = 0; i < 4; i++)
    rod(g, steel, [-0.49, 3.031 + i * 0.184, 0], [0.49, 3.031 + i * 0.184, 0], 0.015);
  finish(g);
  const signal = new T.MeshBasicMaterial();
  cyl(g, signal, 0, 2.465, 0, 0.193, 0.26);
  cyl(g, signal, 0, 1.217, 0, 0.364, 0.429);
  const light = halo(g, 0, 2.445, 0, 3.4, 0xff4516, 1);
  // Tug outside the playable harbour, approaching from the east.
  const tug = group(scene, 136, 0, -14);
  rounded(tug, 0x25363b, 0, 0.319, 0, 5.66, 2.02, 15.49, 0.93);
  rounded(tug, 0xab4926, 0, 1.179, 0, 5.61, 0.612, 15.15, 0.29);
  box(tug, cream, 0, 2.513, -1.56, 4.372, 2.101, 5.324);
  box(tug, 0x243737, 0, 4.082, -1.56, 4.524, 1.055, 5.434);
  box(tug, cream, 0, 4.614, -1.56, 4.989, 0.275, 5.788);
  cyl(tug, dark, 0, 3.25, 2.72, 0.723, 3.63);
  cyl(tug, red, 0, 4.273, 2.72, 0.74, 0.727);
  cyl(tug, steel, 0, 6.614, -0.64, 0.084, 4.271);
  rod(tug, cream, [-1.97, 7.51, -0.64], [1.97, 7.51, -0.64], 0.085);
  for (const side of [-1, 1]) {
    for (let z = -5; z <= 5; z += 2)
      cyl(tug, dark, 2.758 * side, 0.987, z, 0.639, 0.41).rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) box(tug, cream, side * 2.267, 4.082, -4.07 + i, 0.109, 1.028, 0.103);
  }
  finish(tug);
  for (const side of [-1, 1]) {
    halo(tug, side * 1.926, 7.53, -0.64, 4.5, side > 0 ? 0x2ff99e : 0xff5724, 1);
    halo(tug, side * 1.527, 4.115, -4.367, 5.18, 0xffca8c, 0.94);
    halo(tug, side * 2.5, 2.12, 4.85, 3.81, 0xffc76a, 0.86);
  }
  halo(tug, 0, 8.73, -0.64, 5.54, 0xfff2cd, 0.95);
  return (t, p) => {
    g.visible = count(p) === 3;
    tug.visible = g.visible && !!p.evacuated;
    if (!g.visible) return;
    float(g, beacon, t, 0.73);
    signal.color.set(p.evacuated ? 0x38ff98 : 0xff3311);
    light.material.color.copy(signal.color);
    light.material.opacity = 0.38 + 0.57 * Math.max(0, Math.cos(t * 3.94));
    if (!tug.visible) return;
    tug.position.set(
      135 + 4.7 * Math.cos(t * 0.037),
      0.092 * Math.sin(1.24 * t),
      -13.8 + 4.77 * Math.sin(t * 0.037),
    );
    tug.rotation.set(0.014 * Math.sin(0.857 * t), 1.094, 0.032 * Math.sin(t * 1.29));
  };
}

// Retain the resident's facial animation, breathing and head turns. Override
// only the joints involved in signalling for help or sitting on a moving boat.
function medic(scene) {
  // This actor has no position in the indexed arrays of saved residents.
  const art = inhabitant(scene, 18, false),
    root = art.root;
  root.name = 'Лида';
  root.rotation.order = 'YXZ';
  const bones = {};
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
  });
  const parentFrame = new T.Quaternion(),
    change = new T.Quaternion(),
    dir = new T.Vector3(),
    target = new T.Vector3();
  function aim(joint, end, x, y, z, w = 1) {
    const bone = bones[joint],
      child = bones[end];
    dir.copy(child.position).normalize().applyQuaternion(bone.quaternion);
    bone.parent.getWorldQuaternion(parentFrame).invert();
    target.set(x, y, z).normalize().applyQuaternion(root.quaternion).applyQuaternion(parentFrame);
    change.setFromUnitVectors(dir, target).multiply(bone.quaternion);
    bone.quaternion.slerp(change, w);
  }
  const planted = new T.Quaternion();
  const stool = group(scene);
  rounded(stool, 0x496b61, 0, -0.21, 0, 0.537, 0.425, 0.406, 0.035);
  box(stool, dark, 0, -0.066, 0, 0.55, 0.062, 0.414);
  finish(stool);
  let ride = null,
    last = -1,
    previous = '';
  return (t, dt, p, ships, boat) => {
    const mode = p.medic ? 'clinic' : p.passenger ? 'seat' : 'raft';
    stool.visible = false;
    let wave = 0;
    if (mode === 'clinic') {
      root.position.set(clinic.x, floor, clinic.z);
      root.rotation.set(0, Math.PI / 2, 0);
    } else if (mode === 'raft') {
      ride = null;
      root.position.set(0, 0.164, 0).applyQuaternion(boat.quaternion).add(boat.position);
      const dx = raft.x - p.x,
        dz = raft.z - p.z;
      const desired = Math.atan2(dx, dz);
      const turn =
        previous !== mode
          ? desired
          : root.rotation.y + delta(desired - root.rotation.y) * (1 - Math.exp(-3 * dt));
      root.rotation.set(boat.rotation.x * 0.41, turn, boat.rotation.z * 0.41);
      const cycle = t % 4.8;
      wave = T.MathUtils.smoothstep(cycle, 0, 0.57) * (1 - T.MathUtils.smoothstep(cycle, 2.1, 2.7));
    } else {
      // If the skipper steps off to swim, keep the passenger on her seat.
      ride = ships.active || ride;
      if (!ride) {
        const d = (b) => (b.x - p.x) ** 2 + (b.z - p.z) ** 2;
        ride = ships.boats.reduce((a, b) => (d(a) < d(b) ? a : b));
      }
      const small = ride.scale < 1;
      // The skipper occupies the aft bench. Keep the middle bench free for the passenger.
      root.position.set(small ? -0.15 : 0.47, small ? 0.462 : 1.135, small ? 0 : 0.935);
      root.position.applyQuaternion(ride.mesh.quaternion).add(ride.mesh.position);
      root.quaternion.copy(ride.mesh.quaternion);
      if (!small) {
        root.rotateY(Math.PI / 2);
        stool.position.copy(root.position);
        stool.quaternion.copy(root.quaternion);
        stool.visible = true;
      }
    }
    const range = (p.x - root.position.x) ** 2 + (p.z - root.position.z) ** 2;
    root.visible = range < 57 * 57;
    if (!root.visible) {
      stool.visible = false;
      return;
    }
    const animated = mode !== previous || range < 24 * 24 || t - last >= 0.075 || t < last;
    if (animated) {
      art.animate(t, 0, 0, mode === 'seat' ? null : p);
      if (mode === 'raft' && wave > 0) {
        aim('rShldr', 'rForeArm', 0.72, 0.75, -0.36, wave);
        aim('rForeArm', 'rHand', 0.51 * Math.sin(t * 7.38), 1, -0.17, wave);
        aim('rHand', 'rMid1', 0.59 * Math.sin(t * 7.38 - 0.33), 1, -0.02, wave);
      }
      if (mode === 'seat') {
        for (const s of [-1, 1]) {
          const k = s < 0 ? 'l' : 'r';
          const foot = bones[k + 'Foot'];
          foot.getWorldQuaternion(planted);
          aim(k + 'Thigh', k + 'Shin', 0.19 * s, ride.scale < 1 ? 0.26 : -0.018, -1);
          aim(k + 'Shin', k + 'Foot', 0.08 * s, -1, ride.scale < 1 ? -0.45 : 0.02);
          // Keep each sole parallel to the deck as the knees bend.
          foot.quaternion.copy(foot.parent.getWorldQuaternion(parentFrame).invert()).multiply(planted);
          aim(k + 'Shldr', k + 'ForeArm', 0.18 * s, -1, -0.43);
          aim(k + 'ForeArm', k + 'Hand', -0.29 * s, -0.47, -1);
          aim(k + 'Hand', k + 'Mid1', -0.46 * s, -0.48, -1);
        }
      }
      previous = mode;
      last = t;
    }
    if (mode === 'seat') {
      // Align the pelvis with the top of the seat, preserving the roll frame.
      const hip = root.worldToLocal(bones.hip.getWorldPosition(target));
      root.translateY(0.099 - hip.y);
    }
  };
}

export function dispatchArt(scene) {
  const nearby = (p, a) => (p.x - a.x) ** 2 + (p.z - a.z) ** 2 < 81 * 81;
  const station = outpost(scene),
    dinghy = lifeRaft(scene),
    aid = medic(scene),
    signal = channel(scene);
  const first = container(scene),
    cases = [first, first.clone()],
    cargo = container(scene, true);
  scene.add(cases[1]);
  return (t, dt, p, ships) => {
    station(t, p);
    signal(t, p);

    dinghy.g.visible = !p.medic && !p.passenger && nearby(p, raft);
    if (dinghy.g.visible) {
      float(dinghy.g, raft, t, 0.88);
      dinghy.animate(t);
    }
    aid(t, dt, p, ships, dinghy.g);
    for (let i = 0; i < filters.length; i++) {
      const obj = cases[i],
        point = filters[i];
      obj.visible = !((p.delivered | p.cargo) & (1 << i)) && nearby(p, point);
      if (obj.visible) float(obj, point, t, 0.55);
    }
    cargo.visible = !!p.evacuated && !p.freight;
    if (cargo.visible) {
      const point = contract(p);
      cargo.visible = !!point && nearby(p, point);
      if (cargo.visible) float(cargo, point, t, 0.55);
    }
  };
}
