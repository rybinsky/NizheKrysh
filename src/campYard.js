import * as T from 'three';
import { basic, box, canvas, cyl, group, mesh, rod, TAU } from './model.js';
import { wire, photo } from './textures.js';
import { bakeCamp, textile, round, shadow } from './campArt.js';
import { sequence } from './botany.js';

const sides = [-1, 1],
  black = 0x25251f,
  brass = 0xbc8a50;

// Split pine. A sawn face has its own growth rings and drying cracks,
// independent of the bark around the cylinder.
function firewood(p, m, solid) {
  const random = sequence(8712);
  const crosscut = canvas(192, 192, (c, w, h) => {
    c.fillStyle = '#dcaa68';
    c.fillRect(0, 0, w, h);
    for (let i = 1; i <= 34; i++) {
      c.strokeStyle = i % 4 ? '#8a512d77' : '#64351ac7';
      c.lineWidth = i % 4 ? 0.8 + random() * 1.12 : 2.95;
      c.beginPath();
      for (let j = 0; j <= 50; j++) {
        const a = (j * TAU) / 50,
          r = i * 3.52 + 2 * Math.sin(a * 5 + i * 0.13) + random();
        c.lineTo(89 + r * Math.cos(a), 91 + r * 0.92 * Math.sin(a));
      }
      c.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = random() * TAU;
      c.lineWidth = 1.66 + random() * 3.71;
      c.strokeStyle = '#4c251ccb';
      c.beginPath();
      c.moveTo(96 + Math.cos(a) * 116, 96 + Math.sin(a) * 116);
      for (let j = 0; j < 6; j++) {
        const r = 95 - ((i % 3) + 1) * j * 5;
        c.lineTo(96 + r * Math.cos(a) + random() * 5, 96 + r * Math.sin(a) + random() * 5);
      }
      c.stroke();
    }
  });
  const grain = new T.MeshStandardMaterial({
    map: crosscut,
    roughness: 0.91,
    bumpMap: crosscut,
    bumpScale: 0.008,
    vertexColors: true,
  });
  const bark = new T.MeshStandardMaterial({
    map: photo('pine_tree_01_bark_diff'),
    normalMap: photo('pine_tree_01_bark_nor_gl'),
    roughness: 0.97,
  });
  bark.normalMap.colorSpace = T.NoColorSpace;
  const rack = group(p, 30.91, 0, 138.77);
  solid(30.91, 138.77, 3.29, 1.21, 2.12);
  shadow(rack, m, 0, 0, 5, 2.7);
  for (const s of sides) {
    for (const j of sides) {
      const x = s * 1.54,
        z = j * 0.49,
        h = 1.99 + j * 0.112;
      box(rack, m.wood, x, h * 0.5, z, 0.115, h, 0.115);
      box(rack, m.steel, x, 0.132, z, 0.143, 0.241, 0.143);
      for (const y of [0.098, 0.171])
        cyl(rack, brass, x, y, z + j * 0.073, 0.017, 0.016).rotation.x = Math.PI / 2;
    }
    for (const y of [0.085, 1.983 + 0.112 * s]) box(rack, m.wood, 0, y, s * 0.49, 3.39, 0.113, 0.109);
    for (let j = 0; j < 5; j++) box(rack, m.wood, 1.55 * s, 0.31 + j * 0.31, 0, 0.08, 0.14, 1.07);
    rod(rack, m.steel, [1.54 * s, 1.38, 0.49], [s * 0.963, 2.08, 0.49], 0.031);
  }
  for (let j = 0; j < 6; j++) box(rack, m.wood, 0, 0.157, j * 0.172 - 0.43, 3.2, 0.055, 0.159);
  const roof = new T.PlaneGeometry(3.68, 1.62, 176, 1).rotateX(-Math.PI / 2);
  const v = roof.attributes.position;
  for (let i = 0; i < v.count; i++)
    v.setY(i, 0.225 * v.getZ(i) + 0.024 * Math.sin((v.getX(i) * TAU) / 0.146));
  roof.computeVertexNormals();
  const tin = m.oxide.clone();
  tin.color.setHex(0x8dbbb6);
  tin.side = T.DoubleSide;
  mesh(rack, roof, tin, 0, 2.077, 0);
  // Each billet has a different rotation, radius, shade, cut and depth.
  const roundwood = new T.CylinderGeometry(1, 1, 1, 11);
  function log(parent, x, y, z, r, len, angle) {
    const a = group(parent, x, y, z);
    a.rotation.set(angle, random() * 6.28, (random() - 0.5) * 0.077);
    const body = roundwood.clone();
    mesh(a, body, bark, 0, 0, 0, r, len, r * 0.94);
    const face = new T.CircleGeometry(0.896, 11);
    // Split some rounds along the grain, keeping the cut face and bark aligned.
    if (angle && random() < 0.56) {
      const cut = 0.18 + 0.47 * random();
      for (const geom of [face, body]) {
        const v = geom.attributes.position;
        for (let i = 0; i < v.count; i++) v.setX(i, Math.min(v.getX(i), cut * (geom === face ? 0.94 : 1)));
        geom.computeVertexNormals();
      }
    }
    const tint = new Float32Array(face.attributes.position.count * 3).fill(0.36 + 0.79 * random());
    face.setAttribute('color', new T.BufferAttribute(tint, 3));
    for (const s of sides)
      mesh(a, face, grain, 0, s * (len / 2 + 0.001), 0, r, r * 0.94, 1).rotation.x = (-s * Math.PI) / 2;
  }
  // Settle each piece onto the highest tangent of the layer below.
  const pile = [];
  for (let row = 0; row < 8; row++) {
    let edge = -1.477 + (row % 2) * 0.107;
    const end = 1.48 - Math.max(0, row - 4) * 0.437;
    while (edge < end - 0.15) {
      const r = 0.077 + 0.072 * random(),
        x = edge + r;
      if (x + r > 1.49) break;
      let y = 0.184 + r;
      for (const other of pile) {
        const h = (other.r + r) ** 2 - (other.x - x) ** 2;
        if (h > 0) y = Math.max(y, other.y + 0.956 * Math.sqrt(h));
      }
      if (y + r > 1.838) break;
      log(rack, x, y, (random() - 0.5) * 0.126, r, 0.71 + random() * 0.252, Math.PI / 2);
      pile.push({ x, y, r });
      edge = x + r + 0.0001;
    }
  }

  const chop = group(p, 31.43, 0, 140.2);
  shadow(chop, m, 0, 0, 1.34, 1.14);
  log(chop, 0, 0.286, 0, 0.298, 0.571, 0);
  solid(31.43, 140.2, 0.57, 0.57, 0.57);
  // The blade is buried in the chopping block.
  const axe = group(chop, 0.03, 0.58, 0.02);
  axe.rotation.z = -0.46;
  const profile = new T.Shape();
  profile.moveTo(-0.099, -0.046);
  profile.bezierCurveTo(-0.027, -0.004, 0.04, -0.023, 0.111, -0.047);
  profile.lineTo(0.047, 0.101);
  profile.lineTo(-0.054, 0.101);
  profile.closePath();
  mesh(
    axe,
    new T.ExtrudeGeometry(profile, {
      depth: 0.046,
      bevelSize: 0.004,
      bevelThickness: 0.009,
      bevelSegments: 1,
    }),
    m.steel,
    0,
    0,
    -0.023,
  );
  wire(
    axe,
    m.wood,
    [
      [0.043, 0.087, 0],
      [-0.2, 0.087, 0],
      [-0.48, 0.051, 0],
      [-0.69, 0.076, 0],
    ],
    0.024,
  );
  rod(axe, black, [-0.59, 0.063, 0], [-0.701, 0.077, 0], 0.028);
  for (let i = 0; i < 25; i++) {
    const a = random() * TAU,
      r = 0.33 + 0.39 * random();
    box(
      chop,
      i % 3 ? 0xba8853 : 0x84572e,
      Math.cos(a) * r,
      0.012,
      Math.sin(a) * r,
      0.024 + random() * 0.079,
      0.015,
      0.021,
    ).rotation.y = a * 3;
  }
}

