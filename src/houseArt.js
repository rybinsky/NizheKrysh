import * as T from 'three';
import { mesh, box, group, cyl, rod } from './model.js';
import { surface } from './textures.js';
import { tile, deck, eave, rise, bay, opening, lintel, sill, quarter } from './house.js';

const sides = [-1, 1];
const iron = 0x343538,
  zinc = 0x94928a,
  brass = 0xb3864b,
  tar = 0x322923;
const teal = 0x619197,
  cream = 0xffecd1;
const half = tile / 2;
const boltShape = new T.CylinderGeometry(1, 1, 1, 6);
function bolt(p, x, y, z, r = 0.015, color = zinc) {
  const head = mesh(p, boltShape, color, x, y, z, r, r * 0.64, r);
  head.rotation.x = quarter;
  return head;
}

export function houseMaterials() {
  const wood = surface(3, 0xffffff, 0.82, 0.02, 0.019);
  const enamel = surface(1, 0xffffff, 0.65, 0.13, 0.012);
  const sheet = surface(0, 0xffffff, 0.64, 0.24, 0.014);
  const steel = surface(2, 0xffffff, 0.49, 0.51, 0.018);
  for (const m of [wood, enamel, sheet, steel]) m.vertexColors = true;
  const light = new T.MeshStandardMaterial({ color: 0xffedc7, emissive: 0xffaa4a, emissiveIntensity: 1.45 });
  return { wood, enamel, sheet, steel, light };
}

// Grain follows the long axis, even on vertical timbers and rafters.
// Each board samples a different swatch of the scan. Dirt trapped along
// edges and underneath the next course is baked into vertex colours.
function board(p, m, x, y, z, length, height, depth, tint = 0xffffff, gain = 1) {
  const geo = new T.BoxGeometry(length, height, depth, length > 0.45 ? 6 : 1);
  const { uv, position: pos, normal } = geo.attributes;
  const rgb = new Float32Array(pos.count * 3);
  const variation = Math.sin(41 * x + 77 * y + 63 * z + length * 5);
  const color = new T.Color(tint).multiplyScalar(gain * (1 + variation * 0.084));
  const span = Math.min(0.97, length / 3.3);
  for (let i = 0; i < pos.count; i++) {
    const along = pos.getX(i) / length + 0.5;
    const top = normal.getY(i) !== 0;
    const width = Math.min(0.97, (top ? depth : height) / 2.45);
    const u = (1 - span) * (0.5 + 0.49 * variation);
    const v = (1 - width) * (0.5 + 0.49 * Math.sin(variation * 31));
    uv.setXY(i, u + uv.getX(i) * span, v + uv.getY(i) * width);
    const end = Math.min(along, 1 - along);
    const worn = end < 0.01 ? 0.52 : end < 0.18 ? 0.9 : 1;
    const shade = worn * (!top && pos.getY(i) > 0 ? 0.74 : 1);
    rgb[3 * i] = color.r * shade;
    rgb[3 * i + 1] = color.g * shade;
    rgb[3 * i + 2] = color.b * shade;
  }
  geo.setAttribute('color', new T.BufferAttribute(rgb, 3));
  return mesh(p, geo, m, x, y, z);
}

function beam(p, m, x, y, z, length, width, depth, gain = 2.35) {
  return board(p, m.wood, x, y, z, length, width, depth, 0xfff4db, gain);
}

