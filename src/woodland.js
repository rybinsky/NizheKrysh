import * as T from 'three';
import { sequence, woodlandMaterials } from './botany.js';

const Y = new T.Vector3(0, 1, 0);
const V = (x, y, z) => new T.Vector3(x, y, z);
const radius = (a, d, y) => V(Math.cos(a) * d, y, Math.sin(a) * d);

// Append only continuous, indexed strips. Position, UV and tint stay in the
// same order for bark, bent branch surfaces and the individual fern leaves.
function surface() {
  const pos = [],
    uv = [],
    colors = [],
    index = [],
    normals = [],
    sway = [];
  function put(p, u, v, c, f = 0, n) {
    pos.push(...p);
    uv.push(u, v);
    colors.push(...c);
    sway.push(f);
    if (n) normals.push(...n);
  }
  function connect(n) {
    const last = sway.length - 1;
    for (let i = last - n + 1; i < last; i++) {
      index.push(i - n, i - n + 1, i, i, i - n + 1, i + 1);
    }
  }
  function geometry() {
    const g = new T.BufferGeometry();
    for (const [name, a, size] of [
      ['position', pos, 3],
      ['uv', uv, 2],
      ['color', colors, 3],
      ['flex', sway, 1],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(a, size));
    g.setIndex(index);
    if (normals.length) g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    else g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  return { put, connect, geometry };
}

function sprays(crown, fir, detail) {
  // The normal field follows the outside of a tuft rather than the flat
  // tangent plane of a single needle. Curvature is geometry in both axes.
  return function spray(base, tip, angle, width, roll, drop, shade, slot, far = false) {
    const direction = tip.clone().sub(base).normalize();
    const across = radius(angle + Math.PI / 2, 1, 0).applyAxisAngle(direction, roll);
    const n = direction.clone().cross(across).normalize();
    const cols = detail === 0 && !far ? 3 : 2,
      rows = far ? 2 : detail === 0 ? 4 : 3;
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1),
        center = base.clone().lerp(tip, t);
      center.y -= drop * Math.sin(t * Math.PI);
      const half = width * (t === 0 ? 0.56 : 1);
      for (let i = 0; i < cols; i++) {
        const k = (2 * i) / (cols - 1) - 1;
        const p = center
          .clone()
          .addScaledVector(across, k * half)
          .addScaledVector(n, Math.abs(k) * t * half * 0.24);
        const normal = radius(angle, 0.52, 0.67 + t * 0.32)
          .addScaledVector(across, k * 0.65)
          .addScaledVector(direction, t * 0.34)
          .normalize();
        const lum = shade * (0.61 + 0.55 * t + 0.11 * k);
        crown.put(
          p,
          ((slot % 2) + 0.008 + (0.984 * i) / (cols - 1)) * 0.5,
          (fir ? 0.5 : 0) + (0.008 + 0.984 * t) * 0.5,
          [lum, lum, lum],
          t,
          normal,
        );
      }
      if (j) crown.connect(cols);
    }
  };
}

export function shrubModel() {
  const foliage = surface(),
    random = sequence(2948);
  const spray = sprays(foliage, false, 1);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.399 + 0.22 * random();
    const d = 0.22 + 0.48 * random(),
      h = 1.08 - d * 0.51 - 0.31 * random();
    const tip = radius(a, d, h);
    const root = radius(a, 0.047, -0.042);
    spray(root, tip, a, 0.26, i % 2 ? 0.91 : -0.91, 0.036, 0.91, i);
    for (let j = 0; j < 5; j++) {
      const stem = root.clone().lerp(tip, 0.19 + j * 0.137);
      const b = a + (j % 2 ? -1 : 1) * (0.76 + random());
      spray(
        stem,
        stem.clone().add(radius(b, 0.15 + 0.25 * random(), 0.086 + 0.22 * random())),
        b,
        0.228,
        (i + j) % 2 ? 0.73 : -0.73,
        0.021,
        0.59 + 0.104 * j,
        j,
      );
    }
  }
  return foliage.geometry();
}

