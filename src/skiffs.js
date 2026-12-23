import * as T from 'three';
import { group, mesh, rod, cyl, box, batch, v, canvas, TAU } from './model.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { wire, surface, halo } from './textures.js';
import { height } from './hydrodynamics.js';

// Two tethered boats. The mooring holds the bow, the stern rides the passing wake.
export function moorSkiff(scene, x, z, side, { wood, bar, tar, warm }, powered = false, index = 1) {
  if (powered) return workboat(scene, x, z, { wood, bar, tar, warm }, index);
  const root = group(scene, x, 0, z);
  const paint = surface(2, side < 0 ? 0x388883 : 0xb15230, 0.71, 0.06);
  paint.side = T.DoubleSide;
  const shell = [],
    uv = [],
    faces = [];
  const rim = new T.CatmullRomCurve3(
    [
      v(0, 0.78, -2.54),
      v(0.57, 0.61, -1.65),
      v(0.84, 0.5, -0.44),
      v(0.86, 0.5, 0.64),
      v(0.74, 0.535, 1.79),
      v(0.59, 0.59, 2.08),
      v(-0.59, 0.59, 2.08),
      v(-0.74, 0.535, 1.79),
      v(-0.86, 0.5, 0.64),
      v(-0.84, 0.5, -0.44),
      v(-0.57, 0.61, -1.65),
    ],
    true,
  ).getSpacedPoints(64);
  for (const [i, p] of rim.entries()) {
    for (const [j, [w, h]] of [
      [1, 1],
      [0.91, 0.28],
      [0.72, -0.32],
      [0, -0.4],
    ].entries()) {
      shell.push(p.x * w, p.y * h, p.z * w);
      uv.push(i / 64, j / 3);
      const n = i * 4 + j;
      if (j && i) faces.push(n - 5, n - 1, n, n - 5, n, n - 4);
    }
  }
  const hull = new T.BufferGeometry();
  hull.setAttribute('position', new T.Float32BufferAttribute(shell, 3));
  hull.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  hull.setIndex(faces);
  hull.computeVertexNormals();
  mesh(root, hull, paint, 0, 0, 0);
  wire(
    root,
    wood,
    rim.map((p) => p.toArray()),
    0.052,
  );
  wire(
    root,
    tar,
    rim.map((p) => [p.x * 0.974, p.y - 0.1, p.z * 0.974]),
    0.027,
  );
  for (let i = -3; i <= 3; i++)
    box(root, wood, i * 0.161, 0.168, 0.26, 0.154, 0.052, 3.38 - 0.32 * Math.abs(i));
  for (let j of [-1.19, 0, 1.32]) box(root, wood, 0, 0.414, j, j < 0 ? 1.31 : 1.53, 0.097, 0.33);
  for (let k of [-1, 1]) {
    rod(root, wood, [k * 0.37, 0.52, -1.45], [k * 0.57, 0.53, 1.15], 0.036);
    box(root, wood, k * 0.58, 0.53, 1.35, 0.146, 0.046, 0.73).rotation.y = k * 0.076;
    cyl(root, bar, k * 0.84, 0.54, 0.32, 0.04, 0.24);
  }
  cyl(root, tar, 0, 0.506, -1.19, 0.143, 0.106);
  cyl(root, warm, 0, 0.703, -1.19, 0.091, 0.289);
  cyl(root, bar, 0, 0.88, -1.19, 0.15, 0.083);
  halo(root, 0, 0.703, -1.19, 2.7, 0xff8733, 0.85);
  batch(root);
  const line = rod(scene, wood, [0, 0, 0], [0, 1, 0], 0.023);
  const anchor = v(x + side * 1.68, 1.12, z - 2.31),
    up = v(0, 1, 0),
    tip = v(),
    dir = v();
  let swell = 0;
  return (t, dt, b) => {
    const d = Math.hypot(x - b.x, z - b.z);
    swell = Math.max(
      swell * Math.exp(-dt * 0.83),
      Math.min(1, Math.abs(b.speed) * 0.11) * Math.max(0, 1 - d / 17),
    );
    const rock = swell * Math.sin(t * 4.1 + side);
    root.position.y = height(x, z, t) + rock * 0.086;
    root.rotation.set(
      (height(x, z - 1.7, t) - height(x, z + 1.7, t)) / 3.4,
      0.056 * Math.sin(0.72 * t + side),
      0.52 * (height(x + 0.8, z, t) - height(x - 0.8, z, t)) + 0.19 * rock,
    );
    tip.set(0, 0.78, -2.54).applyQuaternion(root.quaternion).add(root.position);
    dir.subVectors(tip, anchor);
    line.position.lerpVectors(tip, anchor, 0.5);
    line.scale.y = dir.length();
    line.quaternion.setFromUnitVectors(up, dir.normalize());
  };
}