function floor(p, m) {
  // Ground runners, perimeter joists and dark tar paper beneath the joints.
  for (const x of [-1.86, -0.65, 0.65, 1.86]) {
    for (const z of [-1.77, 0, 1.77]) box(p, 0x463e34, x, 0.038, z, 0.23, 0.076, 0.24);
    beam(p, m, x, 0.097, 0, 3.78, 0.104, 0.135, 1.4).rotation.y = quarter;
  }
  box(p, tar, 0, 0.134, 0, 3.92, 0.023, 3.92);
  for (let i = 0; i < 4; i++) {
    const edge = group(p);
    edge.rotation.y = i * quarter;
    beam(edge, m, 0, 0.092, 1.94, 3.99, 0.122, 0.092, 1.7);
    for (const x of [-1.79, -0.64, 0.64, 1.79]) {
      board(edge, m.steel, x, 0.1, 1.991, 0.115, 0.125, 0.011);
      for (const y of [0.068, 0.132]) bolt(edge, x, y, 1.998, 0.011);
    }
  }
  for (let i = 0; i < 20; i++) {
    const z = (i - 9.5) * 0.2;
    const seam = i % 3 === 0 ? -0.65 : i % 3 === 1 ? 0.65 : 0;
    const cuts = seam ? [-half, seam, half] : [-half, half];
    for (let j = 1; j < cuts.length; j++) {
      const a = cuts[j - 1],
        b = cuts[j];
      const gain = (i === 0 || i === 19 ? 1.55 : 2.4) + 0.17 * Math.cos(11 * i);
      beam(p, m, (a + b) / 2, deck - 0.027, z, b - a - 0.005, 0.054, 0.194, gain);
      for (const x of [a + 0.068, b - 0.068]) {
        for (const v of [-0.05, 0.05]) mesh(p, boltShape, iron, x, deck, z + v, 0.008, 0.002, 0.008);
      }
    }
  }
}

function siding(p, m, a, b, low, high, count) {
  const x = (a + b) * 0.5,
    w = b - a,
    step = (high - low) / count;
  box(p, tar, x, (low + high) / 2, 0, w, high - low, 0.052);
  for (let i = 0; i < count; i++) {
    const y = low + (i + 0.5) * step;
    const dirt = y < 0.42 ? 0.54 + y : y > eave - 0.33 ? 0.7 : 1;
    // Pine lining inside, overlapping faded sea-green clapboards outside.
    beam(p, m, x, y, -0.044, w, step - 0.005, 0.036, dirt * 2.75);
    const tint = y < 0.47 ? 0x4e737d : 0x83a7a3;
    const lap = board(p, m.enamel, x, y, 0.049, w, step + 0.003, 0.034, tint, dirt * 1.35);
    lap.rotation.x = -0.077;
    for (const end of [a + 0.082, b - 0.082]) bolt(p, end, y - step * 0.25, 0.07, 0.009, iron);
  }
}

function post(p, m, x, low, high, width) {
  const h = high - low;
  beam(p, m, x, low + h / 2, 0, h, width, 0.21, 1.95).rotation.z = quarter;
  for (const s of sides) {
    const z = s * 0.11;
    for (const y of [low + 0.128, high - 0.136]) {
      board(p, m.steel, x, y, z, width + 0.008, 0.16, 0.014);
      for (const dy of [-0.043, 0.043]) bolt(p, x, y + dy, z + s * 0.012, 0.017);
    }
  }
}

function framing(p, m, span = 0) {
  const left = -1.85,
    right = 1.85;
  for (const s of sides) post(p, m, s * 1.922, 0, eave, 0.145);
  beam(p, m, 0, eave - 0.076, 0, 3.706, 0.152, 0.2, 1.6);
  const door = span === bay;
  if (span) {
    const a = span / 2 + 0.104;
    for (const s of sides) {
      post(p, m, s * (span / 2 + 0.052), 0, lintel + 0.12, 0.104);
      siding(p, m, s === 1 ? a : left, s === 1 ? right : -a, 0.12, lintel + 0.12, 13);
      if (door) beam(p, m, (s * (a + right)) / 2, 0.06, 0, right - a, 0.12, 0.19, 1.4);
    }
    beam(p, m, 0, lintel + 0.06, 0, span, 0.12, 0.19);
    if (!door) siding(p, m, -span / 2, span / 2, 0.12, sill, 5);
    siding(p, m, left, right, lintel + 0.12, eave - 0.152, 2);
  } else {
    siding(p, m, left, right, 0.12, eave - 0.152, 15);
    post(p, m, 0, 0.12, eave - 0.152, 0.122);
  }
  if (!door) beam(p, m, 0, 0.06, 0, 3.704, 0.12, 0.19, 1.4);
  // Knee braces on the dry side. The ends seat against the upright and
  // the tie beam with an inset steel fastener at each joint.
  for (const s of sides) {
    const l = span ? 0.59 : 1.23;
    const brace = group(p, s * (1.85 - l / 2), eave - 0.15 - l / 2, -0.089);
    brace.rotation.z = -s * 0.7854;
    beam(brace, m, 0, 0, 0, l * Math.SQRT2, 0.114, 0.052, 2.9);
    for (const end of sides) bolt(brace, end * (l / Math.SQRT2 - 0.115), 0, -0.03, 0.018);
  }
}