// A radio relay bolted to the back corner of the supply post. The mast,
// braces and directors are tall enough to recognise the camp from the road.
function relay(p, m, solid) {
  const tower = group(p, 41.74, 0, 132.41);
  solid(41.74, 132.41, 0.66, 0.66, 6.48);
  box(tower, m.steel, 0, 0.096, 0, 0.81, 0.192, 0.81);
  for (const s of sides) {
    for (const j of sides) cyl(tower, m.steel, s * 0.269, 3.26, j * 0.269, 0.034, 6.52);
    for (let k = 0; k < 10; k++) {
      const u = k % 2 ? -0.269 : 0.269,
        y = 0.19 + 0.61 * k;
      rod(tower, m.steel, [u, y, 0.269 * s], [-u, y + 0.61, 0.269 * s], 0.021);
      rod(tower, m.steel, [0.269 * s, y, u], [0.269 * s, y + 0.61, -u], 0.021);
    }
    for (const y of [0.22, 3.14, 6.46]) {
      box(tower, m.oxide, 0, y, s * 0.269, 0.61, 0.132, 0.068);
      box(tower, m.oxide, s * 0.269, y, 0, 0.068, 0.132, 0.61);
    }
  }
  box(tower, m.steel, 0, 6.51, 0, 0.745, 0.044, 0.745);
  cyl(tower, m.steel, 0, 7, 0, 0.059, 1.48);
  const aerial = group(tower, 0, 7.24, 0);
  aerial.rotation.y = -0.74;
  rod(aerial, black, [-1.52, 0, 0], [1.37, 0, 0], 0.043);
  for (let i = 0; i < 9; i++) {
    const x = -1.45 + 0.335 * i;
    rod(aerial, m.steel, [x, 0, -1.22 + i * 0.087], [x, 0, 1.22 - i * 0.087], 0.024);
    box(aerial, black, x, 0, 0, 0.069, 0.093, 0.11);
  }
  wire(
    tower,
    black,
    [
      [0, 7.21, 0],
      [0.42, 6.77, 0.38],
      [0.323, 5.21, 0.304],
      [0.289, 3.01, 0.328],
      [0, 2.31, 0.6],
    ],
    0.017,
  );
  wire(
    tower,
    black,
    [
      [0.279, 5.93, 0.26],
      [2.31, 3.76, 1.48],
      [3.38, 3.17, 2.68],
    ],
    0.014,
  );
  cyl(tower, black, 0, 7.73, 0, 0.099, 0.103);
  cyl(tower, basic(0xff5129), 0, 7.825, 0, 0.071, 0.099);
}