// Shared seating and stowage stations, individually rigged for each trade.
// Keep the central well, midship seat (0), tiller seat (+1.32) and the
// forward cargo bay (-.62) open, including when carrying both freight cases.
const fleetStyles = [
  null,
  { name: 'КЛЁВ', number: '12', color: 0x538968, trim: 0xebc484, beam: 0.85, bow: 0.52, rise: 0.753 },
  { name: 'МАЯК', number: '31', color: 0xf6ba39, trim: 0x34393a, beam: 0.878, bow: 0.77, rise: 0.734 },
  { name: 'ДОЗОР', number: '04', color: 0x34537c, trim: 0xece7ce, beam: 0.807, bow: 0.592, rise: 0.855 },
  { name: 'СТРИЖ', number: '26', color: 0x599eca, trim: 0xffe2a0, beam: 0.852, bow: 0.638, rise: 0.895 },
  { name: 'ПУЛЬС', number: '09', color: 0xf2efdd, trim: 0xe85325, beam: 0.864, bow: 0.713, rise: 0.773 },
];
const signs = [-1, 1];
const zinc = 0x979e9e,
  ink = 0x222a2b,
  ochre = 0xdc8c26,
  orange = 0xea5723,
  rope = 0xc6aa81,
  ivory = 0xf5e6c8,
  red = 0xb63822;
const rounded = (p, m, x, y, z, w, h, d, r) => mesh(p, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z);
const tube = new T.CylinderGeometry(1, 1, 1, 7, 1, true);
const up = v(0, 1, 0);
function rail(p, m, a, b, r = 0.018) {
  const start = v(...a),
    dir = v(...b).sub(start);
  const mid = start.addScaledVector(dir, 0.5);
  const o = mesh(p, tube, m, mid.x, mid.y, mid.z, r, dir.length(), r);
  o.quaternion.setFromUnitVectors(up, dir.normalize());
  return o;
}

function plates(style) {
  const map = canvas(512, 128, (c, w, h) => {
    c.fillStyle = '#202b2a';
    c.fillRect(0, 0, w, h);
    c.lineWidth = 4;
    c.strokeStyle = '#cbbca0';
    c.strokeRect(6, 6, w - 12, h - 12);
    c.textAlign = 'center';
    c.fillStyle = '#f9eed3';
    c.font = '900 90px Arial';
    c.fillText(style.name + '  ' + style.number, 256, 95, 457);
    for (let i = 0; i < 680; i++) {
      c.fillStyle = i % 3 ? '#91502d66' : '#a6987048';
      c.fillRect((i * 7.736) % 512, (i * 27.7) % 128, 2 + (i % 4), 1 + (i % 2));
    }
    for (const x of [17, 495])
      for (const y of [19, 109]) {
        c.fillStyle = '#d9d4be';
        c.fillRect(x - 4, y - 4, 8, 8);
      }
  });
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.59,
    metalness: 0.13,
    emissiveMap: map,
    emissive: 0x453e32,
  });
}

// Bake static fittings by finish before attachment to the rocking hull.
// Merging also keeps the tiny bolts and rope windings out of the scene graph.
function consolidate(p) {
  p.updateMatrixWorld();
  const trim = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.26 });
  const groups = new Map();
  p.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material.map || o.material.transparent || o.material.isMeshBasicMaterial ? o.material : trim;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, k) => k));
    if (m === trim) {
      const shades = new Float32Array(3 * n);
      for (let j = 0; j < n; j++) o.material.color.toArray(shades, 3 * j);
      g.setAttribute('color', new T.BufferAttribute(shades, 3));
    }
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(g);
  });
  p.clear();
  for (const [m, list] of groups) {
    const geo = mergeGeometries(list);
    const obj = mesh(p, geo, m, 0, 0, 0);
    if (m.transparent) obj.receiveShadow = obj.castShadow = false;
    for (const g of list) g.dispose();
  }
}