function windowFrame(p, m) {
  framing(p, m, opening);
  const mid = (sill + lintel) / 2;
  for (const face of sides) {
    const z = 0.113 * face;
    for (const x of sides)
      board(p, m.enamel, x * (opening / 2 + 0.037), mid, z, lintel - sill, 0.074, 0.025, cream).rotation.z =
        quarter;
    board(p, m.enamel, 0, lintel + 0.052, z, 2.13, 0.1, 0.047, cream);
  }
  beam(p, m, 0, sill - 0.047, 0.03, 2.15, 0.094, 0.33);
  board(p, m.steel, 0, sill - 0.011, 0.17, 2.17, 0.022, 0.084);
  board(p, m.sheet, 0, lintel + 0.14, 0.111, 2.26, 0.032, 0.32, 0xffd2b3).rotation.x = 0.19;
  for (const s of sides) {
    const shutter = group(p, s * 1.404, mid, 0.115);
    shutter.rotation.y = -s * 0.043;
    for (let i = 0; i < 5; i++)
      board(shutter, m.enamel, (i - 2) * 0.131, 0, 0, 1.21, 0.127, 0.049, teal, 0.8).rotation.z = quarter;
    for (const h of [-0.433, 0.433]) {
      beam(shutter, m, 0, h, 0.04, 0.67, 0.081, 0.035);
      box(shutter, iron, -s * 0.211, h, 0.067, 0.34, 0.039, 0.016);
      cyl(shutter, zinc, -s * 0.373, h, 0.065, 0.022, 0.136);
      bolt(shutter, 0.254 * s, h, 0.06, 0.014);
    }
    beam(shutter, m, 0, 0, 0.04, 0.899, 0.076, 0.033).rotation.z = -s * 0.5;
    box(p, brass, s * 1.76, mid - 0.472, 0.16, 0.102, 0.037, 0.072);
    box(p, iron, s * 0.8, sill - 0.122, 0.127, 0.047, 0.17, 0.043).rotation.x = 0.53;
  }
}

function doorFrame(p, m) {
  framing(p, m, bay);
  // Door track, stops and rollers. All fittings clear the opening.
  board(p, m.steel, 0.602, 2.336, 0.148, 2.68, 0.098, 0.062, 0xb8c3c8);
  box(p, zinc, 0.602, 2.387, 0.142, 2.72, 0.012, 0.105);
  for (const x of [-0.684, 0.61, 1.857]) {
    box(p, iron, x, 2.343, 0.136, 0.063, 0.168, 0.155);
    bolt(p, x, 2.345, 0.215, 0.021);
  }
  board(p, m.sheet, 0.1, 2.5, 0.158, 3.6, 0.035, 0.405, 0xffdbbd).rotation.x = 0.211;
  board(p, m.steel, 0, 0.011, 0, bay, 0.022, 0.29);
  for (const z of [-0.137, 0.137]) box(p, zinc, 0, 0.019, z, bay, 0.015, 0.016);
  // Caged amber bulkhead light on either side of the entrance.
  for (const s of sides) {
    const lamp = group(p, -1.248, 1.956, s * 0.092);
    if (s < 0) lamp.rotation.y = Math.PI;
    box(lamp, iron, 0, 0, 0, 0.208, 0.327, 0.067);
    cyl(lamp, m.light, 0, 0, 0.103, 0.076, 0.21);
    for (const y of [-0.128, 0.128]) cyl(lamp, brass, 0, y, 0.103, 0.1, 0.044);
    for (const y of [-0.063, 0.063]) cyl(lamp, iron, 0, y, 0.103, 0.089, 0.012);
    for (const x of [-0.071, 0, 0.071]) cyl(lamp, iron, x, 0, x ? 0.148 : 0.188, 0.006, 0.232);
  }
}

