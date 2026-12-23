import * as T from 'three';
import { canvas, TAU } from './model.js';

// The wheel is centred on the hub, with its outer face along local +Z.
// Dimensions in metres. The 16-inch bead sits at r=.2032, the tread at .415.
const radius = 0.415;
const segments = 56;
const pitches = 44;
const split = [0, 0.93, 2.07, 3.04];
function phase(i) {
  return (Math.floor(i / 4) * 4 + split[i % 4]) / pitches;
}

function atlas(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const map = canvas(w, h, draw);
  map.wrapS = T.RepeatWrapping;
  return map;
}

function grain(c, w, h, rand, amount) {
  const img = c.getImageData(0, 0, w, h);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (rand() - 0.5) * amount;
    for (let i = 0; i < 3; i++) img.data[k + i] += n;
  }
  c.putImageData(img, 0, 0);
}

function sidewallMap(rand) {
  return atlas(2048, 192, (c, w, h) => {
    c.fillStyle = '#343332';
    c.fillRect(0, 0, w, h);
    // Mould ridges, concentric ribs and the short knurled bead band.
    for (let i = 0; i < w; i += 4) {
      c.fillStyle = i % 8 ? '#232426' : '#4b4741';
      c.fillRect(i, 132, 1.8, 23);
      c.fillRect(i, 29, 2, 14);
    }
    for (const y of [22, 27, 44, 50, 115, 120, 130, 155, 168, 175]) {
      c.fillStyle = '#191a1b';
      c.fillRect(0, y + 2, w, 2.5);
      c.fillStyle = '#504e49';
      c.fillRect(0, y, w, 1.3);
    }
    function emboss(str, x, y, size, width) {
      c.textAlign = 'center';
      c.font = '900 ' + size + 'px Arial';
      c.fillStyle = '#101112';
      c.fillText(str, x + 1, y + 2, width);
      c.fillStyle = '#8a8477';
      c.fillText(str, x - 1, y - 1, width);
      c.fillStyle = '#464644';
      c.fillText(str, x, y, width);
    }
    emboss('S E V E R    A / T', 1024, 102, 57, 530);
    for (const loc of [475, 1570]) {
      emboss('285/75 R16', loc, 91, 41, 318);
      emboss('122 / 119 S    RADIAL   •   M + S', loc, 109, 14, 312);
    }
    for (const loc of [0, 2048]) emboss('T R A I L    L T', loc, 100, 52, 478);
    for (const x of [250, 660, 1285, 1718])
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i === 1 ? '#514f4a' : '#232222';
        c.beginPath();
        c.moveTo(x + i * 19, 63);
        c.lineTo(x + 14 + i * 19, 63);
        c.lineTo(x + 2 + i * 19, 105);
        c.lineTo(x - 11 + i * 19, 105);
        c.fill();
      }
    // Mud has dried closest to the shoulder. Fine grit remains on the lettering.
    for (let j = 0; j < 232; j++) {
      const u = rand() * w,
        y = rand() ** 2 * 129;
      const r = rand() * 49 + 9;
      const mud = c.createRadialGradient(u, y, 0, u, y, r);
      mud.addColorStop(0, '#a7805948');
      mud.addColorStop(1, '#875b3d00');
      c.fillStyle = mud;
      c.fillRect(u - r, y - r, r * 2, r * 2);
      for (let i = 0; i < 24; i++) {
        c.fillStyle = i % 3 ? '#ab845b64' : '#20190f7e';
        c.fillRect(u + (rand() - 0.5) * r, y + (rand() - 0.5) * r, rand() * 3.5, rand() * 2.4);
      }
    }
    grain(c, w, h, rand, 13);
  });
}