// Each variant has one skeleton for all viewing distances. A lower level
// removes twigs and inner folds, never the main forks or the lean of a tree.
export function treeModel(variant, detail = 0) {
  const wood = surface(),
    crown = surface(),
    fir = variant < 2;
  const seed = 7397 + variant * 1854,
    random = sequence(seed);
  const lean = variant % 2 ? 0.059 : -0.026;
  const trunk = (t) => V(lean * t * t + 0.005 * Math.sin(t * 8), t, Math.sin(t * 5) * 0.013 * t);
  function tube(path, radii, segments, bark) {
    let tangent = V(1, 0, 0),
      length = 0;
    for (let j = 0; j < path.length; j++) {
      const p = path[j],
        axis = path[Math.min(path.length - 1, j + 1)]
          .clone()
          .sub(path[Math.max(0, j - 1)])
          .normalize();
      tangent.addScaledVector(axis, -axis.dot(tangent));
      if (tangent.lengthSq() < 0.001) tangent.crossVectors(axis, Y);
      tangent.normalize();
      const side = axis.clone().cross(tangent);
      if (j) length += path[j - 1].distanceTo(p);
      for (let k = 0; k <= segments; k++) {
        const u = k / segments,
          angle = u * Math.PI * 2;
        const r =
          radii[j] * (1 + 0.078 * Math.sin(angle * 5 + j * 0.723) + 0.051 * Math.cos(angle * 3 - j * 0.28));
        const q = p
          .clone()
          .addScaledVector(tangent, Math.cos(angle) * r)
          .addScaledVector(side, Math.sin(angle) * r);
        const ao = 0.42 + 0.58 * T.MathUtils.smoothstep(q.y, -0.004, 0.132);
        wood.put(
          q,
          u * Math.min(1, 61 * radii[0]),
          length * 9,
          bark.map((x) => x * ao),
        );
      }
      if (j) wood.connect(segments + 1);
    }
  }
  const bark = fir ? [1.78, 1.76, 1.67] : variant === 2 ? [3.15, 3.21, 3.28] : [2.51, 2.57, 2.49];
  const rings =
    detail === 0
      ? [-0.018, 0.006, 0.036, 0.105, 0.23, 0.35, 0.48, 0.63, 0.78, 0.91, 0.984]
      : detail === 1
        ? [-0.009, 0.04, 0.21, 0.46, 0.72, 0.98]
        : [0, 0.52, 0.98];
  tube(
    rings.map(trunk),
    rings.map((t) => 0.016 * (1 - 0.93 * t) + 0.014 * Math.exp(-Math.abs(t) * 45)),
    [11, 7, 4][detail],
    bark,
  );
  if (!detail) {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39,
        d = 0.063 + 0.045 * Math.abs(Math.sin(a));
      tube(
        [V(0, 0.055, 0), radius(a, 0.026, 0.011), radius(a + 0.25, d * 0.63, 0.004), radius(a, d, -0.006)],
        [0.009, 0.012, 0.007, 0.002],
        5,
        bark,
      );
    }
  }
  const spray = sprays(crown, fir, detail);
  const count = fir ? (variant ? 63 : 77) : variant === 2 ? 29 : 35;
  for (let i = 0; i < count; i++) {
    const u = i / count,
      a = i * 2.39996 + random() * 0.68;
    const start = fir ? (variant ? 0.26 : 0.145) : variant === 2 ? 0.215 : 0.303;
    const k = start + u * (0.963 - start) + random() * 0.017;
    const base = trunk(k);
    const reach =
      (fir ? 0.019 + 0.221 * (1 - u) ** 0.81 : 0.038 + 0.195 * Math.sin(0.68 + u * 2.43)) *
      (0.62 + 0.55 * random());
    const rise = fir
      ? reach * (u * 0.52 - 0.29 + 0.27 * random())
      : Math.min(1.02 - k, 0.13 + 0.154 * random());
    const mid = base.clone().add(radius(a, reach * 0.51, rise * 0.42 + (fir ? -0.023 : 0.045)));
    const tip = base.clone().add(radius(a + 0.12 * (random() - 0.5), reach, rise));
    const scale = 0.74 + random() * 0.46;
    const shadow = (0.74 + 0.38 * u) * scale;
    if (detail === 2) {
      if (i % 3 !== 0) continue;
      const end = tip.clone().add(radius(a, 0.05, 0.047));
      spray(base, end, a, fir ? 0.13 : 0.187, i % 2 ? 0.67 : -0.54, 0.008, shadow, i, true);
      continue;
    }
    if (!detail || i % 2 === 0)
      tube([base, mid, tip], [fir ? 0.0043 : 0.0079, 0.0031, 0.00072], detail ? 3 : 5, bark);
    if (!detail && i % 4 === 1) {
      const snag = trunk(k * 0.92);
      tube(
        [
          snag,
          snag.clone().add(radius(a + 0.49, 0.049, -0.021)),
          snag.clone().add(radius(a + 0.66, 0.078, -0.011)),
        ],
        [0.0033, 0.0016, 0.0004],
        4,
        bark,
      );
    }
    const twigs = sequence(i * 103 + seed);
    const n = fir ? 5 : 9;
    const taper = fir ? 1 - 0.49 * u * u : 1;
    const width = (fir ? 0.037 : 0.064) * scale * taper;
    const size = (fir ? 0.08 : 0.104) * scale * taper;
    spray(
      mid,
      tip.clone().add(radius(a, 0.044 * taper, fir ? 0.012 + 0.04 * u : 0.038)),
      a,
      width * (detail ? 1.74 : 1.16),
      i % 2 ? 0.44 : -0.53,
      fir ? 0.02 : 0.012,
      shadow,
      i,
    );
    for (let j = 0; j < n; j++) {
      const t = 0.06 + (0.88 * j) / n;
      const side = j % 2 ? -1 : 1;
      const stem = t < 0.5 ? base.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, 2 * t - 1);
      const b = a + side * (1.12 - 0.34 * t + (twigs() - 0.5) * 0.68);
      const lift = (fir ? -0.45 : 0.24) + twigs() * (fir ? 0.66 : 1.03);
      const run = size * (0.72 + 0.46 * twigs()) * (1 - 0.26 * t);
      const end = stem.clone().add(radius(b, run, run * lift));
      const roll = side * (0.18 + 0.98 * twigs());
      if (detail && j % 3 !== 0) continue;
      spray(
        stem,
        end,
        b,
        width * (detail ? 1.57 : 1),
        roll,
        size * (fir ? 0.129 : -0.025),
        shadow * (0.77 + 0.26 * t),
        i + j,
      );
      if (!detail && !fir && j % 2) {
        const fork = stem.clone().lerp(end, 0.4);
        tube([stem, fork, end], [0.0026, 0.0012, 0.0005], 3, bark);
        const low = fork.clone().add(radius(b - 0.52, 0.061, -0.052));
        spray(fork, low, b - 0.52, width * 0.83, -roll, 0.011, shadow * 0.92, i);
      }
    }
  }
  return [wood.geometry(), crown.geometry()];
}