function slider(p, m) {
  box(p, tar, 0, 1.11, 0.156, bay - 0.008, 2.146, 0.019);
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 0.155;
    board(p, m.enamel, x, 1.11, 0.158, 2.15, 0.153, 0.061, 0x487885, 1.05).rotation.z = quarter;
  }
  for (const s of sides) {
    const x = s * 0.471;
    box(p, iron, x, 2.223, 0.207, 0.071, 0.389, 0.032);
    cyl(p, iron, x, 2.4, 0.163, 0.065, 0.06).rotation.x = quarter;
    bolt(p, x, 2.395, 0.227, 0.026);
    for (const y of [0.24, 2.035]) bolt(p, x, y, 0.24, 0.019);
    board(p, m.steel, s * 0.595, 1.112, 0.157, 2.15, 0.057, 0.075).rotation.z = quarter;
  }
  for (const y of [0.24, 2.035]) beam(p, m, 0, y, 0.209, 1.237, 0.119, 0.053, 3);
  beam(p, m, 0, 1.136, 0.211, 1.96, 0.096, 0.044, 2.9).rotation.z = 1.033;
  board(p, m.sheet, 0, 0.093, 0.2, 1.217, 0.115, 0.019, 0xffebdc);
  for (const face of sides) {
    const z = face > 0 ? 0.198 : 0.122;
    board(p, m.steel, -0.459, 1.102, z, 0.115, 0.39, 0.017);
    for (const y of [0.972, 1.232]) {
      bolt(p, -0.459, y, z + face * 0.014, 0.024, brass);
      rod(p, brass, [-0.459, y, z], [-0.459, y, z + face * 0.078], 0.018);
    }
    cyl(p, brass, -0.459, 1.102, z + face * 0.078, 0.021, 0.275);
  }
}

function roof(p, m) {
  const pitch = Math.atan((rise - 0.18) / half);
  const length = half / Math.cos(pitch);
  for (const s of sides) {
    const slope = group(p, s * 0.995, rise / 2 + 0.024, 0);
    slope.rotation.z = -s * pitch;
    // Long seams follow the run-off line. Insulated planks and rafters
    // remain visible from below instead of a flat ceiling.
    for (let i = 0; i < 10; i++) {
      const z = (i - 4.5) * 0.399;
      board(slope, m.sheet, 0, 0.016, z, length - 0.008, 0.054, 0.399, 0xc3a49c, 0.72);
      board(slope, m.steel, 0, 0.061, z - 0.187, length - 0.004, 0.044, 0.018, 0xcb9d84);
      for (const x of sides) bolt(slope, x * 0.92, 0.045, z - 0.151, 0.011).rotation.x = 0;
    }
    for (let i = 0; i < 12; i++)
      beam(slope, m, 0, -0.038, (i - 5.5) * 0.331, length - 0.09, 0.064, 0.324, 1.68);
    for (const z of [-1.928, -0.936, 0, 0.936, 1.928])
      beam(slope, m, 0, -0.116, z, length - 0.106, 0.112, 0.105);
    for (const end of sides)
      board(slope, m.enamel, 0, -0.052, end * 1.974, length - 0.045, 0.148, 0.037, cream);
    beam(p, m, s * 1.925, 0.048, 0, 3.986, 0.096, 0.132).rotation.y = quarter;
    // Weatherboards close the gable behind the bargeboards.
    for (let i = 0; i < 7; i++) {
      const w = 2 * (1.93 - i * 0.291);
      board(p, m.enamel, 0, 0.048 + 0.096 * i, s * 1.924, w, 0.098, 0.061, 0x587b82);
    }
    for (let i = 0; i < 4; i++) {
      const w = 0.56 - 0.081 * i;
      box(p, tar, 0, 0.177 + i * 0.069, s * 1.962, w, 0.061, 0.014);
      box(p, zinc, 0, 0.191 + i * 0.069, s * 1.977, w, 0.021, 0.039).rotation.x = s * 0.24;
    }
  }
  for (const z of [-1.8, 0, 1.8]) {
    beam(p, m, 0, 0.036, z, 3.91, 0.139, 0.128);
    beam(p, m, 0, 0.329, z, 0.624, 0.149, 0.128).rotation.z = quarter;
    for (const s of sides) {
      beam(p, m, s * 0.488, 0.24, z, 0.91, 0.067, 0.097).rotation.z = s * 0.356;
      for (const end of sides) bolt(p, s * 0.056, 0.039, z + end * 0.068, 0.022);
    }
  }
  board(p, m.steel, 0, 0.794, 0, 3.996, 0.083, 0.162).rotation.y = quarter;
}

export const houseModels = {
  floor,
  wall: (p, m) => framing(p, m),
  door: doorFrame,
  slider,
  window: windowFrame,
  roof,
};