function treadMap(rand) {
  return atlas(2048, 224, (c, w, h) => {
    c.fillStyle = '#383734';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < pitches; i++) {
      for (const s of [-1, 1]) {
        const start = phase(i) * w;
        const span = (phase(i + 1) - phase(i)) * w;
        for (let j = 0; j < 4; j++) {
          const x = start + span * (0.18 + (j % 2) * 0.36 + (s > 0 ? 0.28 : 0)),
            y = h * 0.5 + s * (j < 2 ? 8 : 60);
          c.beginPath();
          c.moveTo(x, y);
          for (let k = 1; k <= 6; k++) {
            c.lineTo(x + Math.sin(k * 2.7) * 3 + k * 0.72, y + s * k * 6.5);
          }
          c.strokeStyle = '#181816';
          c.lineWidth = 1.9;
          c.stroke();
          c.strokeStyle = '#5a564d';
          c.lineWidth = 0.6;
          c.stroke();
        }
      }
    }
    for (let i = 0; i < 7500; i++) {
      c.fillStyle = i % 4 ? '#96745056' : '#0e0f0e80';
      c.fillRect(w * rand(), h * rand(), 1 + rand() * 4, 0.6 + rand() * 2);
    }
    grain(c, w, h, rand, 20);
  });
}

function steelMap(rand) {
  return atlas(512, 512, (c, w, h) => {
    c.fillStyle = '#d6d1c3';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 245; i++) {
      const angle = rand() * TAU;
      const r = ([0.217, 0.197, 0.143, 0.089, 0.055][i % 5] * w) / 0.45 + (rand() - 0.5) * 23;
      const x = w / 2 + Math.cos(angle) * r,
        y = h / 2 + Math.sin(angle) * r;
      const size = rand() * 24 + 3;
      const stain = c.createRadialGradient(x, y, 0, x, y, size);
      stain.addColorStop(0, '#784219a3');
      stain.addColorStop(1, '#713c1800');
      c.fillStyle = stain;
      c.fillRect(x - size, y - size, size * 2, size * 2);
      for (let k = 0; k < 13; k++) {
        c.fillStyle = k % 3 ? '#7136199d' : '#45322385';
        c.fillRect(x + (rand() - 0.5) * size, y + (rand() - 0.5) * size, 1 + rand() * 3, 1 + rand() * 2);
      }
    }
    for (let i = 0; i < 384; i++) {
      const a = rand() * TAU;
      c.strokeStyle = i % 3 ? '#fffbe540' : '#4e3d335a';
      c.lineWidth = 0.3 + rand();
      c.beginPath();
      c.arc(256, 256, rand() * 243, a, a + rand() * 0.22);
      c.stroke();
    }
    grain(c, w, h, rand, 26);
  });
}

// Shared indexed strips keep the number of draw calls independent of the
// number of lugs, pressed ventilation holes and hardware pieces.
function shell() {
  const xyz = [],
    uv = [],
    color = [],
    index = [];
  function point(x, y, z, shade = 1, u = 0.5 + x / 0.45, t = 0.5 + y / 0.45) {
    xyz.push(x, y, z);
    uv.push(u, t);
    if (typeof shade === 'number') color.push(shade, shade, shade);
    else color.push(...shade);
    return xyz.length / 3 - 1;
  }
  function strip(from, to, close = true) {
    for (let i = 0; i < from.length - (close ? 0 : 1); i++) {
      const j = (i + 1) % from.length;
      index.push(from[i], to[i], to[j], from[i], to[j], from[j]);
    }
  }
  function profile(rows, n = segments) {
    let last;
    for (const [r, z, shade, t] of rows) {
      const row = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          a = (u - 0.5) * TAU;
        row.push(point(Math.sin(a) * r, Math.cos(a) * r, z, shade, t == null ? undefined : u, t));
      }
      if (last) strip(last, row, false);
      last = row;
    }
  }
  function finish(parent, map, roughness, metalness, depth) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const m = map?.isMaterial
      ? map
      : new T.MeshStandardMaterial({
          map,
          vertexColors: true,
          roughness,
          metalness,
          bumpMap: map,
          bumpScale: depth,
        });
    const o = new T.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
  }
  return { index, point, strip, profile, finish };
}

