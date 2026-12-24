import * as T from 'three';
import { box, cyl, rod, ring, group, basic, mesh, canvas } from './model.js';
import { wire, halo } from './textures.js';
import { campMaterials, bakeCamp, shadow, textile, round } from './campArt.js';
import { campYard } from './campYard.js';
import { landRects, roads, sites } from './geography.js';

const sides = [-1, 1],
  brass = 0xb88741,
  rope = 0x59442f,
  black = 0x20201c,
  enamel = 0xf4e5c2;
const panel = new T.PlaneGeometry();

// Both maps in the post show the road bends, stations and inlets of this world.
function fieldMap() {
  const map = canvas(768, 512, (c, w, h) => {
    c.fillStyle = '#789694';
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, 50);
    c.scale(0.59, 0.59);
    c.fillStyle = '#d9c798';
    for (const b of landRects) c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    c.strokeStyle = '#755f42';
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    for (const [x, z, u, v] of roads) {
      c.moveTo(x, z);
      c.lineTo(u, v);
    }
    c.stroke();
    c.font = 'bold 24px Arial';
    c.textAlign = 'center';
    for (const [x, z, name] of [...sites, [38, 147, 'Лог']]) {
      c.fillStyle = '#9c301c';
      c.beginPath();
      c.arc(x, z, 11, 0, 2 * Math.PI);
      c.fill();
      c.fillStyle = '#271d12';
      c.fillText(name, x, z + 37);
    }
    c.restore();
    c.fillStyle = '#65461b35';
    for (let x = 0; x < w; x += 59) c.fillRect(x, 0, 1, h);
    for (let y = 0; y < h; y += 59) c.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 192) {
      c.fillRect(x, 0, 4, h);
      c.fillStyle = '#fff3cc85';
      c.fillRect(x + 4, 0, 3, h);
      c.fillStyle = '#65461b35';
    }
    c.fillStyle = '#e9dcb1';
    c.fillRect(13, 13, 248, 38);
    c.fillStyle = '#352d22';
    c.font = 'bold 22px Arial';
    c.fillText('КАСКАД    /    ЮГ', 30, 40);
  });
  return new T.MeshStandardMaterial({ map, roughness: 0.93 });
}

function weatheredSign() {
  const map = canvas(1024, 160, (c, w, h) => {
    c.fillStyle = '#204239';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#e8d097';
    c.lineWidth = 4;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#ffefd1';
    c.font = 'bold 95px Arial';
    c.textAlign = 'center';
    c.fillText('СОСНОВЫЙ ЛОГ', w / 2, 113, w - 100);
    // Exposed undercoat along the rim. A local seed leaves world generation untouched.
    let seed = 881;
    const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 3700; i++) {
      c.fillStyle = i % 2 ? '#e7b97c59' : '#3c200fae';
      c.fillRect(
        noise() * w,
        i % 5 ? (i % 2 ? h : 0) + (i % 2 ? -1 : 1) * noise() ** 3 * 24 : noise() * h,
        1 + noise() * 8,
        0.5 + noise() * 2,
      );
    }
  });
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.71,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.34,
  });
}