function hullShell(p, m, id, style) {
  const { beam, bow, rise, trim } = style;
  const path = new T.CatmullRomCurve3(
    [
      v(0, rise, -2.49),
      v(bow, 0.627, -1.508),
      v(beam - 0.045, 0.52, -0.649),
      v(beam, 0.52, 0.04),
      v(beam, 0.52, 0.67),
      v(0.767, 0.545, 1.575),
      v(0.665, 0.575, 2.01),
      v(0.51, 0.577, 2.084),
      v(-0.51, 0.577, 2.084),
      v(-0.665, 0.575, 2.01),
      v(-0.767, 0.545, 1.575),
      v(-beam, 0.52, 0.67),
      v(-beam, 0.52, 0.04),
      v(-beam + 0.045, 0.52, -0.649),
      v(-bow, 0.627, -1.508),
    ],
    true,
  );
  const outline = path.getPoints(60);
  const points = [],
    uv = [],
    indices = [];
  const breadth = id === 2 ? 0.953 : id === 3 ? 0.866 : 0.922;
  for (const [i, r] of outline.entries()) {
    for (const [k, [s, y]] of [
      [1, r.y],
      [breadth, 0.115],
      [0.71, -0.167],
      [0.009, -0.214],
    ].entries()) {
      points.push(r.x * s, y, r.z * s);
      uv.push(i / (outline.length - 1), 1 - k / 3);
      const n = i * 4 + k;
      if (k && i) indices.push(n - 5, n - 1, n, n - 5, n, n - 4);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  mesh(p, g, m.paint, 0, 0, 0);
  function edge(mat, drop, s, radius) {
    const curve = new T.CatmullRomCurve3(
      outline.slice(0, -1).map((a) => v(a.x * s, a.y - drop, a.z * s)),
      true,
    );
    mesh(p, new T.TubeGeometry(curve, 56, radius, 6, true), mat, 0, 0, 0);
  }
  edge(id === 1 ? m.wood : ink, 0.0, 1, id === 3 ? 0.078 : 0.045);
  edge(trim, 0.092, 0.987, 0.021);
  edge(ink, 0.334, 1 - (1 - breadth) * 0.75, 0.016);
  for (let i = -3; i <= 3; i++)
    box(p, id === 2 ? m.bar : m.wood, i * 0.163, 0.168, 0.26, 0.157, 0.052, 3.397 - 0.336 * Math.abs(i));
  for (const z of [-1.214, 0, 1.32]) {
    const w = z < 0 ? Math.min(1.217, bow * 2) : z > 0 ? 1.451 : 1.528;
    box(p, id === 3 ? m.bar : m.wood, 0, 0.408, z, w, 0.107, 0.334);
    if (z >= 0) {
      for (const s of signs) {
        box(p, ink, s * (w / 2 - 0.102), 0.302, z, 0.093, 0.224, 0.26);
        for (const a of signs) cyl(p, zinc, s * (w / 2 - 0.057), 0.462, z + 0.11 * a, 0.013, 0.008);
      }
    }
  }
  for (const s of signs) {
    for (const z of [-1.339, -0.987, 0.56, 1.597]) {
      const edgeX = z < -1 ? bow + 0.014 : z < 0 ? beam - 0.12 : z < 1 ? beam - 0.017 : 0.727;
      rail(p, m.bar, [s * 0.544, 0.165, z], [s * edgeX, z < 0 ? 0.581 : 0.5, z], 0.025);
    }
    // A sloped nameplate on each side and a smaller one on the cowling.
    const tilt = group(p, s * (beam - (1 - breadth) * 0.46 * beam + 0.019), 0.293, 0.312);
    tilt.rotation.set(0, (s * Math.PI) / 2, 0);
    mesh(tilt, new T.PlaneGeometry(0.733, 0.183), m.plate, 0, 0, 0).rotation.x =
      ((1 - breadth) * beam) / 0.405;
    for (const z of [-0.724, 1.49]) {
      const x = s * (z < 0 ? beam - 0.083 : 0.767);
      cyl(p, ink, x, 0.57, z, 0.025, 0.087);
      rail(p, zinc, [x, 0.612, z - 0.086], [x, 0.612, z + 0.086], 0.019);
    }
    if (id === 3 || id === 5) {
      // Sacrificial rub tubes with repair patches on the rescue and patrol hulls.
      wire(
        p,
        id === 3 ? ink : orange,
        [
          [s * 0.21, 0.688, -2.235],
          [s * bow, 0.55, -1.52],
          [s * (beam - 0.018), 0.435, -0.46],
          [s * beam, 0.435, 0.698],
          [s * 0.699, 0.47, 1.921],
        ],
        0.072,
      );
      for (const z of [-0.24, 0.83]) rail(p, trim, [s * beam, 0.438, z], [s * beam, 0.438, z + 0.046], 0.076);
    }
  }
  // Foredeck, combinational bow light and drain well behind the helm.
  const width = Math.min(0.842, 2 * bow - 0.33);
  box(p, m.wood, 0, 0.495, -1.58, width, 0.069, 0.47);
  cyl(p, ink, 0, 0.566, -1.724, 0.092, 0.081);
  cyl(p, m.warm, 0, 0.659, -1.724, 0.067, 0.119);
  cyl(p, ink, 0, 0.737, -1.724, 0.085, 0.037);
  for (const s of signs) rail(p, ink, [s * 0.064, 0.587, -1.77], [s * 0.064, 0.728, -1.77], 0.009);
  box(p, m.paint, 0, 0.352, 1.988, 1.236, 0.438, 0.114);
  for (const s of signs) box(p, m.bar, s * 0.183, 0.51, 2.016, 0.056, 0.277, 0.17);
}

function outboard(p, m, id) {
  const w = id === 3 ? 0.577 : id === 2 ? 0.505 : 0.458;
  box(p, m.bar, 0, 0.28, 2.248, 0.234, 0.822, 0.244);
  rounded(p, m.tar, 0, 0.795, 2.252, w, 0.511, 0.554, 0.105);
  rounded(p, m.paint, 0, 0.83, 2.252, w + 0.007, 0.193, 0.562, 0.052);
  mesh(p, new T.PlaneGeometry(0.407, 0.102), m.plate, 0, 0.839, 2.535);
  for (const s of signs) {
    for (let i = 0; i < 4; i++)
      box(p, zinc, s * (w * 0.5 + 0.005), 0.661 + i * 0.016, 2.244, 0.008, 0.006, 0.246);
    rail(p, m.bar, [s * 0.111, 0.582, 2.011], [s * 0.111, 0.481, 2.237], 0.026);
  }
  rail(p, ink, [0.065, 0.569, 2.097], [0.366, 0.694, 1.489], 0.035);
  rail(p, 0x4a4036, [0.326, 0.682, 1.563], [0.397, 0.695, 1.409], 0.039);
  rail(p, m.bar, [0, -0.051, 2.208], [0, -0.051, 2.475], 0.064);
}

function fishing(p, m) {
  // Two trolling rods splay away from the benches. Reels sit in deck sockets.
  for (const s of signs) {
    const foot = [s * 0.65, 0.429, 1.802],
      tip = [s * (s > 0 ? 1.008 : 0.916), s > 0 ? 2.18 : 1.966, 2.326];
    const at = (f) => foot.map((x, i) => x + (tip[i] - x) * f);
    rail(p, m.bar, foot, at(0.134), 0.039);
    rail(p, rope, at(0.106), at(0.274), 0.022);
    rail(p, ink, at(0.274), at(0.942), 0.012);
    rail(p, orange, at(0.938), tip, 0.009);
    const spool = at(0.235);
    cyl(p, zinc, spool[0] - 0.035 * s, spool[1], spool[2], 0.062, 0.041).rotation.z = Math.PI / 2;
    const end = [s * 0.856, 0.447, 2.138];
    rail(p, 0x85897e, tip, end, 0.0024);
    cyl(p, ivory, s * 0.88, 0.805, 2.178, 0.021, 0.099);
    cyl(p, orange, s * 0.88, 0.864, 2.178, 0.021, 0.041);
  }
  // A basket trap, buoy line and tea flask.
  for (const y of [0.541, 0.652, 0.776])
    mesh(p, new T.TorusGeometry(0.173, 0.011, 5, 18), rope, 0.34, y, -1.261).rotation.x = Math.PI / 2;
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10;
    cyl(p, 0x786344, 0.34 + 0.169 * Math.cos(a), 0.619, -1.261 + 0.169 * Math.sin(a), 0.008, 0.313);
  }
  cyl(p, 0x456554, -0.364, 0.624, -1.216, 0.068, 0.318);
  cyl(p, zinc, -0.364, 0.816, -1.216, 0.063, 0.072);
  rail(p, m.wood, [-0.678, 0.557, -0.84], [-0.772, 0.597, 1.427], 0.024);
  box(p, m.wood, -0.722, 0.542, -1.176, 0.153, 0.031, 0.518).rotation.y = -0.196;
}
function service(p, m) {
  // Folding davit, hoist line, hydraulic ram and hanging tackle.
  const x = -0.623;
  cyl(p, ink, x, 0.477, 1.701, 0.125, 0.105);
  cyl(p, ochre, x, 0.968, 1.701, 0.071, 0.958);
  rail(p, ochre, [x, 1.346, 1.701], [x, 1.842, 0.391], 0.061);
  rail(p, ink, [x, 0.789, 1.701], [x, 1.276, 1.257], 0.053);
  rail(p, zinc, [x, 1.268, 1.266], [x, 1.594, 0.977], 0.028);
  for (const [y, z] of [
    [1.355, 1.691],
    [1.834, 0.388],
  ])
    cyl(p, ink, x, y, z, 0.088, 0.157).rotation.z = Math.PI / 2;
  cyl(p, ink, x, 0.863, 1.855, 0.111, 0.226).rotation.z = Math.PI / 2;
  for (let i = 0; i < 7; i++)
    cyl(p, rope, x + 0.023 * (i - 3), 0.863, 1.855, 0.118, 0.018).rotation.z = Math.PI / 2;
  rail(p, rope, [x, 0.87, 1.962], [x, 1.452, 1.765], 0.009);
  rail(p, rope, [x, 1.452, 1.765], [x, 1.914, 0.372], 0.009);
  rail(p, rope, [x, 1.914, 0.372], [x, 1.206, 0.307], 0.009);
  box(p, ink, x, 1.193, 0.307, 0.093, 0.126, 0.089);
  wire(
    p,
    zinc,
    [
      [x, 1.141, 0.307],
      [x, 1.031, 0.297],
      [x, 1.036, 0.386],
      [x, 1.088, 0.382],
    ],
    0.014,
  );
  for (let i = 0; i < 3; i++) cyl(p, ink, x, 1.058 + i * 0.08, 1.701, 0.072, 0.035);
  rounded(p, red, 0.158, 0.614, -1.199, 0.594, 0.298, 0.318, 0.034);
  box(p, ink, 0.158, 0.686, -1.199, 0.606, 0.018, 0.331);
  for (const s of signs) {
    box(p, zinc, 0.158 + s * 0.174, 0.687, -1.025, 0.046, 0.078, 0.018);
    cyl(p, ink, 0.158 + s * 0.091, 0.798, -1.199, 0.012, 0.08);
  }
  box(p, ink, 0.158, 0.838, -1.199, 0.211, 0.024, 0.038);
  cyl(p, m.bar, -0.337, 0.648, -1.223, 0.107, 0.354);
  cyl(p, ochre, -0.337, 0.84, -1.223, 0.107, 0.031);
}

function patrol(p, m) {
  // A swept roll bar carries the signal lamps. The centre stays above the
  // seated skipper's sightline, with no bars crossing the camera at the helm.
  for (const s of signs) {
    rail(p, ink, [s * 0.697, 0.547, 1.808], [s * 0.618, 1.926, 1.975], 0.044);
    rail(p, ink, [s * 0.769, 0.513, 1.082], [s * 0.641, 1.596, 1.939], 0.023);
    for (const y of [0.793, 1.116, 1.443])
      cyl(p, zinc, s * (0.697 - (y - 0.547) * 0.057), y, 1.808 + (y - 0.547) * 0.121, 0.046, 0.035);
    rail(p, ink, [s * 0.771, 0.572, -0.677], [s * 0.437, 0.735, -1.931], 0.023);
    for (const [x, z] of [
      [0.724, -0.918],
      [0.55, -1.502],
    ])
      cyl(p, zinc, s * x, 0.609, z, 0.015, 0.152);
  }
  rounded(p, m.bar, 0, 1.933, 1.973, 1.348, 0.126, 0.164, 0.042);
  rail(p, ink, [0.544, 1.949, 1.958], [0.581, 2.518, 2.039], 0.009);
  cyl(p, ink, -0.265, 2.004, 1.972, 0.094, 0.041);
  cyl(p, ink, 0.265, 2.004, 1.972, 0.094, 0.041);
  // Forward searchlight with guard, battery and hand-held radio.
  box(p, ink, 0.291, 0.542, -1.217, 0.274, 0.143, 0.236);
  cyl(p, m.bar, 0.291, 0.741, -1.243, 0.155, 0.214).rotation.x = Math.PI / 2;
  cyl(p, m.warm, 0.291, 0.741, -1.354, 0.126, 0.014).rotation.x = Math.PI / 2;
  for (const y of [-0.071, 0, 0.071]) box(p, ink, 0.291, 0.741 + y, -1.374, 0.216, 0.008, 0.013);
  rounded(p, ink, -0.387, 0.601, -1.165, 0.129, 0.276, 0.142, 0.019);
  box(p, 0x89aa84, -0.387, 0.673, -1.089, 0.09, 0.053, 0.008);
  for (let j = 0; j < 4; j++) box(p, zinc, -0.387, 0.515 + j * 0.02, -1.091, 0.096, 0.007, 0.011);
  cyl(p, ink, -0.419, 0.841, -1.164, 0.011, 0.201);
}

function courier(p, m) {
  // Three-piece windshield with aluminium frame, canvas satchels and mail.
  const glass = new T.MeshStandardMaterial({
    color: 0x779ca5,
    transparent: true,
    opacity: 0.49,
    metalness: 0.42,
    roughness: 0.14,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const pts = [
    [-0.761, 0.555, -0.816],
    [-0.455, 0.659, -1.567],
    [0.455, 0.659, -1.567],
    [0.761, 0.555, -0.816],
  ];
  const top = pts.map(([x, y, z], i) => [x * 0.91, i === 0 || i === 3 ? 0.741 : 1.092, z + 0.188]);
  for (let i = 0; i < 4; i++) {
    rail(p, zinc, pts[i], top[i], 0.017);
    if (i === 3) continue;
    rail(p, ink, pts[i], pts[i + 1], 0.024);
    rail(p, zinc, top[i], top[i + 1], 0.019);
    const pane = new T.BufferGeometry();
    pane.setAttribute(
      'position',
      new T.Float32BufferAttribute([pts[i], top[i], top[i + 1], pts[i + 1]].flat(), 3),
    );
    pane.setIndex([0, 1, 2, 0, 2, 3]);
    pane.computeVertexNormals();
    mesh(p, pane, glass, 0, 0, 0);
  }
  for (const s of signs) {
    const x = s * 0.593;
    rounded(p, s === 1 ? 0x88532f : 0xb8996d, x, 0.686, 1.348, 0.284, 0.427, 0.501, 0.045);
    rounded(p, 0x553521, x, 0.838, 1.348, 0.296, 0.129, 0.509, 0.023);
    for (const dir of signs) {
      box(p, 0x412f23, x + dir * 0.079, 0.694, 1.606, 0.041, 0.409, 0.018);
      box(p, 0xbe9a63, x + dir * 0.079, 0.731, 1.619, 0.051, 0.052, 0.012);
    }
    for (let j = 0; j < 4; j++)
      box(p, ivory, x, 0.928 + j * 0.017, 1.414, 0.223, 0.015, 0.286).rotation.y = 0.047 * Math.sin(j);
    box(p, 0x5f4231, x, 0.988, 1.414, 0.026, 0.014, 0.305);
  }
  // Painted envelope with paired pinstripes on the forward deck box.
  box(p, 0x345970, 0, 0.638, -1.206, 0.739, 0.329, 0.241);
  box(p, ivory, 0, 0.674, -1.079, 0.234, 0.128, 0.011);
  for (const s of signs) box(p, ink, s * 0.053, 0.692, -1.068, 0.137, 0.011, 0.01).rotation.z = 0.58 * s;
  box(p, m.wood, 0, 0.819, -1.206, 0.76, 0.035, 0.249);
  for (const s of signs) box(p, ochre, s * 0.228, 0.651, -1.076, 0.033, 0.299, 0.029);
}

function medic(p, m) {
  // Lifering on a raised cradle. A split rail supports the stretcher rolls
  // beside the gunwales, never over the passenger or the cargo cases.
  const ring = group(p, -0.704, 1.024, 1.558);
  ring.rotation.y = -0.566;
  for (const s of signs) rail(ring, zinc, [s * 0.136, -0.549, 0], [s * 0.136, 0.188, 0], 0.017);
  mesh(ring, new T.TorusGeometry(0.234, 0.064, 8, 36), orange, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const angle = ((i + 0.5) * Math.PI) / 2;
    mesh(ring, new T.TorusGeometry(0.234, 0.066, 6, 6, 0.348), ivory, 0, 0, 0).rotation.z = angle - 0.174;
  }
  mesh(ring, new T.TorusGeometry(0.319, 0.008, 5, 28), rope, 0, 0, 0.007);
  rail(p, ink, [-0.706, 0.559, 1.557], [-0.706, 1.598, 1.557], 0.014);
  for (const s of signs) {
    rail(p, rope, [s * 0.691, 0.559, -0.992], [s * 0.793, 0.561, 0.743], 0.051);
    for (const z of [-0.724, 0.139, 0.543])
      rail(p, ink, [s * (0.75 + 0.06 * z), 0.563, z], [s * (0.75 + 0.06 * z), 0.563, z + 0.043], 0.057);
  }
  rounded(p, ivory, 0, 0.681, -1.213, 0.697, 0.421, 0.29, 0.047);
  for (const s of signs) {
    box(p, red, 0, 0.69, -1.213 + s * 0.147, 0.182, 0.059, 0.008);
    box(p, red, 0, 0.69, -1.213 + s * 0.147, 0.059, 0.182, 0.008);
    box(p, 0x497e76, s * 0.245, 0.698, -1.213, 0.045, 0.428, 0.305);
    cyl(p, ink, s * 0.092, 0.922, -1.213, 0.014, 0.095);
  }
  box(p, ink, 0, 0.974, -1.213, 0.221, 0.027, 0.038);
  // Rolled blanket and tie-downs.
  rail(p, 0x4a877f, [0.612, 0.561, 1.157], [0.612, 0.561, 1.715], 0.131);
  for (const z of [1.255, 1.598]) rail(p, ivory, [0.612, 0.561, z], [0.612, 0.561, z + 0.037], 0.134);
}

function workboat(scene, x, z, materials, index) {
  const id = fleetStyles[index] ? index : 1,
    style = fleetStyles[id];
  const root = new T.Group();
  const paint = surface(1, style.color, 0.634, 0.13, 0.023);
  paint.side = T.DoubleSide;
  const m = { ...materials, paint, plate: plates(style) };
  hullShell(root, m, id, style);
  outboard(root, m, id);
  const outfit = [null, fishing, service, patrol, courier, medic];
  outfit[id](root, m);
  consolidate(root);
  root.name = style.name + ' ' + style.number;
  root.position.set(x, 0, z);
  scene.add(root);
  const running = halo(root, 0, 0.659, -1.724, 0.836, 0xffbf65, 0.36);
  const beacons = [];
  function beacon(x, y, z, color, offset) {
    const light = new T.MeshBasicMaterial({ color });
    const dome = cyl(root, light, x, y, z, 0.071, 0.119);
    dome.castShadow = false;
    const glow = halo(root, x, y + 0.049, z, 0.839, color, 0.52);
    beacons.push({ light, glow, color: new T.Color(color), offset });
  }
  if (id === 3) {
    beacon(-0.265, 2.076, 1.972, 0x318bfa, 0);
    beacon(0.265, 2.076, 1.972, 0xe95232, 0.36);
  } else if (id === 5) beacon(-0.706, 1.579, 1.557, 0xff8629, 0);
  root.userData.animate = (t, b) => {
    if (!root.visible) return;
    const moving = Math.abs(b.speed) > 0.35;
    running.material.opacity = moving ? 0.53 : 0.27;
    for (const s of beacons) {
      const phase = (t + s.offset) % 0.72;
      const on = moving && phase < 0.268;
      const lit = on ? Math.sin((Math.PI * phase) / 0.268) ** 2 : 0;
      s.light.color.copy(s.color).multiplyScalar(0.32 + lit * 2.3);
      s.glow.visible = on;
      s.glow.material.opacity = 0.5 * lit;
    }
  };
  root.userData.animate(0, { speed: 0 });
  return root;
}