function casing(parent, rand) {
  const wall = shell();
  const side = [
    [0.204, 0.107, 0.34],
    [0.218, 0.12, 0.59],
    [0.225, 0.125, 0.85],
    [0.234, 0.127, 1.1],
    [0.239, 0.125, 0.81],
    [0.253, 0.131, 0.96],
    [0.285, 0.141, 1.02],
    [0.324, 0.144, 1],
    [0.356, 0.139, 1.06],
    [0.376, 0.131, 0.86],
    [0.39, 0.116, 0.72],
  ];
  const band = (row) => [...row, (row[0] - 0.204) / 0.19];
  wall.profile(side.slice().reverse().map(band));
  wall.profile(side.filter((_, i) => i % 2 === 0).map(([r, z, c]) => band([r, -z, c * 0.79])));
  wall.finish(parent, sidewallMap(rand), 0.91, 0, 0.012);
}

function tread(parent, rand) {
  const belt = shell();
  const loam = [0.475, 0.329, 0.23];
  const crown = (q) => radius - 0.009 * q * q - 0.029 * q ** 8;
  const widths = [-1, -0.94, -0.85, -0.64, 0, 0.64, 0.85, 0.94, 1];
  belt.profile(widths.map((q) => [Math.max(0.389, crown(q) - 0.012), q * 0.12, loam, 0.5 - q * 0.5]));

  // Each footprint is drawn in developed belt coordinates (across the casing,
  // along the circumference). Project it back onto the crown. A shallow bevel
  // blends the zigzag cutting edges into a continuous rounded contact surface.
  function lug(i, side, poly, offset) {
    const start = phase(i),
      step = phase(i + 1) - start;
    const cx = poly.reduce((sum, p) => sum + p[0], 0) / poly.length;
    const cy = poly.reduce((sum, p) => sum + p[1], 0) / poly.length;
    const light = 0.88 + 0.25 * rand();
    const make = (scale, drop, shade) => {
      const loop = poly.map(([x, y]) => {
        const q = side * (cx + (x - cx) * scale);
        const f = start + step * (cy + (y - cy) * scale + offset);
        const a = (f - 0.5) * TAU;
        const r = crown(q) - drop;
        return belt.point(Math.sin(a) * r, Math.cos(a) * r, 0.121 * q, shade, f, 0.5 - q * 0.5);
      });
      if (side < 0) loop.reverse();
      return loop;
    };
    const foot = make(1.04, 0.015, loam);
    const edge = make(1, 0.0024, 0.46);
    const top = make(0.927, 0, light);
    belt.strip(edge, foot);
    belt.strip(top, edge);
    const centerAngle = (start + step * (cy + offset) - 0.5) * TAU;
    const r = crown(cx);
    const mid = belt.point(
      Math.sin(centerAngle) * r,
      Math.cos(centerAngle) * r,
      side * 0.121 * cx,
      light,
      start + step * (cy + offset),
      0.5 - side * cx * 0.5,
    );
    for (let j = 0; j < top.length; j++) belt.index.push(mid, top[j], top[(j + 1) % top.length]);
  }
  for (let i = 0; i < pitches; i++)
    for (const s of [-1, 1]) {
      const d = i % 2 ? 0.03 : -0.03,
        shift = s < 0 ? 0.39 : 0;
      lug(
        i,
        s,
        [
          [0.045, 0.03],
          [0.245, 0.219],
          [0.423 + d, 0.105],
          [0.466 + d, 0.55],
          [0.395 + d, 0.909],
          [0.216, 1.032],
          [0.046, 0.78],
          [0.083, 0.42],
        ],
        shift,
      );
      lug(
        i,
        s,
        [
          [0.525 + d, 0.14],
          [0.72, 0.27],
          [0.929, 0.073],
          [1, 0.272],
          [0.975, 0.788],
          [0.79, 0.862],
          [0.727, 1.028],
          [0.564 + d, 0.859],
        ],
        shift + 0.092,
      );
    }
  belt.finish(parent, treadMap(rand), 0.87, 0, 0.019);
}