// Colour, stripe and seam shading are baked per vertex. Cloth from the
// ridge to the socks retains the same gust field as the supply post.
function cloth(p, m, w, h, tint, fn) {
  const part = textile(p, m, w, h, fn);
  const n = part.geometry.attributes.position.count;
  const rgb = new Float32Array(n * 3);
  const c = new T.Color(tint);
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const hem = i === 0 || i === w || j === 0 || j === h;
      const shade = hem ? 0.63 : 0.94 + 0.06 * Math.cos(i * 1.6);
      const k = (i + j * (w + 1)) * 3;
      rgb[k] = c.r * shade;
      rgb[k + 1] = c.g * shade;
      rgb[k + 2] = c.b * shade;
    }
  part.geometry.setAttribute('color', new T.BufferAttribute(rgb, 3));
  return part;
}

function laundry(p, m) {
  // Pegs and the top seam are constrained to the same curved line.
  const y = (x) => 2.177 - 0.163 * Math.sin((Math.PI * x) / 2.48);
  wire(
    p,
    black,
    Array.from({ length: 11 }, (_, i) => [0.248 * i, y(0.248 * i), 0]),
    0.012,
  );
  function item(x, width, length, color, shirt = false) {
    const fabric = cloth(p, m, 22, 24, color, (u, t) => {
      const offset = (u - 0.5) * width;
      const a = x + offset * (shirt ? 1 - 0.37 * Math.min(1, Math.max(0, (t - 0.29) * 12)) : 1);
      const fold = Math.sin(u * 19 + t * 2 + x) * 0.041 + Math.sin(u * 32 - t * 1.7) * 0.019;
      const neck = shirt ? 0.083 * Math.exp(-((u - 0.5) ** 2) * 80) * (1 - t) : 0;
      return [
        a + 0.032 * Math.sin(t * 4) * t,
        y(x + offset) - length * t - neck + 0.031 * t * Math.sin(u * 11),
        fold * Math.sqrt(t) + 0.051 * t,
        t * t * 4.7,
      ];
    });
    const rgb = fabric.geometry.attributes.color;
    const stripe = new T.Color(0xeed9a9);
    for (const row of shirt ? [6] : [19, 21])
      for (let i = 0; i <= 22; i++) rgb.setXYZ(row * 23 + i, stripe.r, stripe.g, stripe.b);
    for (const s of sides) {
      const u = x + s * width * 0.361;
      box(p, m.wood, u, y(u), 0, 0.037, 0.128, 0.041).rotation.z = -s * 0.128;
      box(p, brass, u, y(u), 0.025, 0.04, 0.014, 0.008);
    }
  }
  item(0.404, 0.64, 0.99, 0xba6d39);
  item(1.286, 0.915, 0.759, 0x497f89, true);
  item(2.063, 0.477, 1.038, 0xc8b396);
}

