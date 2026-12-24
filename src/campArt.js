import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { group, mesh, box, rod, cyl, ball, v, TAU } from './model.js';
import { surface, wire } from './textures.js';
import { breeze } from './weather.js';
import { houseModels, houseMaterials } from './houseArt.js';
import { houseSizes, bay, eave } from './house.js';

const sides = [-1, 1];
const brass = 0xc48c49,
  zinc = 0x9da5a4,
  black = 0x24282a,
  tape = 0xffae2b,
  ivory = 0xffebc2;
const round = (p, m, x, y, z, w, h, d, r) => mesh(p, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z);
const hex = new T.CylinderGeometry(1, 1, 1, 6);
const bolt = (p, x, y, z, r = 0.014) => mesh(p, hex, zinc, x, y, z, r, r * 0.64, r);
const barrel = new T.CylinderGeometry(1, 1, 1, 32);

// Crossed cotton yarn and darker tension creases. The same textile is used
// on the strapped rolls and the larger wind-driven canvas panels.
function sailcloth() {
  const side = 256;
  const data = new Uint8Array(side * side * 4);
  let seed = 47;
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const u = (i * TAU) / side,
        t = (j * TAU) / side;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = seed / 4294967296 - 0.5;
      const fold = Math.sin(u * 2 + Math.sin(t * 2 + 0.4) + 0.9 * Math.cos(u * 3 + t));
      const weave = ((i >> 1) + (j >> 1)) % 2 ? Math.cos(u * 64) : Math.sin(t * 64);
      const stitch = i % 64 < 2 || j % 64 < 2 ? -18 : 0;
      const light = 219 + 18 * weave + grain * 31 + fold * 9 + stitch - 27 * Math.exp(-32 * fold * fold);
      const index = (j * side + i) * 4;
      data[index] = data[index + 1] = data[index + 2] = Math.min(255, light);
      data[index + 3] = 255;
    }
  const map = new T.DataTexture(data, side, side);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.009,
    roughness: 0.93,
    color: 0x809878,
  });
}