function canopy(p, m) {
  const line = Array.from({ length: 17 }, (_, j) => j / 16);
  for (const s of sides) {
    function roof(u, t) {
      const z = (t - 0.5) * 4.3;
      const tension = Math.sin(u * Math.PI);
      const sag = tension * (0.11 + 0.058 * Math.sin(Math.PI * t));
      const fold = 0.031 * Math.sin(21 * u + 5 * t) + 0.013 * Math.cos(36 * t + 7 * u);
      return [
        s * 3.96 * u,
        3.79 - 1.423 * u - sag + fold * tension,
        z,
        tension * Math.sin(2 * Math.PI * t) ** 2,
      ];
    }
    textile(p, m, 30, 24, roof);
    for (const t of [0, 0.5, 1])
      wire(
        p,
        rope,
        line.map((u) => roof(u, t).slice(0, 3)),
        0.019,
      );
    // The wind moves the free cloth below the roof, not the lashing.
    textile(p, m, 32, 6, (u, t) => {
      const [x, y, z] = roof(u, 1);
      return [
        x,
        y - t * (0.155 + 0.061 * Math.abs(Math.sin(Math.PI * 4 * u))),
        z + 0.026 * t * Math.sin(26 * u),
        t,
      ];
    });
    textile(p, m, 32, 6, (u, t) => {
      const [x, y, z] = roof(1, u);
      return [x + 0.031 * t * Math.sin(22 * u), y - t * (0.18 + 0.045 * Math.sin(11 * u)), z, t];
    });
    // Pin the gathered curtains against the outside of the front poles.
    textile(p, m, 32, 20, (u, t) => {
      const free = 1 - Math.exp(-((t - 0.65) ** 2) * 45);
      const width = 0.174 + free * (0.785 - 0.51 * t);
      return [
        s * (3.87 - width * u),
        2.39 + 0.26 * u - (2.18 + 0.26 * u) * t,
        2.118 + 0.047 * Math.sin(26 * u - 2 * t) * free,
        free * 0.73,
      ];
    });
    box(p, rope, 3.78 * s, 0.96, 2.124, 0.241, 0.071, 0.046);
    box(p, brass, 3.78 * s, 0.96, 2.15, 0.069, 0.078, 0.014);
  }
  box(p, m.wood, 0, 2.71, 2.145, 3.34, 0.56, 0.087);
  mesh(p, panel, weatheredSign(), 0, 2.71, 2.19, 3.26, 0.505, 1);
  for (const s of sides) {
    rod(p, rope, [s * 1.32, 2.91, 2.12], [s * 1.32, 3.18, 2.02], 0.019);
    for (const y of [2.54, 2.88]) cyl(p, brass, s * 1.55, y, 2.198, 0.021, 0.015).rotation.x = Math.PI / 2;
  }
}