function shelter(p, m, solid) {
  const hut = group(p, 45.12, 0, 136.39);
  const green = 0x758768,
    cream = 0xe5d8b7;
  const glow = basic(0xffb659);
  glow.color.multiplyScalar(2.3);
  shadow(hut, m, 0, 0, 7.9, 5.69);
  for (const s of sides) {
    for (const j of sides) {
      const x = 2.48 * s,
        z = 1.92 * j;
      cyl(hut, m.wood, x, 1.123, z, 0.069, 2.246);
      solid(45.12 + x, 136.39 + z, 0.14, 0.14, 2.246);
      shadow(hut, m, x, z, 0.82, 0.73);
      for (let k = 0; k < 3; k++) cyl(hut, black, x, 2.185 - k * 0.045, z, 0.079, 0.023);
      rod(hut, m.wood, [x, 2.217, z], [0, 3.122, z], 0.056);
    }
    rod(hut, m.wood, [s * 2.48, 2.185, -1.92], [s * 2.48, 2.185, 1.92], 0.052);
    const roof = (u, t) => {
      const slack = Math.sin(u * Math.PI);
      const fold = slack * (0.036 * Math.cos(t * 28 + u * 12) - 0.132 * Math.sin(Math.PI * t));
      return [u * 2.689 * s, 3.205 - u * 1.004 + fold, t * 4.28 - 2.14, slack * Math.sin(Math.PI * t)];
    };
    cloth(hut, m, 26, 16, green, roof);
    cloth(hut, m, 26, 4, green, (u, t) => {
      const [x, y, z] = roof(u, 1);
      return [x, y - t * (0.162 + 0.029 * Math.sin(u * 21)), z + 0.02 * t * Math.cos(u * 31), t];
    });
    // Canvas side walls with a rolled-up entrance.
    cloth(hut, m, 20, 10, green, (u, t) => [
      s * (2.53 + 0.027 * Math.sin(19 * u + t * 4)),
      2.25 - t * (2.21 - 0.029 * Math.sin(u * 38)),
      u * 3.91 - 1.955,
      Math.sin(t * Math.PI),
    ]);
    solid(45.12 + s * 2.53, 136.39, 0.074, 3.91, 2.25);
  }
  rod(hut, m.wood, [0, 3.13, -1.98], [0, 3.13, 1.98], 0.069);
  cyl(hut, m.wood, 0, 1.57, 1.92, 0.069, 3.14);
  solid(45.12, 138.31, 0.146, 0.146, 3.14);
  solid(45.12, 134.49, 4.99, 0.118, 2.23);
  solid(45.12, 136.39, 5.21, 4.12, 2.91, 2.185);
  cloth(hut, m, 36, 10, green, (u, t) => [
    (u - 0.5) * 5.03,
    (2.23 + 0.956 * (1 - Math.abs(2 * u - 1))) * (1 - t) + 0.05,
    -1.926 + 0.031 * Math.sin(26 * u + 3 * t),
    Math.sin(t * Math.PI),
  ]);
  laundry(group(hut, -2.48, 0, 1.968), m);

  // Stack the packs under the drying line so no walkable area lies beneath it.
  const chest = group(hut, -1.25, 0, 1.564);
  solid(43.87, 137.954, 2.28, 0.806, 0.821);
  shadow(chest, m, 0, 0, 3.31, 1.63);
  box(chest, m.wood, 0, 0.341, 0, 2.25, 0.681, 0.764);
  box(chest, m.paint, 0, 0.713, 0, 2.29, 0.092, 0.79);
  for (const x of [-1, -0.51, 0.44, 1]) {
    box(chest, m.steel, x, 0.413, 0.396, 0.068, 0.716, 0.028);
    round(chest, brass, x, 0.561, 0.422, 0.091, 0.129, 0.033, 0.01);
    cyl(chest, black, x, 0.576, 0.443, 0.014, 0.011).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 5; i++) box(chest, m.wood, 0, 0.106 * i + 0.113, 0.38, 2.18, 0.101, 0.02);

  // Paired folding cots, sagging wool blankets, pillows and tied bedrolls.
  for (const [x, z] of [
    [-1.79, -0.373],
    [1.771, 0.242],
  ]) {
    const cot = group(hut, x, 0, z);
    solid(x + 45.12, z + 136.39, 1.04, 2.03, 0.55);
    shadow(cot, m, 0, 0, 2.16, 3.02);
    for (const s of sides) {
      rod(cot, m.steel, [s * 0.476, 0.42, -1], [s * 0.476, 0.42, 1], 0.027);
      for (const j of sides)
        rod(cot, m.steel, [j * 0.41, 0, 0.819 * s], [-j * 0.449, 0.423, 0.819 * s], 0.027);
    }
    round(cot, m.bundle, 0, 0.457, 0, 0.935, 0.119, 1.98, 0.045);
    round(cot, cream, -0.038, 0.583, -0.707, 0.717, 0.178, 0.411, 0.084).rotation.y = 0.078;
    const quilt = cloth(cot, m, 20, 25, x > 0 ? 0xcf8a55 : 0x577481, (u, t) => {
      const edge = Math.max(0, Math.abs(2 * u - 1) - 0.72) / 0.28;
      return [
        (u - 0.5) * 1.277 * (1 - 0.14 * edge ** 2),
        0.562 - 0.279 * edge ** 2 + 0.014 * Math.cos(t * 34 + u * 4),
        -0.431 + t * 1.41 + 0.014 * Math.sin(21 * u),
        0.12 * edge,
      ];
    });
    for (const j of [2, 3, 21])
      for (let i = 0; i <= 20; i++) quilt.geometry.attributes.color.setXYZ(j * 21 + i, 0.71, 0.62, 0.41);
    cyl(cot, m.bundle, 0, 0.69, 0.749, 0.137, 0.84).rotation.z = Math.PI / 2;
    for (const s of sides) cyl(cot, black, s * 0.305, 0.69, 0.749, 0.141, 0.039).rotation.z = Math.PI / 2;
  }

  // A stove on the back wall passes through a steel roof collar.
  const stove = group(hut, 0.58, 0, -1.413);
  solid(45.7, 134.977, 0.78, 0.674, 0.821);
  solid(45.7, 134.81, 0.159, 0.159, 4.064, 0.818);
  shadow(stove, m, 0, 0, 1.6, 1.33);
  for (const s of sides) for (const j of sides) cyl(stove, black, 0.29 * s, 0.122, 0.238 * j, 0.041, 0.244);
  round(stove, m.steel, 0, 0.494, 0, 0.745, 0.563, 0.621, 0.043);
  box(stove, black, 0, 0.799, 0, 0.777, 0.049, 0.669);
  round(stove, black, 0, 0.493, 0.316, 0.55, 0.411, 0.064, 0.028);
  for (let i = 0; i < 8; i++) box(stove, glow, -0.18 + i * 0.051, 0.53, 0.353, 0.032, 0.18, 0.013);
  cyl(stove, black, 0, 2.42, -0.167, 0.082, 3.21);
  for (const y of [1.12, 2.09, 2.94, 3.83]) cyl(stove, m.steel, 0, y, -0.167, 0.095, 0.087);
  mesh(stove, new T.CylinderGeometry(0.051, 0.19, 0.082, 14), m.steel, 0, 4.025, -0.167);
  // A storm lantern with reflector and a protective cage.
  const lamp = group(hut, 0.751, 2.007, 1.92);
  rod(lamp, black, [0, 0.29, 0], [0, 0.876, 0], 0.009);
  cyl(lamp, black, 0, 0.021, 0, 0.118, 0.064);
  cyl(lamp, glow, 0, 0.16, 0, 0.081, 0.227);
  for (let i = 0; i < 6; i++)
    cyl(lamp, black, 0.094 * Math.sin((i * TAU) / 6), 0.159, 0.094 * Math.cos((i * TAU) / 6), 0.007, 0.232);
  mesh(lamp, new T.CylinderGeometry(0.052, 0.145, 0.082, 16), m.steel, 0, 0.29, 0);
}

export function campYard(root, geo, m) {
  const yard = new T.Group();
  yard.name = 'Двор общины';
  const fabric = m.cloth.clone();
  fabric.onBeforeCompile = m.cloth.onBeforeCompile;
  fabric.vertexColors = true;
  fabric.color.setHex(0xffffff);
  const materials = { ...m, cloth: fabric };
  const solid = (x, z, w, d, top, bottom = 0) =>
    geo.add({ x, z, w, d, top: root.position.y + top, bottom: root.position.y + bottom });
  firewood(yard, materials, solid);
  relay(yard, materials, solid);
  shelter(yard, materials, solid);
  bakeCamp(yard, materials);
  root.add(yard);
  return yard;
}