const variants = new Map();
function shapes(variant, lod) {
  const id = variant * 3 + lod;
  if (!variants.has(id)) variants.set(id, treeModel(variant, lod));
  return variants.get(id);
}
const colours = [
  [0.84, 1.26, 1.17],
  [1.04, 1.39, 1.13],
  [1.64, 1.91, 0.93],
  [4.02, 2.33, 0.81],
  [4.85, 1.37, 0.6],
  [3.18, 2.46, 0.82],
];
// Rebuild the instance lists only on moving several metres. Hysteresis
// prevents detail toggling at a boundary. Shadows reuse the same geometry.
export function forest(root, trees, level = 1.25, origin = { x: 0, z: 0 }) {
  const mat = woodlandMaterials(),
    groups = [],
    matrix = new T.Object3D(),
    c = new T.Color();
  for (const [x, z, h, a, t, y = level] of trees) {
    const needle = t < 0.29,
      v = (needle ? 0 : 2) + Number(Math.sin(x * 71 + z * 47) > 0.03);
    const id = needle ? v : 2 + Math.min(3, Math.floor(((t - 0.29) * 4) / 0.71));
    matrix.position.set(x, y, z);
    matrix.rotation.set(0.027 * Math.sin(x * 49), a, 0.032 * Math.sin(z * 19), 'YXZ');
    const spread = h * ((needle ? 1.04 : 1.31) + 0.326 * Math.sin(x * 9 + z * 12));
    matrix.scale.set(spread, h, spread * (0.99 + 0.15 * Math.sin(x + z)));
    matrix.updateMatrix();
    const color = c.fromArray(colours[id]).multiplyScalar(1 + 0.18 * Math.sin(x * 5.32 - z * 0.73));
    (groups[v] ??= []).push({
      x: x + origin.x,
      z: z + origin.z,
      matrix: matrix.matrix.clone(),
      color: color.clone(),
      lod: -1,
    });
  }
  let lastX = Infinity,
    lastZ = Infinity;
  const batches = groups
    .map((items, k) => {
      const levels = [0, 1, 2].map((lod) =>
        shapes(k, lod).map((g, i) => {
          const b = new T.InstancedMesh(g, i ? mat.leaves : mat.wood, items.length);
          b.name = (i ? 'Крона' : 'Ствол') + ' ' + k + ' · ' + lod;
          b.count = 0;
          b.visible = false;
          b.castShadow = lod !== 2;
          b.receiveShadow = true;
          b.customDepthMaterial = mat.depth[i];
          b.instanceMatrix.setUsage(T.DynamicDrawUsage);
          root.add(b);
          return b;
        }),
      );
      return { items, levels };
    })
    .filter(Boolean);
  return (p) => {
    if ((p.x - lastX) ** 2 + (p.z - lastZ) ** 2 < 6.25) return;
    lastX = p.x;
    lastZ = p.z;
    for (const { items, levels } of batches) {
      for (const pair of levels) for (const b of pair) b.count = 0;
      for (const tree of items) {
        const d = (p.x - tree.x) ** 2 + (p.z - tree.z) ** 2;
        if (d > 340 * 340) continue;
        const lod = d < (tree.lod === 0 ? 40 : 34) ** 2 ? 0 : d < (tree.lod === 1 ? 98 : 90) ** 2 ? 1 : 2;
        tree.lod = lod;
        const [wood, leaves] = levels[lod];
        wood.setMatrixAt(wood.count++, tree.matrix);
        leaves.setColorAt(leaves.count, tree.color);
        leaves.setMatrixAt(leaves.count++, tree.matrix);
      }
      for (const pair of levels)
        for (const b of pair) {
          b.visible = !!b.count;
          if (!b.visible) continue;
          b.instanceMatrix.clearUpdateRanges();
          b.instanceMatrix.addUpdateRange(0, b.count * 16);
          b.instanceMatrix.needsUpdate = true;
          if (b.instanceColor) {
            b.instanceColor.clearUpdateRanges();
            b.instanceColor.addUpdateRange(0, b.count * 3);
            b.instanceColor.needsUpdate = true;
          }
          b.computeBoundingSphere();
        }
    }
  };
}