function rim(parent, rand) {
  const steel = shell();
  // Rolled rim lip, drop centre and brake drum behind the open vents.
  steel.profile([
    [0.206, -0.111, 0.15],
    [0.199, -0.106, 0.19],
    [0.193, -0.092, 0.25],
    [0.191, -0.064, 0.17],
    [0.19, 0.016, 0.25],
    [0.187, 0.05, 0.43],
    [0.187, 0.074, 0.71],
    [0.194, 0.105, 0.93],
    [0.201, 0.119, 1],
    [0.213, 0.122, 0.89],
    [0.218, 0.124, 0.62],
    [0.218, 0.13, 0.83],
    [0.209, 0.133, 1.29],
    [0.202, 0.132, 1.04],
    [0.197, 0.127, 0.53],
    [0.19, 0.111, 0.88],
    [0.184, 0.073, 0.74],
    [0.183, 0.058, 0.41],
    [0.179, 0.056, 0.49],
    [0.177, 0.06, 0.81],
  ]);
  steel.profile(
    [
      [0.176, -0.017, 0.045],
      [0.173, 0.011, 0.104],
      [0.164, 0.018, 0.079],
      [0.001, 0.018, 0.049],
    ],
    32,
  );

  // Each pressed slot has a full perimeter folded back into the dish. The
  // outer contour tiles exactly onto the next sector without a polygon cap.
  const holes = 10,
    span = TAU / holes;
  const height = (r) => 0.061 + (0.177 - r) * 0.62;
  for (let i = 0; i < holes; i++) {
    function row(edge, lip, z, shade) {
      const loop = [];
      for (let j = 0; j < 16; j++) {
        const t = (j * TAU) / 16,
          x = Math.cos(t),
          y = Math.sin(t);
        const scale = 1 / Math.max(Math.abs(x), Math.abs(y));
        const theta = i * span + (edge ? x * scale * span * 0.5 : x * lip * 0.18);
        const r = 0.144 + (edge ? y * scale * 0.033 : y * lip * 0.019);
        loop.push(steel.point(Math.sin(theta) * r, Math.cos(theta) * r, height(r) + z, shade));
      }
      return loop;
    }
    const inside = row(false, 1.022, -0.017, 0.077);
    const wall = row(false, 0.961, -0.005, 0.23);
    const lip = row(false, 1, 0.001, 0.644);
    const bevel = row(false, 1.158, 0.002, 0.996);
    const outside = row(true, 1, 0, 0.882);
    steel.strip(inside, wall);
    steel.strip(wall, lip);
    steel.strip(lip, bevel);
    steel.strip(bevel, outside);
  }
  steel.profile(
    [
      [0.112, 0.101, 0.94],
      [0.106, 0.109, 1.05],
      [0.099, 0.112, 0.857],
      [0.093, 0.108, 0.71],
      [0.089, 0.104, 0.53],
      [0.076, 0.104, 0.67],
      [0.061, 0.109, 0.72],
      [0.056, 0.11, 0.45],
      [0.053, 0.107, 0.13],
      [0.001, 0.107, 0.24],
    ],
    40,
  );

  // Stacked turned and hexagonal faces, projected into the same chipped
  // enamel UV field so the oxidation continues around the fasteners.
  function turned(x, y, n, rows) {
    let last;
    for (const [r, z, shade] of rows) {
      const loop = [];
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n;
        loop.push(steel.point(x + r * Math.sin(a), y + r * Math.cos(a), z, shade));
      }
      if (last) steel.strip(last, loop);
      last = loop;
    }
    for (let j = 1; j < n - 1; j++) steel.index.push(last[0], last[j + 1], last[j]);
  }
  const rust = [0.44, 0.267, 0.177];
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const x = Math.sin(a) * 0.076,
      y = Math.cos(a) * 0.076;
    turned(x, y, 12, [
      [0.019, 0.106, 0.29],
      [0.017, 0.113, 0.62],
      [0.011, 0.113, 0.58],
    ]);
    turned(x, y, 6, [
      [0.012, 0.113, 0.32],
      [0.012, 0.128, 0.76],
      [0.009, 0.131, i === 3 ? rust : 1.17],
    ]);
  }
  turned(0, 0, 24, [
    [0.053, 0.106, 0.103],
    [0.051, 0.118, 0.306],
    [0.048, 0.123, 0.732],
    [0.043, 0.124, 0.241],
  ]);
  turned(0, 0, 12, [
    [0.039, 0.123, 0.153],
    [0.036, 0.142, 0.18],
    [0.032, 0.146, 0.3],
  ]);
  turned(0, 0, 20, [
    [0.027, 0.146, 0.68],
    [0.023, 0.147, 0.25],
  ]);
  turned(0, 0, 6, [
    [0.013, 0.147, rust],
    [0.012, 0.151, 0.424],
  ]);
  turned(0.171, 0.04, 7, [
    [0.006, 0.055, 0.08],
    [0.005, 0.099, 0.095],
    [0.004, 0.102, 0.283],
  ]);
  steel.finish(parent, steelMap(rand), 0.54, 0.47, 0.008);
}