function desk(p, m, light) {
  const paper = fieldMap();
  shadow(p, m, -1, 0.46, 4.15, 1.84);
  for (let j = 0; j < 5; j++) round(p, m.wood, -1.083, 0.87, 0.09 + j * 0.19, 3.064, 0.065, 0.187, 0.008);
  for (const x of [-2.44, 0.31])
    for (const z of [0.14, 0.8]) {
      box(p, m.steel, x, 0.423, z, 0.074, 0.846, 0.074);
      shadow(p, m, x, z, 0.46, 0.48);
    }
  for (const s of sides) box(p, m.wood, -1.08, 0.778, 0.47 + s * 0.33, 2.92, 0.116, 0.06);
  // Corkboard, pins, ration orders and provisional routing notes.
  box(p, m.wood, -1.28, 1.37, -1.905, 2.8, 1.37, 0.106);
  mesh(p, panel, paper, -1.69, 1.39, -1.846, 1.783, 1.189, 1).rotation.z = -0.024;
  for (const s of sides)
    for (const d of sides)
      cyl(p, 0xa03722, -1.69 + s * 0.84, 1.39 + d * 0.53, -1.835, 0.021, 0.019).rotation.x = Math.PI / 2;
  for (let k = 0; k < 4; k++) {
    const x = -0.581 + (k % 2) * 0.318,
      y = 1.104 + Math.floor(k / 2) * 0.55;
    const note = group(p, x, y, -1.839);
    note.rotation.z = Math.sin(k * 7) * 0.098;
    box(note, k === 1 ? 0xefbb75 : enamel, 0, 0, 0, 0.287, 0.398, 0.006);
    for (let j = 0; j < 8; j++)
      box(note, 0x514736, -0.018, 0.098 - j * 0.032, 0.004, 0.18 + 0.04 * Math.sin(j), 0.007, 0.002);
    cyl(note, 0xa03722, 0, 0.175, 0.008, 0.014, 0.01).rotation.x = Math.PI / 2;
  }
  const chart = group(p, -1.45, 0.905, 0.45);
  chart.rotation.y = -0.18;
  mesh(chart, panel, paper, 0, 0, 0, 0.87, 0.58, 1).rotation.x = -Math.PI / 2;
  rod(chart, 0xbc4321, [-0.36, 0.008, 0.12], [-0.18, 0.008, 0.163], 0.008);
  cyl(chart, black, 0.27, 0.014, -0.166, 0.067, 0.025);
  cyl(chart, enamel, 0.27, 0.029, -0.166, 0.055, 0.006);
  box(chart, 0xb43021, 0.27, 0.033, -0.166, 0.006, 0.003, 0.086).rotation.y = -0.26;
  // Enamel mug with rolled lip, handle and coffee.
  cyl(p, enamel, -2.13, 0.976, 0.539, 0.062, 0.147);
  ring(p, 0x203645, -2.13, 1.05, 0.539, 0.062, 0.005).rotation.x = Math.PI / 2;
  cyl(p, 0x29180f, -2.13, 1.05, 0.539, 0.056, 0.003);
  ring(p, enamel, -2.194, 0.98, 0.539, 0.043, 0.009);
  // A cabled microphone, vented steel chassis and a lit tuning scale.
  const a = group(p, -0.38, 0.904, 0.39);
  round(a, m.paint, 0, 0.171, 0, 0.838, 0.342, 0.397, 0.025);
  round(a, black, 0, 0.171, 0.198, 0.798, 0.296, 0.012, 0.006);
  for (let i = 0; i < 5; i++) {
    const x = -0.28 + i * 0.119;
    cyl(a, m.steel, x, 0.099, 0.228, 0.036, 0.061).rotation.x = Math.PI / 2;
    box(a, enamel, x, 0.112, 0.259, 0.005, 0.022, 0.003).rotation.z = Math.cos(i);
  }
  box(a, light, -0.066, 0.238, 0.205, 0.516, 0.067, 0.006);
  for (let i = 0; i < 31; i++)
    box(a, black, -0.313 + i * 0.0164, 0.259, 0.21, 0.004, i % 5 ? 0.015 : 0.034, 0.004);
  for (let i = 0; i < 11; i++) box(a, m.steel, 0.287, 0.053 + i * 0.023, 0.206, 0.142, 0.008, 0.006);
  cyl(a, m.steel, 0.321, 0.685, -0.076, 0.009, 0.72);
  cyl(a, black, 0.321, 0.384, -0.076, 0.022, 0.119);
  round(a, black, -0.492, 0.035, 0.231, 0.127, 0.068, 0.196, 0.024);
  for (let j = 0; j < 6; j++) box(a, m.steel, -0.492, 0.068, 0.169 + j * 0.014, 0.096, 0.006, 0.006);
  wire(
    a,
    black,
    [
      [-0.36, 0.047, 0.207],
      [-0.366, 0.019, 0.412],
      [-0.42, 0.024, 0.49],
      [-0.493, 0.021, 0.46],
      [-0.49, 0.031, 0.321],
    ],
    0.008,
  );
}

function lockers(p, m) {
  shadow(p, m, 1.79, 0, 3.97, 2.81);
  for (let i = 0; i < 4; i++) {
    const a = group(p, 1.11 + (i % 2) * 1.35, i < 2 ? 0 : 0.795, 0);
    const color = i % 3 ? m.paint : m.wood;
    box(a, color, 0, 0.392, 0, 1.25, 0.734, 0.91);
    for (let j = 0; j < 5; j++) box(a, color, 0, 0.088 + j * 0.151, 0.459, 1.211, 0.145, 0.019);
    for (const x of [-0.445, 0.445]) {
      box(a, m.steel, x, 0.397, 0, 0.065, 0.794, 1.03);
      for (const y of [0.078, 0.704]) cyl(a, brass, x, y, 0.52, 0.017, 0.014).rotation.x = Math.PI / 2;
    }
    for (const y of [0.034, 0.757]) box(a, m.wood, 0, y, 0, 1.29, 0.067, 1);
    box(a, black, 0, 0.615, 0.472, 0.346, 0.074, 0.013);
    round(a, m.steel, 0, 0.589, 0.498, 0.308, 0.037, 0.059, 0.014);
    // Faded medic cross and cargo stamps.
    box(a, enamel, 0, 0.338, 0.476, 0.438, 0.242, 0.008);
    if (i === 2) {
      for (const s of sides)
        box(a, 0x165951, 0, 0.338, 0.481, s === 1 ? 0.18 : 0.061, s === 1 ? 0.061 : 0.18, 0.003);
    } else {
      for (let j = 0; j < 11; j++)
        box(a, black, -0.16 + j * 0.027, 0.347, 0.481, j % 3 ? 0.011 : 0.02, 0.113, 0.003);
    }
  }
  for (const s of sides) {
    const z = s * 1.12;
    shadow(p, m, 3.07, z, 1.24, 1.21);
    cyl(p, s === 1 ? m.oxide : m.steel, 3.07, 0.54, z, 0.343, 1.08);
    for (const h of [0.06, 0.31, 0.78, 1.059]) cyl(p, m.steel, 3.07, h, z, 0.352, 0.034);
    cyl(p, brass, 3.29, 1.095, z, 0.049, 0.036);
    cyl(p, black, 3.29, 1.115, z, 0.035, 0.006);
  }
}