function materials() {
  const bundle = sailcloth();
  const cloth = bundle.clone();
  cloth.side = T.DoubleSide;
  cloth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { breezeTime: breeze.time, windStrength: breeze.gust });
    sh.vertexShader =
      'uniform float breezeTime,windStrength; attribute float flex;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float wave=breezeTime*2.45+position.x*5.3+position.z*4.+modelMatrix[3].x;
        transformed+=normal*flex*windStrength*(.012*sin(wave)+.004*sin(wave*2.73));
      `,
      );
  };
  // A shared soft contact print under each leg and pile. No canvas allocations.
  const mask = new Uint8Array(32 * 32 * 4).fill(255);
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 32; i++) {
      const r = Math.hypot(i - 15.5, j - 15.5) / 16;
      mask[4 * (j * 32 + i) + 3] = Math.round(181 * (1 - T.MathUtils.smoothstep(r, 0.08, 1)) ** 1.65);
    }
  const stamp = new T.DataTexture(mask, 32, 32);
  stamp.minFilter = stamp.magFilter = T.LinearFilter;
  stamp.needsUpdate = true;
  return {
    shadow: new T.MeshBasicMaterial({
      color: 0x170e09,
      map: stamp,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
    cloth,
    bundle,
    wood: surface(3, 0xffe1ae, 0.74, 0.03, 0.036),
    steel: surface(2, 0xbcc3c3, 0.51, 0.58, 0.025),
    oxide: surface(0, 0xf3bf8a, 0.58, 0.21, 0.016),
    paint: surface(1, 0x4e878a, 0.58, 0.18),
    trim: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.49, metalness: 0.31 }),
  };
}

const print = new T.PlaneGeometry();
function shadow(p, m, x, z, w, d) {
  mesh(p, print, m.shadow, x, 0.009, z, w, d).rotation.x = -Math.PI / 2;
}

// Model once in metres, then pack textured panels and all small hardware
// separately. Colour variation on bolts, grips and seams costs no extra draw.
function pack(p, m) {
  const batches = new Map();
  p.updateMatrixWorld();
  p.traverse((o) => {
    if (!o.isMesh) return;
    const mat =
      o.material.map || o.material.isMeshBasicMaterial || o.material === m.house?.light ? o.material : m.trim;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    if (mat === m.trim) {
      const rgb = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) o.material.color.toArray(rgb, i * 3);
      g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    }
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(g);
  });
  p.clear();
  for (const [mat, parts] of batches) {
    const geo = mergeGeometries(parts);
    const o = mesh(p, geo, mat, 0, 0, 0);
    o.castShadow = o.receiveShadow = !mat.isMeshBasicMaterial;
    for (const g of parts) g.dispose();
  }
  return p;
}

function textile(p, m, cols, rows, sample) {
  const geom = new T.PlaneGeometry(1, 1, cols, rows);
  const pos = geom.attributes.position;
  const flex = new Float32Array(pos.count);
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        t = j / rows,
        k = j * (cols + 1) + i;
      const [x, y, z, weight] = sample(u, t);
      pos.setXYZ(k, x, y, z);
      flex[k] = weight;
    }
  geom.setAttribute('flex', new T.BufferAttribute(flex, 1));
  geom.computeVertexNormals();
  return mesh(p, geom, m.cloth, 0, 0, 0);
}

function bench(p, m) {
  shadow(p, m, 0, 0, 2.12, 1.5);
  for (const s of sides) {
    const x = 0.706 * s;
    for (const z of [-0.4, 0.4]) {
      shadow(p, m, x, z, 0.46, 0.42);
      box(p, m.wood, x, 0.403, z, 0.806, 0.118, 0.118).rotation.z = Math.PI / 2;
      box(p, m.steel, x, 0.063, z, 0.13, 0.126, 0.13);
      box(p, m.steel, x, 0.714, z, 0.128, 0.13, 0.128);
      for (const y of [0.038, 0.74]) bolt(p, x, y, z + Math.sign(z) * 0.065).rotation.x = Math.PI / 2;
    }
    for (const y of [0.166, 0.754]) box(p, m.wood, x, y, 0, 0.098, 0.088, 0.89);
    box(p, m.wood, 0, 0.755, s * 0.401, 1.45, 0.103, 0.077);
    box(p, m.steel, x, 0.46, 0, 0.041, 0.037, 0.87).rotation.x = -s * 0.67;
    // Overlapping steel rails retain the wooden drawers.
    box(p, m.steel, s * 0.589, 0.618, 0, 0.046, 0.195, 0.8);
  }
  for (let i = 0; i < 4; i++)
    box(p, m.wood, 0, 0.222, (i - 1.5) * 0.167, 1.34, 0.037, 0.161).rotation.y = 0.002 * Math.cos(i);
  for (const x of [-0.29, 0.29]) {
    box(p, m.wood, x, 0.612, 0.005, 0.55, 0.172, 0.788);
    box(p, m.paint, x, 0.616, 0.417, 0.554, 0.173, 0.033);
    for (const a of sides) rod(p, zinc, [x + 0.077 * a, 0.627, 0.434], [x + 0.077 * a, 0.627, 0.48], 0.009);
    rod(p, black, [x - 0.083, 0.627, 0.48], [x + 0.083, 0.627, 0.48], 0.013);
    bolt(p, x + 0.202, 0.615, 0.436, 0.019).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 0.201;
    round(p, m.wood, Math.sin(i) * 0.004, 0.845, z, 1.78 - 0.006 * (i % 3), 0.083, 0.198, 0.008);
    for (const x of [-0.717, 0.717]) bolt(p, x, 0.888, z, 0.009);
  }
  // Offset jaws, sliding screw and a tommy bar on a bolted swivel base.
  const vice = group(p, -0.578, 0.887, 0.25);
  cyl(vice, m.steel, 0, 0.02, 0, 0.15, 0.04);
  for (let i = 0; i < 4; i++)
    bolt(vice, Math.cos((i * TAU) / 4) * 0.122, 0.044, Math.sin((i * TAU) / 4) * 0.122);
  round(vice, m.oxide, 0, 0.082, 0.051, 0.159, 0.112, 0.352, 0.027);
  for (const z of [0.022, 0.194]) {
    round(vice, m.oxide, 0, 0.133, z, 0.232, 0.082, 0.069, 0.015);
    box(vice, zinc, 0, 0.169, z + (z < 0.1 ? 0.032 : -0.032), 0.232, 0.04, 0.012);
  }
  rod(vice, zinc, [0, 0.082, 0.22], [0, 0.082, 0.314], 0.029);
  rod(vice, zinc, [-0.094, 0.019, 0.295], [0.127, 0.164, 0.295], 0.009);
  for (const [x, y] of [
    [-0.094, 0.019],
    [0.127, 0.164],
  ])
    ball(vice, black, x, y, 0.295, 0.015);

  // Tools and folded plans stay clear of the working edge.
  const mat = group(p, 0.126, 0.89, -0.147);
  mat.rotation.y = -0.1;
  box(mat, 0x365363, 0, 0, 0, 0.648, 0.004, 0.438);
  for (let i = 0; i < 9; i++) box(mat, 0x729093, (i - 4) * 0.068, 0.0024, 0, 0.001, 0.001, 0.414);
  for (let i = 0; i < 6; i++) box(mat, 0x729093, 0, 0.0024, (i - 2.5) * 0.071, 0.612, 0.001, 0.001);
  for (const s of sides) box(mat, ivory, 0, 0.004, s * 0.093, 0.387, 0.002, 0.005);
  for (const x of [-0.192, 0.048, 0.192]) box(mat, ivory, x, 0.004, 0, 0.005, 0.002, 0.19);
  const hammer = group(p, 0.44, 0.916, 0.218);
  hammer.rotation.y = 0.195;
  round(hammer, m.wood, 0, 0, 0, 0.397, 0.03, 0.042, 0.011);
  round(hammer, black, 0.152, 0.004, 0, 0.059, 0.062, 0.159, 0.009);
  box(hammer, zinc, 0.152, 0.004, 0.083, 0.059, 0.061, 0.012);
  for (let i = 0; i < 6; i++) box(hammer, 0xb94b20, -0.184 + i * 0.021, 0.001, 0, 0.017, 0.034, 0.046);
  for (let i = 0; i < 4; i++) {
    const x = -0.76 + 0.094 * i;
    cyl(p, m.steel, x, 0.943, -0.35, 0.041, 0.105);
    cyl(p, i === 0 ? tape : zinc, x, 1.003, -0.35, 0.044, 0.017);
  }
  round(p, m.oxide, -0.285, 0.354, 0.012, 0.477, 0.22, 0.331, 0.023);
  box(p, m.steel, -0.285, 0.425, 0.012, 0.483, 0.018, 0.334);
  for (const x of [-0.426, -0.146]) box(p, zinc, x, 0.426, 0.19, 0.034, 0.065, 0.021);
  for (let i = 0; i < 3; i++)
    rod(p, m.steel, [0.061, 0.306 + i * 0.062, -0.28], [0.555, 0.306 + i * 0.062, -0.28], 0.031);
}

function still(p, m) {
  shadow(p, m, 0, 0, 1.75, 1.89);
  for (const x of [-0.71, 0.71])
    for (const z of [-0.71, 0.71]) {
      shadow(p, m, x, z, 0.46, 0.46);
      rod(p, m.steel, [x, 0.025, z], [x, 1.986, z], 0.031);
      cyl(p, zinc, x, 0.035, z, 0.081, 0.07);
      for (const y of [0.21, 1.86, 1.93]) cyl(p, y === 1.93 ? tape : zinc, x, y, z, 0.041, 0.032);
      wire(
        p,
        0xcfaa73,
        [
          [x, 1.875, z],
          [x * 0.97, 1.98, z * 0.96],
          [x * 0.92, 1.945, z * 0.93],
        ],
        0.011,
      );
    }
  for (const s of sides) {
    rod(p, m.steel, [s * 0.71, 0.225, -0.71], [s * 0.71, 0.225, 0.71], 0.028);
    rod(p, m.steel, [s * 0.71, 0.225, -0.71], [-s * 0.71, 1.826, -0.71], 0.013);
    rod(p, m.steel, [s * 0.71, 0.225, s * 0.71], [-s * 0.71, 0.225, s * 0.71], 0.028);
  }
  // The centre of the membrane slopes to a brass drain. Seams and
  // tie points remain fixed as the unsupported panels move in a gust.
  function canopy(u, t) {
    const x = 2 * u - 1,
      z = 2 * t - 1;
    const weight = Math.abs(Math.sin(x * Math.PI) * Math.sin(z * Math.PI));
    const y = 1.51 + (0.44 * Math.hypot(x, z)) / Math.SQRT2 + 0.023 * Math.sin(16 * x + 9 * z) * weight;
    return [x * 0.71, y, z * 0.71, weight];
  }
  textile(p, m, 20, 20, canopy);
  for (const s of [0, 1]) {
    const edge = Array.from({ length: 11 }, (_, j) => j / 10);
    wire(
      p,
      0xcba567,
      edge.map((t) => canopy(t, s).slice(0, 3)),
      0.012,
    );
    wire(
      p,
      0xcba567,
      edge.map((t) => canopy(s, t).slice(0, 3)),
      0.012,
    );
  }
  cyl(p, brass, 0, 1.504, 0, 0.097, 0.088);
  cyl(p, black, 0, 1.553, 0, 0.056, 0.018);
  for (let i = 0; i < 7; i++) box(p, m.wood, 0, 0.267, (i - 3) * 0.18, 1.35, 0.054, 0.175);
  const drum = group(p, -0.219, 0.294, 0.024);
  mesh(drum, barrel, m.paint, 0, 0.467, 0, 0.384, 0.934, 0.384);
  for (const y of [0.022, 0.267, 0.713, 0.925]) {
    mesh(drum, barrel, m.steel, 0, y, 0, 0.394, 0.043, 0.394);
    mesh(drum, barrel, zinc, 0, y + 0.016, 0, 0.397, 0.007, 0.397);
  }
  cyl(drum, brass, 0, 0.959, 0, 0.065, 0.045);
  wire(
    p,
    black,
    [
      [0.0, 1.51, 0],
      [0.024, 1.385, 0],
      [0.407, 1.38, -0.05],
      [0.428, 1.257, -0.05],
    ],
    0.026,
  );
  const filter = group(p, 0.428, 0.295, -0.05);
  cyl(filter, m.steel, 0, 0.498, 0, 0.118, 0.95);
  for (const y of [0.07, 0.47, 0.92]) cyl(filter, brass, 0, y, 0, 0.132, 0.037);
  const coil = Array.from({ length: 41 }, (_, i) => {
    const a = (i * TAU) / 10;
    return [Math.cos(a) * 0.136, 0.15 + i * 0.016, Math.sin(a) * 0.136];
  });
  wire(filter, 0xba7445, coil, 0.014);
  wire(
    p,
    brass,
    [
      [0.42, 0.47, -0.05],
      [0.603, 0.698, 0.178],
      [0.482, 1.229, 0.198],
      [0, 1.343, 0.105],
      [-0.219, 1.29, 0.024],
      [-0.219, 1.228, 0.024],
    ],
    0.017,
  );
  // A sight glass on the drum and a wheel valve above the filling tray.
  rod(drum, zinc, [0.208, 0.185, 0.353], [0.208, 0.821, 0.353], 0.023);
  for (const y of [0.185, 0.821]) rod(drum, brass, [0.208, y, 0.297], [0.208, y, 0.375], 0.027);
  for (let i = 0; i < 8; i++) box(drum, ivory, 0.159, 0.213 + i * 0.079, 0.36, 0.043, 0.008, 0.012);
  rod(drum, brass, [0, 0.308, 0.31], [0, 0.308, 0.576], 0.029);
  cyl(drum, brass, 0, 0.28, 0.565, 0.03, 0.086);
  cyl(drum, brass, 0, 0.362, 0.481, 0.015, 0.103);
  mesh(drum, new T.TorusGeometry(0.068, 0.009, 6, 18), 0xba3523, 0, 0.419, 0.481).rotation.x = Math.PI / 2;
  for (const a of [0, Math.PI / 2]) box(drum, 0xba3523, 0, 0.419, 0.481, 0.133, 0.013, 0.013).rotation.y = a;
  cyl(drum, m.steel, 0, 0.058, 0.565, 0.097, 0.116);
  cyl(drum, zinc, 0, 0.12, 0.565, 0.101, 0.012);
  cyl(drum, black, 0, 0.127, 0.565, 0.089, 0.004);
  wire(
    drum,
    zinc,
    [
      [0.089, 0.107, 0.565],
      [0.147, 0.098, 0.565],
      [0.153, 0.052, 0.565],
      [0.093, 0.032, 0.565],
    ],
    0.009,
  );
  for (let i = 0; i < 2; i++)
    box(drum, ivory, -0.067 + i * 0.069, 0.59, 0.384, 0.035, 0.108, 0.007).rotation.z = i ? 0.31 : -0.31;
}

function tent(p, m) {
  shadow(p, m, 0, 0, 2.85, 3.26);
  round(p, m.steel, 0, 0.043, 0, 2.034, 0.069, 2.238, 0.024);
  box(p, 0x514737, 0, 0.086, 0, 2.02, 0.031, 2.213);
  const ridge = (z) => 1.821 - 0.065 * (1 - (z * z) / (1.191 * 1.191));
  const hem = (s) => [s * 1.078, 0.105];
  const line = Array.from({ length: 13 }, (_, j) => j / 12);
  for (const s of sides) {
    const z = s * 1.191;
    cyl(p, tape, 0, 1.851, z, 0.032, 0.055);
    // Each gable has its own A-frame. No centre pole across the entrance.
    for (const h of sides) {
      const [x, y] = hem(h);
      rod(p, 0x4c5144, [x, y, z], [0, ridge(z), z], 0.03);
      rod(p, zinc, [x, 0, z], [x, 0.192, z], 0.024);
      shadow(p, m, x, z, 0.43, 0.47);
      const stake = h * 1.173;
      rod(p, m.steel, [stake, 0, z], [stake, 0.134, z + 0.04 * s], 0.012);
      wire(
        p,
        tape,
        [
          [x, y, z],
          [stake, 0.09, z + 0.033 * s],
          [stake, 0.072, z],
        ],
        0.008,
      );
    }
  }
  wire(
    p,
    0xb28d54,
    line.map((t) => [0, ridge((t - 0.5) * 2.382), (t - 0.5) * 2.382]),
    0.033,
  );
  for (const s of sides) {
    const roof = (u, t) => {
      const z = (t - 0.5) * 2.382;
      const strain = Math.sin(u * Math.PI) * Math.sin(t * Math.PI);
      const folds = 0.019 * Math.sin(23 * t + u * 5) + 0.013 * Math.sin(42 * t - u * 3);
      return [
        s * (u * 1.078 + strain * (folds - 0.071)),
        ridge(z) * (1 - u) + u * 0.105 + strain * (folds - 0.039),
        z,
        strain * Math.abs(Math.sin(t * TAU)),
      ];
    };
    textile(p, m, 16, 22, roof);
    for (const t of [0, 0.5, 1])
      wire(
        p,
        t === 0.5 ? 0x243c33 : 0xbc985e,
        line.map((u) => {
          const [x, y, z] = roof(u, t);
          return [x + s * 0.014, y + 0.01, z];
        }),
        t === 0.5 ? 0.02 : 0.013,
      );
    wire(
      p,
      0x223128,
      line.map((t) => roof(1, t).slice(0, 3)),
      0.023,
    );
    // Edge binding sewn down either side of the ridge.
    wire(
      p,
      0xba6e2a,
      line.map((t) => {
        const [x, y, z] = roof(0.035, t);
        return [x + s * 0.007, y + 0.008, z];
      }),
      0.026,
    );
    for (const z of [-0.76, 0, 0.76]) {
      const end = s * 1.179;
      rod(p, zinc, [end, 0.001, z], [end, 0.141, z], 0.012);
      wire(
        p,
        tape,
        [
          [s * 1.061, 0.176, z],
          [end, 0.12, z],
          [s * 1.061, 0.102, z],
        ],
        0.007,
      );
    }
    // The rolled doors tie back to either side, leaving the bedding visible.
    function flap(u, t) {
      const gap = Math.min(t * 1.046, Math.sin(t * Math.PI) * 0.244 + 0.395 * t);
      const edge = t * 1.078;
      const strain = Math.sin(Math.PI * u) * Math.sin(t * Math.PI);
      const pleat = strain * Math.sin(u * 22 - t * 3) * 0.038;
      return [s * (gap + (edge - gap) * u), 1.821 - 1.716 * t, 1.182 + pleat, strain];
    }
    textile(p, m, 12, 16, flap);
    wire(
      p,
      0x27392f,
      line.map((t) => flap(0, t).slice(0, 3)),
      0.029,
    );
    wire(
      p,
      tape,
      line.map((t) => {
        const [x, y, z] = flap(0.025, t);
        return [x, y, z + 0.026];
      }),
      0.006,
    );
    const [x, y, z] = flap(0, 0.663);
    box(p, 0x7c5b39, x, y, z + 0.012, 0.081, 0.064, 0.064);
    box(p, brass, x, y, z + 0.049, 0.049, 0.039, 0.011);
  }
  textile(p, m, 16, 12, (u, t) => {
    const strain = Math.sin(t * Math.PI) * Math.sin(u * Math.PI);
    return [(u - 0.5) * 2.156 * t, 1.821 - 1.716 * t, -1.191 + 0.057 * strain, strain];
  });
  const bag = group(p, -0.164, 0.102, 0.028);
  bag.rotation.y = 0.023;
  round(bag, 0x263a3c, 0, 0.047, 0, 0.829, 0.094, 1.932, 0.042);
  // Padded baffles, rolled foot end, zipper tape and pillow.
  for (let i = 0; i < 10; i++) {
    const width = 0.677 + 0.109 * Math.sin(0.36 * i);
    round(bag, 0xa34b24, 0, 0.121, (i - 3.5) * 0.159, width, 0.138 + 0.012 * Math.sin(2 * i), 0.173, 0.067);
  }
  wire(
    bag,
    0x3b302a,
    line.map((t) => [0.337 + 0.04 * Math.sin(t * Math.PI), 0.141, -0.593 + 1.523 * t]),
    0.011,
  );
  round(bag, 0xb6a991, 0, 0.163, -0.737, 0.617, 0.175, 0.386, 0.081).rotation.y = -0.135;
  for (const s of sides) {
    const boot = group(p, 0.383 + s * 0.081, 0.101, 0.933);
    boot.rotation.y = 0.117 + s * 0.2;
    round(boot, black, 0, 0.019, 0, 0.142, 0.041, 0.297, 0.016);
    round(boot, 0x644735, 0, 0.068, 0, 0.136, 0.102, 0.282, 0.045);
    cyl(boot, 0x644735, 0, 0.148, -0.059, 0.069, 0.168);
    cyl(boot, black, 0, 0.234, -0.059, 0.055, 0.008);
    for (let i = 0; i < 4; i++)
      box(boot, 0x9d8659, 0, 0.109 + i * 0.024, 0.007, 0.08, 0.009, 0.012).rotation.z =
        i % 2 ? 0.127 : -0.127;
  }
}

function wood(p, m) {
  shadow(p, m, 0, 0, 1.131, 0.835);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const drift = Math.cos(i * 5 + j * 7);
      const plank = group(p, 0.023 * drift, 0.047 + j * 0.091, (i - 1) * 0.163);
      plank.rotation.y = 0.041 * drift;
      box(plank, m.wood, 0, 0, 0, 0.793 + drift * 0.039, 0.088, 0.156);
      if (j === 2) {
        bolt(plank, -0.316, 0.046, 0, 0.009);
        box(plank, ivory, 0.268, 0.044, 0, 0.03, 0.004, 0.138).rotation.y = 0.33;
      }
    }
  for (const x of [-0.229, 0.18]) {
    for (const s of sides) box(p, tape, x, 0.139, 0.265 * s, 0.048, 0.278, 0.012);
    box(p, tape, x, 0.276, 0, 0.047, 0.014, 0.536);
    box(p, black, x, 0.274, 0.154, 0.061, 0.021, 0.055);
    box(p, zinc, x, 0.282, 0.154, 0.038, 0.015, 0.029);
  }
}

function metal(p, m) {
  shadow(p, m, 0, 0, 1.111, 0.786);
  for (let i = 0; i < 5; i++) {
    const slat = group(p, 0.014 * Math.cos(i), 0.026 + 0.05 * i, -0.019);
    slat.rotation.y = 0.121 * Math.sin(5 * i);
    box(slat, i === 3 ? m.oxide : m.steel, 0, -0.016, 0, 0.811 - i * 0.017, 0.016, 0.413);
    for (const s of sides) box(slat, m.steel, 0, 0.006, s * 0.201, 0.811 - i * 0.017, 0.038, 0.014);
  }
  const sleeve = new T.CylinderGeometry(1, 1, 1, 12, 1, true);
  for (const s of [-1, 0, 1]) {
    const y = 0.316,
      z = s * 0.137 - 0.017;
    const x = 0.326 + 0.045 * s;
    mesh(p, sleeve, s === 0 ? m.oxide : m.steel, 0, y, z, 0.064, x * 2, 0.064).rotation.z = Math.PI / 2;
    for (const end of sides) {
      cyl(p, zinc, end * x, y, z, 0.064, 0.012).rotation.z = Math.PI / 2;
      cyl(p, black, end * (x + 0.007), y, z, 0.052, 0.006).rotation.z = Math.PI / 2;
    }
  }
  for (const x of [-0.161, 0.161]) {
    box(p, 0xe9522f, x, 0.378, -0.019, 0.045, 0.014, 0.447);
    for (const s of sides) box(p, 0xe9522f, x, 0.194, -0.019 + s * 0.223, 0.045, 0.377, 0.013);
    box(p, zinc, x, 0.386, -0.053, 0.063, 0.015, 0.043);
  }
}

function cloth(p, m) {
  shadow(p, m, 0, 0, 1.03, 0.751);
  for (let i = 0; i < 2; i++)
    round(
      p,
      i ? 0xd1b280 : 0x546557,
      0.021 * i,
      0.058 + 0.103 * i,
      0.006 * i,
      0.723,
      0.117,
      0.41,
      0.046,
    ).rotation.y = 0.018 * i;
  cyl(p, m.bundle, 0, 0.32, -0.007, 0.112, 0.755).rotation.z = Math.PI / 2;
  for (const s of sides) {
    for (let j = 0; j < 4; j++)
      cyl(
        p,
        j % 2 ? 0x48695d : 0x83917d,
        s * (0.38 + j * 0.003),
        0.32,
        -0.007,
        0.108 - j * 0.024,
        0.006,
      ).rotation.z = Math.PI / 2;
    const x = s * 0.217;
    for (const side of sides)
      wire(
        p,
        ivory,
        [
          [x, 0.02, side * 0.211],
          [x, 0.191, side * 0.213],
          [x, 0.241, side * 0.114],
          [x, 0.391, side * 0.095],
        ],
        0.013,
      );
    wire(
      p,
      ivory,
      [
        [x, 0.391, -0.095],
        [x, 0.432, -0.035],
        [x, 0.432, 0.035],
        [x, 0.391, 0.095],
      ],
      0.014,
    );
  }
  // The turquoise strap identifies salvaged cloth at a distance.
  cyl(p, 0x37bdb2, 0, 0.32, -0.007, 0.116, 0.107).rotation.z = Math.PI / 2;
  for (const side of sides) box(p, 0x37bdb2, 0, 0.106, 0.004 + side * 0.225, 0.103, 0.212, 0.019);
  box(p, brass, 0, 0.114, 0.237, 0.115, 0.041, 0.012);
  box(p, black, 0, 0.114, 0.245, 0.074, 0.016, 0.007);
}

const models = { wood, metal, cloth, bench, tent, still };
const sizes = { bench: [1.8, 1.2], still: [1.6, 1.6], tent: [2.4, 2.6], ...houseSizes };
function place(o, b) {
  o.position.set(b.x, b.y, b.z);
  o.rotation.y = b.yaw || 0;
}

// Keep a solid outline around major panels, a projected footprint and a
// chevron at the working face, even over dark ground or shallow water.
function outline(source, m, type, fill, fabric, line) {
  const p = new T.Group();
  const [w, d] = sizes[type];
  const x = w * 0.5,
    z = d * 0.5,
    y = type === 'roof' ? -eave + 0.027 : 0.027;
  const pts = [];
  if (type === 'tent') {
    for (const s of sides) {
      pts.push(
        v(-1.078, 0.105, s * 1.191),
        v(0, 1.821, s * 1.191),
        v(0, 1.821, s * 1.191),
        v(1.078, 0.105, s * 1.191),
      );
      pts.push(v(s * 1.078, 0.105, -1.191), v(s * 1.078, 0.105, 1.191));
    }
    pts.push(v(0, 1.821, -1.191), v(0, 1.821, 1.191));
  }
  for (const part of source.children) {
    if (part.material === m.shadow) continue;
    mesh(p, part.geometry, part.material === m.cloth ? fabric : fill, 0, 0, 0);
    if (part.material === m.trim || part.material === m.cloth) continue;
    const edges = new T.EdgesGeometry(part.geometry, 47);
    const a = edges.attributes.position;
    for (let i = 0; i < a.count; i += 2) {
      const start = v().fromBufferAttribute(a, i),
        end = v().fromBufferAttribute(a, i + 1);
      if (start.distanceToSquared(end) > 0.095 ** 2) pts.push(start, end);
    }
    edges.dispose();
  }
  for (const s of sides) {
    pts.push(v(s * x, y, -z), v(s * x, y, z), v(-x, y, s * z), v(x, y, s * z));
    pts.push(v(s * 0.21, y, z + 0.036), v(0, y, z + 0.211));
    if (type === 'roof') for (const end of sides) pts.push(v(s * x, y, end * z), v(s * x, 0, end * z));
  }
  const boundary = new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), line);
  boundary.renderOrder = 11;
  p.add(boundary);
  return p;
}

export function campArt(scene) {
  const m = materials(),
    prototypes = new Map(),
    ghosts = new Map(),
    piles = new Map();
  const camp = group(scene);
  const buildings = group(camp);
  const fill = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.265 });
  const fabric = fill.clone();
  fabric.side = T.DoubleSide;
  fabric.forceSinglePass = true;
  const line = new T.LineBasicMaterial({ transparent: true, opacity: 0.93, depthWrite: false });
  const gauges = [],
    doors = [];
  const water = new T.MeshStandardMaterial({
    color: 0x43babb,
    roughness: 0.21,
    metalness: 0.26,
    emissive: 0x0c3e44,
  });
  let ghost = null;
  function template(type) {
    if (!prototypes.has(type)) {
      const p = new T.Group();
      if (houseModels[type]) {
        m.house ??= houseMaterials();
        houseModels[type](p, m.house);
      } else models[type](p, m);
      prototypes.set(type, pack(p, m));
    }
    return prototypes.get(type);
  }
  // A pickup changes the instance count and matrices, never the resources'
  // geometry. Only growth beyond the current capacity replaces a buffer.
  const dummy = new T.Object3D();
  let bundles = [],
    anchor = null;
  function nearBundles(p) {
    anchor = { x: p.x, z: p.z };
    const nodes = bundles.filter((b) => (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < 95 ** 2);
    for (const type of ['wood', 'metal', 'cloth']) {
      const live = nodes.filter((n) => n.type === type);
      let pile = piles.get(type);
      if (live.length && (!pile || live.length > pile.capacity)) {
        if (pile)
          for (const o of pile.parts) {
            o.removeFromParent();
            o.dispose();
          }
        const capacity = Math.max(8, live.length);
        const parts = template(type).children.map((src) => {
          const o = new T.InstancedMesh(src.geometry, src.material, capacity);
          o.castShadow = src.castShadow;
          o.receiveShadow = src.receiveShadow;
          camp.add(o);
          return o;
        });
        piles.set(type, (pile = { capacity, parts }));
      }
      if (!pile) continue;
      live.forEach((b, i) => {
        place(dummy, b);
        dummy.updateMatrix();
        for (const o of pile.parts) o.setMatrixAt(i, dummy.matrix);
      });
      for (const o of pile.parts) {
        o.visible = live.length > 0;
        o.count = live.length;
        o.instanceMatrix.needsUpdate = true;
        o.boundingSphere = null;
      }
    }
  }
  function sync(p, nodes) {
    bundles = nodes;
    nearBundles(p);
    buildings.clear();
    gauges.length = doors.length = 0;
    for (const b of p.builds) {
      const model = template(b.type).clone();
      place(model, b);
      buildings.add(model);
      if (b.type === 'door') {
        const leaf = template('slider').clone();
        leaf.position.x = b.open ? bay + 0.02 : 0;
        model.add(leaf);
        doors.push({ b, leaf });
      }
      if (b.type === 'still') {
        const level = cyl(model, water, -0.011, 0.5, 0.389, 0.018, 0.59);
        const drop = ball(model, water, -0.219, 0.53, 0.589, 0.011, 0.018, 0.011);
        level.castShadow = drop.castShadow = false;
        gauges.push({ b, model, level, drop });
      }
    }
  }
  function preview(type, position, ok) {
    if (ghost) ghost.visible = false;
    if (!type) {
      ghost = null;
      return;
    }
    if (!ghosts.has(type)) {
      const model = outline(template(type), m, type, fill, fabric, line);
      ghosts.set(type, model);
      camp.add(model);
    }
    ghost = ghosts.get(type);
    place(ghost, position);
    fill.color.setHex(ok ? 0x4ae4b2 : 0xf44434);
    fabric.color.copy(fill.color);
    line.color.setHex(ok ? 0x98ffe1 : 0xff7356);
    ghost.visible = true;
  }
  function tick(t, dt, p) {
    if (!anchor || (anchor.x - p.x) ** 2 + (anchor.z - p.z) ** 2 > 14 ** 2) nearBundles(p);
    for (const o of buildings.children) {
      const r2 = (p.x - o.position.x) ** 2 + (p.z - o.position.z) ** 2;
      o.visible = r2 < 96 ** 2;
    }
    for (const { b, leaf } of doors) {
      const dx = (b.open ? bay + 0.02 : 0) - leaf.position.x;
      leaf.position.x += T.MathUtils.clamp(dx, -dt * 4.5, dt * 4.5);
    }
    // The sight tube fills during the same minute as the gameplay timer.
    // A bead detaches from the tap and accelerates into the tin mug.
    for (const { b, level, drop, model } of gauges) {
      if (!model.visible) continue;
      const remaining = Math.max(0, (b.ready || 0) - t);
      const fill = T.MathUtils.clamp(1 - remaining / 60, 0.01, 1);
      level.scale.y = 0.59 * fill;
      level.position.y = 0.501 + level.scale.y * 0.5;
      const age = t % 0.71;
      drop.visible = remaining > 0 && age < 0.147;
      if (drop.visible) drop.position.y = 0.523 - 4.905 * age * age;
    }
  }
  return { sync, preview, tick };
}

// Shared construction tools for the supply post and portable camp.
export { materials as campMaterials, pack as bakeCamp, textile, shadow, round };