// Beyond the close chase camera the individual tread bevels are subpixel.
// Keep the painted surfaces and vent silhouette, sharing the same maps,
// and collapse the shoulder blocks into a grooved crown.
function distant(near) {
  const far = new T.Group();
  const [side, tread, rim] = near.children;
  const wall = shell(),
    belt = shell(),
    dish = shell();
  wall.profile(
    [
      [0.205, -0.113, 0.49, 0.01],
      [0.315, -0.14, 0.72, 0.59],
      [0.39, -0.113, 0.77, 0.98],
    ],
    24,
  );
  wall.profile(
    [
      [0.39, 0.113, 0.82, 0.98],
      [0.361, 0.136, 0.86, 0.83],
      [0.321, 0.144, 1, 0.619],
      [0.267, 0.136, 0.92, 0.334],
      [0.22, 0.122, 0.85, 0.084],
      [0.204, 0.112, 0.58, 0.004],
    ],
    28,
  );
  wall.finish(far, side.material);
  belt.profile(
    [
      [0.39, -0.114, 0.91, 0.98],
      [0.406, -0.09, 0.96, 0.88],
      [0.412, -0.064, 1, 0.781],
      [0.406, -0.055, 0.33, 0.74],
      [0.414, -0.045, 1, 0.693],
      [0.415, -0.008, 0.98, 0.54],
      [0.411, 0, 0.39, 0.5],
      [0.415, 0.008, 0.98, 0.46],
      [0.414, 0.045, 1, 0.307],
      [0.406, 0.055, 0.33, 0.26],
      [0.412, 0.064, 1, 0.219],
      [0.406, 0.09, 0.96, 0.12],
      [0.39, 0.114, 0.91, 0.02],
    ],
    28,
  );
  belt.finish(far, tread.material);
  dish.profile(
    [
      [0.204, -0.114, 0.44],
      [0.19, -0.078, 0.11],
      [0.188, 0.073, 0.58],
      [0.217, 0.125, 0.92],
      [0.202, 0.133, 1.06],
      [0.18, 0.058, 0.57],
      [0.133, 0.09, 0.85],
      [0.099, 0.109, 0.88],
      [0.056, 0.112, 0.63],
      [0.047, 0.126, 0.19],
      [0.041, 0.142, 0.23],
      [0.002, 0.144, 0.29],
    ],
    24,
  );
  // Punched shadows and fastener faces remain distinct on a distant rim.
  for (let i = 0; i < 16; i++) {
    const vent = i < 10;
    const a = vent ? (i * TAU) / 10 : ((i - 10) * TAU) / 6;
    const n = vent ? 8 : 6;
    const ring = [];
    for (let j = 0; j < n; j++) {
      const theta = (j * TAU) / n;
      const r = (vent ? 0.144 : 0.076) + Math.cos(theta) * (vent ? 0.019 : 0.012);
      const t = a + Math.sin(theta) * (vent ? 0.178 : 0.164);
      ring.push(
        dish.point(
          Math.sin(t) * r,
          Math.cos(t) * r,
          vent ? 0.07 + (0.177 - r) * 0.62 : 0.121,
          vent ? 0.043 : 1.17,
        ),
      );
    }
    for (let j = 1; j < n - 1; j++) dish.index.push(ring[0], ring[j + 1], ring[j]);
  }
  dish.finish(far, rim.material);
  far.visible = false;
  return far;
}

export function roadTyre() {
  const parent = new T.Group();
  let seed = 19767;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  casing(parent, rand);
  tread(parent, rand);
  rim(parent, rand);
  const wheel = new T.Group();
  const lod = new T.LOD();
  lod.addLevel(parent, 0);
  lod.addLevel(distant(parent), 8, 0.15);
  wheel.add(lod);
  return wheel;
}