// Five draws per tuft keep the roadside and island layout stable for saves.
// The feet are below turf level. Lit tips and shaded roots soften the join.
export function grassTuft(random, count = 18) {
  const blades = surface();
  for (let i = 0; i < count; i++) {
    const x = (random() - 0.5) * 1.67,
      z = (random() - 0.5) * 1.67,
      h = 0.18 + random() * 0.31,
      hue = random(),
      a = random() * Math.PI * 2;
    const [u0, u1, v0, v1] = i % 3 ? [0.196, 0.489, 0.112, 0.251] : [0.576, 0.802, 0.143, 0.251];
    const w = h * (0.91 + 0.29 * hue);
    const normal = radius(a, 0.45, 0.88).normalize();
    for (let j = 0; j <= 2; j++) {
      const t = j * 0.5,
        lum = 0.46 + 2.02 * t;
      const center = radius(a, 0.44 * h * t * t, h * t - 0.025).add(V(x, 0, z));
      for (let s of [-1, 1]) {
        blades.put(
          center.clone().add(radius(a + 1.57, w * s, 0)),
          s < 0 ? u0 : u1,
          v0 + (v1 - v0) * t,
          [lum * (0.98 + 0.55 * hue), lum, lum * 0.82],
          t * t * 10,
          normal,
        );
      }
      if (j) blades.connect(2);
    }
  }
  return blades.geometry();
}

// Radial rosettes. Young fronds stand upright in the centre while older
// fronds arch outwards under their own weight and twist around the midrib.
export function fernModel(seed) {
  const plant = surface(),
    random = sequence(seed);
  const samples = [
    [0.079, 0.238, 0.04, 0.9],
    [0.29, 0.464, 0.231, 0.981],
    [0.71, 0.864, 0.101, 0.901],
  ];
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4 + random() * 0.44,
      k = i / 12,
      len = 0.46 + random() * 0.24;
    const [u0, u1, v0, v1] = samples[i % 3],
      twist = random() - 0.5;
    for (let j = 0; j <= 6; j++) {
      const t = j / 6,
        tilt = (1 - k) * t,
        bend = a + twist * t;
      const center = radius(
        bend,
        len * t * (0.2 + 0.72 * tilt + 0.26 * (1 - k)),
        len * t * (1.34 - 0.92 * tilt) - 0.048,
      );
      const light = 0.61 + t * 1.31 + k * 0.57;
      for (let s of [-1, 0, 1]) {
        const n = radius(bend, -0.89 + 1.12 * tilt, 0.72)
          .add(radius(bend + 1.57, s * 0.38, 0))
          .normalize();
        const p = center
          .clone()
          .add(radius(bend + 1.57, len * s * 0.14, len * t * (Math.abs(s) * 0.031 + twist * 0.13 * s)));
        plant.put(
          p,
          u0 + (s + 1) * 0.5 * (u1 - u0),
          v0 + (v1 - v0) * t,
          [light * 1.14, light, light * 0.83],
          8 * t * t,
          n,
        );
      }
      if (j) plant.connect(3);
    }
  }
  return plant.geometry();
}