export function fieldStand(root, geo, x, z) {
  // Geometry is packed in local metres before placing the stand in the world.
  const p = new T.Group(),
    m = campMaterials();
  m.cloth.color.setHex(0xc89554);
  m.wood.color.setHex(0xdab782);
  const light = basic(0xffc879);
  light.color.multiplyScalar(2.3);
  const solid = (dx, dz, w, d, h, b = 0) =>
    geo.add({ x: x + dx, z: z + dz, bottom: 1.25 + b, top: 1.25 + h, w, d });
  shadow(p, m, 0, 0, 10, 6.5);
  for (const side of sides) {
    for (const dx of [-3.74, 0, 3.74]) {
      const h = 3.65 - 0.36 * Math.abs(dx);
      cyl(p, m.wood, dx, h * 0.5, side * 1.99, 0.071, h);
      solid(dx, side * 1.99, 0.16, 0.16, h);
      shadow(p, m, dx, side * 1.99, 0.49, 0.53);
      for (let k = 0; k < 4; k++) cyl(p, rope, dx, h - 0.07 - k * 0.037, side * 1.99, 0.088, 0.026);
    }
    rod(p, m.wood, [side * 3.74, 2.27, -2], [side * 3.74, 2.27, 2], 0.075);
    for (const j of sides) rod(p, m.wood, [j * 3.74, 2.24, side * 2], [0, 3.62, side * 2], 0.09);
    solid(3.07, side * 1.12, 0.7, 0.7, 1.08);
  }
  solid(0, 0, 7.6, 4.1, 3.34, 2.24);
  rod(p, m.wood, [0, 3.67, -2], [0, 3.67, 2], 0.09);
  for (let i = 0; i < 17; i++)
    box(p, m.wood, -3.64 + i * 0.451, 1.12, -2.02, 2.25, 0.439, 0.113).rotation.z = Math.PI / 2;
  solid(0, -2, 7.7, 0.21, 2.3);
  solid(-1.083, 0.46, 3.064, 1, 0.91);
  solid(-0.38, 0.39, 0.84, 0.4, 1.246, 0.904);
  for (const u of [1.11, 2.46]) solid(u, 0, 1.31, 1.08, 1.58);
  canopy(p, m);
  desk(p, m, light);
  lockers(p, m);
  // Pendant above the counter, outside the doorway and out of walking reach.
  const lamp = group(p, -1.35, 2.19, 0.624);
  rod(lamp, black, [0, 0.19, 0], [0, 0.81, 0], 0.012);
  rod(lamp, m.wood, [0, 0.823, -2.624], [0, 0.823, 1.376], 0.036);
  cyl(lamp, m.steel, 0, 0.15, 0, 0.076, 0.14);
  mesh(lamp, new T.CylinderGeometry(0.083, 0.252, 0.11, 24), m.paint, 0, 0.063, 0);
  cyl(lamp, light, 0, 0, 0, 0.19, 0.023);
  p.name = 'Полевая станция';
  bakeCamp(p, m);
  root.add(p);
  p.position.set(x, 0, z);

  halo(root, x - 1.35, 2.19, z + 0.624, 1.13, 0xffad4d, 0.47);
  const pendant = new T.PointLight(0xffbf77, 7.4, 5.9, 1.65);
  pendant.position.copy(lamp.position).add(p.position).add(root.position);
  pendant.position.y -= 0.1;
  return { pendant, yard: campYard(root, geo, m) };
}
