import { stitch } from './pack.js';
import { portrait } from './portrait.js';
import * as T from 'three';
import { batch, group, mesh, box, ball, rod, ring, canvas, weather } from './model.js';
import { surface, wire } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Shell, trim, trousers, reflectors, scarf.
const wardrobe = [
  [0xeee5cc, 0x847c66, 0x4a5c59, 0xb83925, 0x794738],
  [0x4f6358, 0x243436, 0x353331, 0x89947a, 0x584132],
  [0xd58a31, 0x6a4725, 0x394348, 0xbebda9, 0x383937],
  [0x517484, 0x374445, 0x5d5244, 0xb9b697, 0xa86c38],
  [0x574b40, 0x262829, 0x3e463f, 0xce8c45, 0x6e6250],
  [0x864539, 0x4d302e, 0x313941, 0xba9272, 0xaf8253],
  [0x2a424e, 0x26292b, 0x393a3a, 0xff7a28, 0x815338],
  [0x7b432c, 0x2e2422, 0x3a3934, 0xff4020, 0xb42b1b],
  [0x494a42, 0x332c29, 0x403732, 0xff4020, 0xc83425],
  [0x363437, 0x181e20, 0x485050, 0xff4020, 0xa82319],
  [0x315b60, 0x182e36, 0x3a3934, 0xf6b76b, 0xc06630],
];
const styles = new Map();
function recolour(geometry, female, index) {
  const key = geometry.uuid + '-' + index;
  if (styles.has(key)) return styles.get(key);
  const g = geometry.clone(),
    attr = g.attributes.color;
  const palette = (
    female
      ? [0x795045, 0x513834, 0x29333a, 0xcc9966, 0x675b4e]
      : [0x425b5a, 0x27383c, 0x44463c, 0xa49373, 0x6f5446]
  ).map((x) => new T.Color(x));
  const hues = wardrobe[index].map((x) => new T.Color(x));
  const c = new T.Color();
  for (let i = 0; i < attr.count; i++) {
    c.fromBufferAttribute(attr, i);
    for (let k = 0; k < palette.length; k++) {
      const a = palette[k],
        s = c.r / a.r;
      if (s > 0.56 && s < 1.24 && Math.abs(c.g - a.g * s) < 0.0001 && Math.abs(c.b - a.b * s) < 0.0001) {
        const b = hues[k];
        attr.setXYZ(i, b.r * s, b.g * s, b.b * s);
        break;
      }
    }
  }
  // Different coat cuts, fabric tension around the waist and elbows,
  // and a soft gaiter that folds down unevenly against each neckline.
  const vert = g.attributes.position;
  const build = [-0.06, 0.03, 0.016, -0.017, 0.15, 0.061, 0.168, 0.101, 0.066, 0.023, 0.018][index];
  for (let k = 0; k < vert.count; k++) {
    let x = vert.getX(k),
      y = vert.getY(k),
      z = vert.getZ(k);
    const angle = Math.atan2(x, z + 0.02);
    const zone = T.MathUtils.smoothstep(y, 0.9, 1.09) * (1 - T.MathUtils.smoothstep(y, 1.26, 1.52));
    const crease = 0.0032 * Math.cos(87 * y + 2.4 * Math.sin(2 * angle + y * 8) + 0.65 * index);
    const collar = y > 1.467 && Math.abs(x) < 0.157 && Math.abs(z + 0.036) < 0.141;
    if (collar) {
      const front = T.MathUtils.smoothstep(z, -0.05, 0.096);
      const rim = T.MathUtils.smoothstep(y, 1.463, 1.519);
      y -=
        rim * (front * 0.026 + 0.01 * Math.sin(3 * angle + index) + 0.006 * Math.cos(angle * 2 + 4 * index));
      z += front * rim * 0.027;
      x *= 0.952 + 0.04 * Math.sin(12 * angle + 51 * y);
    } else if (Math.abs(x) < 0.23) {
      x *= 1 + zone * (build + crease * 3);
      z += zone * ((z + 0.017) * build + crease + (index === 6 ? 0.014 : 0));
    }
    if (y > 0.36 && y < 0.9) {
      x *= 1 + build * 0.21;
      z *= 1 + build * 0.48;
    }
    vert.setXYZ(k, x, y, z);
  }
  g.computeVertexNormals();
  styles.set(key, g);
  return g;
}
export function dress(body, j, i, female, hostile, hero) {
  const trader = !hero && !hostile && i === 13;
  const style = hero ? 10 : hostile ? 7 + (i % 3) : trader ? 6 : i % 6;
  const jacket = body.getObjectByName('Jacket');
  jacket.geometry = recolour(jacket.geometry, female, style);
  const { hair } = portrait(body, i, female, hostile, hero);
  details(body, j, hair, i, style, female, hostile, hero);
  if (trader) {
    wearHair(body, hair);
    const cap = group(body, 0, 1.75, 0.019);
    const wool = surface(1, 0x282f35, 0.93, 0, 0.001);
    const material = new T.MeshStandardMaterial({ color: 0x293844, roughness: 0.9 });
    ball(cap, material, 0, 0.01, 0, 0.103, 0.074, 0.12);
    const cuff = mesh(
      cap,
      new T.CylinderGeometry(0.101, 0.1, 0.047, 28, 2, true),
      wool,
      0,
      -0.011,
      0,
      1,
      1,
      1.15,
    );
    cuff.rotation.x = 0.05;
    ball(cap, material, 0, -0.019, -0.1, 0.102, 0.012, 0.089).rotation.x = 0.056;
    box(cap, 0xbf8a40, 0, 0.001, -0.119, 0.042, 0.016, 0.004);
    j.Head.attach(cap);
  }
  if (hostile) {
    const wrap = surface(3, 0xff4733, 0.89, 0, 0.002, 'field');
    wrap.color.multiplyScalar(2.7);
    const faceWrap = new T.LatheGeometry(
      [
        [0.049, 1.53],
        [0.087, 1.55],
        [0.09, 1.569],
        [0.096, 1.583],
        [0.094, 1.592],
        [0.096, 1.612],
        [0.097, 1.628],
        [0.093, 1.639],
        [0.089, 1.64],
      ].map(([r, h]) => new T.Vector2(r, h)),
      32,
    );
    const pos = faceWrap.attributes.position;
    for (let n = 0; n < pos.count; n++) {
      const x = pos.getX(n),
        z = pos.getZ(n),
        y = pos.getY(n);
      pos.setXYZ(
        n,
        x * 0.94,
        y - 0.013 * Math.abs(x / 0.097) + Math.sin(x * 73 + z * 85) * 0.002,
        z * 1.06 - 0.014 + 0.003 * Math.cos(y * 210 + x * 33),
      );
    }
    faceWrap.computeVertexNormals();
    wrap.side = T.DoubleSide;
    const scarf = mesh(body, faceWrap, wrap, 0, 0, 0);
    j.Head.attach(scarf);
    const vest = group(body, 0, 1.298, 0);
    const plate = surface(3, 0x45504f, 0.78, 0.12, 0.004, 'field');
    plate.color.multiplyScalar(2);
    const straps = surface(3, 0x484640, 0.92, 0.04, 0.005, 'field');
    const panel = new RoundedBoxGeometry(0.347, 0.287, 0.087, 3, 0.04);
    const patch = new RoundedBoxGeometry(0.09, 0.125, 0.052, 2, 0.012);
    for (const k of [-1, 1]) {
      mesh(vest, panel, plate, 0, -0.017, k * 0.131 + 0.017);
      for (const sign of [-1, 1]) {
        box(vest, straps, sign * 0.125, 0.094, k * 0.124 + 0.019, 0.057, 0.189, 0.026).rotation.x = -k * 0.26;
        if (k === 1)
          box(vest, wrap, sign * 0.04, 0.048, 0.194, 0.021, 0.098, 0.003).rotation.z = -sign * 0.96;
      }
    }
    for (const sign of [-1, 1]) {
      box(vest, straps, sign * 0.125, 0.181, 0.012, 0.055, 0.021, 0.229).rotation.z = -sign * 0.23;
      box(vest, 0x90846c, sign * 0.125, 0.073, -0.134, 0.064, 0.027, 0.016);
    }
    for (const n of [-1, 0, 1]) {
      mesh(vest, patch, plate, n * 0.102, -0.076, -0.173);
      box(vest, straps, n * 0.102, -0.048, -0.201, 0.091, 0.039, 0.01);
      box(vest, 0x817862, n * 0.102, -0.062, -0.208, 0.014, 0.012, 0.004);
    }
    batch(vest);
    j.Spine2.attach(vest);
  }
  if (trader) {
    const leather = surface(3, 0xba7a52, 0.72, 0.04, 0.001, 'field');
    const chest = group(body, 0, 1.215, -0.159);
    const bag = mesh(chest, new RoundedBoxGeometry(0.23, 0.154, 0.066, 3, 0.021), leather, 0, 0, -0.016);
    bag.rotation.z = 0.12;
    box(chest, 0x352820, 0, 0.03, -0.049, 0.222, 0.046, 0.012).rotation.z = 0.12;
    box(chest, 0xa58a59, 0, 0.019, -0.061, 0.029, 0.032, 0.012);
    rod(chest, 0x402b21, [-0.132, 0.278, 0.064], [0.175, -0.173, 0.012], 0.023);
    j.Spine2.attach(chest);
  }
  if (style === 0) {
    const badge = group(body, 0.105, 1.329, -0.157);
    for (const k of [0, 1]) box(badge, 0xbd341e, 0, 0, 0, k ? 0.017 : 0.061, k ? 0.061 : 0.017, 0.006);
    j.Spine2.attach(badge);
  }
}

// Curved ribbons follow the chest instead of rigid sticks at the shoulders.
function belt(g, material, pts, width) {
  const path = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
  const shape = new T.PlaneGeometry(width, 1, 1, 20);
  const { position, uv } = shape.attributes;
  const up = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const t = uv.getY(i),
      p = path.getPoint(t);
    const v = path.getTangent(t);
    up.set(-v.y, v.x, 0).normalize();
    if (Math.abs(v.z) > 0.78) up.set(-1, 0, 0);
    if (up.x > 0) up.negate();
    p.addScaledVector(up, position.getX(i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  shape.computeVertexNormals();
  material.side = T.DoubleSide;
  return mesh(g, shape, material, 0, 0, 0);
}
// The original crop includes tapered strands at the temples and nape.
// Compress only the part covered by a cap and share the fitted geometry.
const cropped = new WeakMap();
function wearHair(body, hair) {
  const original = hair.geometry;
  if (!cropped.has(original)) {
    const fit = original.clone();
    const pos = fit.attributes.position;
    hair.updateWorldMatrix(true, false);
    const frame = body.matrixWorld.clone().invert().multiply(hair.matrixWorld);
    const inverse = frame.clone().invert(),
      point = new T.Vector3();
    for (let k = 0; k < pos.count; k++) {
      point.fromBufferAttribute(pos, k).applyMatrix4(frame);
      const pressure = T.MathUtils.smoothstep(point.y, 1.675, 1.747);
      point.x *= 1 - pressure * 0.2;
      point.z = 0.016 + (point.z - 0.016) * (1 - pressure * 0.28);
      if (point.y > 1.721) point.y = 1.721 + 0.21 * (point.y - 1.721);
      point.applyMatrix4(inverse);
      pos.setXYZ(k, point.x, point.y, point.z);
    }
    fit.computeVertexNormals();
    cropped.set(original, fit);
  }
  hair.geometry = cropped.get(original);
}

// A little repeating swatch of V-shaped stitches. Keep it in linear space
// so the same yarn height can drive bump and diffuse from one texture.
let ribbing;
function knit() {
  if (ribbing) return ribbing;
  const size = 128,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x % 16) / 16 - 0.5;
      const v = (2 * Math.PI * y) / 16;
      const rib = 0.5 + 0.5 * Math.cos(2 * Math.PI * u);
      const loop = 0.5 + 0.5 * Math.sin(v + Math.abs(u) * 9);
      const lint = Math.sin((y * size + x) * 7.95) * Math.cos(y * 831 + x * 66);
      const grey = Math.round(113 + 68 * rib + 44 * loop + 21 * lint);
      const k = (y * size + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = grey;
      data[k + 3] = 255;
    }
  const mat = new T.DataTexture(data, size, size);
  mat.wrapS = mat.wrapT = T.RepeatWrapping;
  mat.repeat.set(10, 2.8);
  mat.generateMipmaps = true;
  mat.minFilter = T.LinearMipmapLinearFilter;
  mat.magFilter = T.LinearFilter;
  mat.anisotropy = 4;
  mat.needsUpdate = true;
  ribbing = mat;
  return ribbing;
}

function watchCap(body, head, hair, color) {
  wearHair(body, hair);
  const hat = group(body, 0, 1.73, 0.016);
  hat.name = 'Шапка с отворотом';
  const pairs = [
    [0.075, -0.015],
    [0.097, -0.016],
    [0.101, -0.012],
    [0.101, -0.008],
    [0.099, -0.006],
    [0.101, -0.003],
    [0.098, 0.015],
    [0.1, 0.024],
    [0.097, 0.028],
    [0.091, 0.027],
    [0.092, 0.032],
    [0.093, 0.049],
    [0.088, 0.062],
    [0.074, 0.076],
    [0.056, 0.089],
    [0.031, 0.098],
    [0, 0.101],
  ];
  const map = knit();
  const fabric = new T.MeshStandardMaterial({
    map,
    color,
    roughness: 0.91,
    vertexColors: true,
    bumpMap: map,
    bumpScale: 0.0026,
  });
  const g = new T.LatheGeometry(
    pairs.map((p) => new T.Vector2(...p)),
    96,
  );
  const a = g.attributes.position;
  const shades = new Float32Array(a.count * 3);
  for (let k = 0; k < a.count; k++) {
    const x = a.getX(k),
      y = a.getY(k),
      z = a.getZ(k),
      angle = Math.atan2(x, z);
    const seam =
      Math.pow(0.5 + 0.5 * Math.cos(6 * angle - 0.31), 18) * T.MathUtils.smoothstep(y, 0.03, 0.077);
    const cuff = k % pairs.length;
    const light = cuff === 9 ? 0.46 : cuff === 8 || cuff === 2 ? 1.25 : cuff < 9 ? 1.08 : 0.92;
    shades.fill(light * (1 - 0.33 * seam), k * 3, k * 3 + 3);
    const r = 1 + 0.016 * Math.cos(angle * 24) + 0.017 * Math.sin(angle * 7 + y * 60) - 0.055 * seam;
    a.setXYZ(
      k,
      x * r + 0.007 * y * 9,
      y + 0.017 * Math.cos(angle + 3.5) * Math.max(0, 1 - 10 * y) - seam * 0.003,
      z * r * 1.24 + 0.022 * y * 10,
    );
  }
  g.setAttribute('color', new T.BufferAttribute(shades, 3));
  g.computeVertexNormals();
  mesh(hat, g, fabric, 0, 0, 0);
  const tab = surface(3, 0xffb558, 0.91, 0, 0.001, 'field');
  tab.color.multiplyScalar(2.8);
  const fold = mesh(hat, new RoundedBoxGeometry(0.026, 0.032, 0.006, 1, 0.002), tab, 0.059, -0.016, 0.103);
  fold.rotation.set(-0.08, 0.73, -0.135);
  head.attach(hat);
}
function details(body, j, hair, i, style, female, hostile, hero) {
  if (hero) watchCap(body, j.Head, hair, 0x465764);
  if (!female && !hero && ((!hostile && [2, 6, 11, 15].includes(i)) || (hostile && [1, 4, 8].includes(i))))
    watchCap(body, j.Head, hair, hostile ? 0x434544 : i === 15 ? 0xa55429 : 0x354952);
  if (!hostile && !hero && [1, 3, 8, 17].includes(i)) {
    const frame = group(body, 0, female ? 1.684 : 1.695, female ? -0.097 : -0.102);
    frame.name = 'Очки';
    const steel = new T.MeshStandardMaterial({ color: 0x86664e, roughness: 0.32, metalness: 0.62 });
    const glass = new T.MeshStandardMaterial({
      color: 0x96c2c3,
      roughness: 0.13,
      transparent: true,
      opacity: 0.077,
      depthWrite: false,
      envMapIntensity: 1.7,
      side: T.BackSide,
    });
    // A single curved shell per lens. Leave the face and lashes visible.
    const disk = new T.CircleGeometry(0.024, 24, 0, Math.PI * 2);
    disk.attributes.position.setZ(0, -0.0038);
    disk.computeVertexNormals();
    for (const s of [-1, 1]) {
      const lens = ring(frame, steel, s * 0.034, 0, 0, 0.024, 0.00145);
      lens.scale.set(1.12, 0.78, 1);
      lens.rotation.y = -s * 0.14;
      const pane = mesh(frame, disk, glass, s * 0.034, 0, 0, 1.12, 0.78, 1);
      pane.rotation.y = lens.rotation.y;
      pane.castShadow = false;
      box(frame, steel, s * 0.061, 0.006, 0.004, 0.006, 0.004, 0.009);
      box(frame, steel, s * 0.009, -0.004, 0.002, 0.003, 0.009, 0.008).rotation.z = -s * 0.22;
      wire(
        frame,
        steel,
        [
          [s * 0.061, 0.007, 0.004],
          [s * 0.073, 0.006, 0.038],
          [s * 0.081, 0.001, 0.092],
          [s * 0.082, -0.009, 0.105],
        ],
        0.0019,
      );
    }
    wire(
      frame,
      steel,
      [
        [-0.009, 0.004, -0.003],
        [0, 0.008, -0.006],
        [0.009, 0.004, -0.003],
      ],
      0.0015,
    );
    stitch(frame);
    j.Head.attach(frame);
  }
  if (hostile || style === 6) return;
  const torso = group(body);
  const web = surface(3, style === 0 ? 0x9b704f : 0x5b574a, 0.84, 0.02, 0.006, 'field');
  web.color.multiplyScalar(2.36);
  const lining = surface(3, 0x383731, 0.93, 0, 0.004, 'field');
  const agedMetal = surface(2, 0xb5a998, 0.47, 0.43, 0.002);
  if (hero || [1, 2, 3, 5].includes(style)) {
    const hood = surface(3, wardrobe[style][0], 0.92, 0, 0.003, 'field');
    hood.color.multiplyScalar(2.13);
    const curve = [
      [-0.124, 1.49, -0.062],
      [-0.151, 1.48, 0.047],
      [-0.122, 1.432, 0.132],
      [0.004, 1.37, 0.183],
      [0.132, 1.432, 0.132],
      [0.147, 1.49, 0.046],
      [0.117, 1.49, -0.06],
    ];
    wire(torso, hood, curve, 0.044);
    for (const s of [-1, 1]) {
      wire(
        torso,
        lining,
        [
          [s * 0.105, 1.502, -0.082],
          [s * 0.084, 1.455, -0.124],
          [s * 0.077, 1.401, -0.142],
          [s * 0.081, 1.36 + 0.018 * s, -0.147],
        ],
        0.0034,
      );
      box(torso, agedMetal, s * 0.081, 1.361 + 0.018 * s, -0.148, 0.01, 0.018, 0.009);
    }
  }
  if (style === 0 || style === 4) {
    belt(
      torso,
      web,
      [
        [0.16, 1.05, -0.107],
        [0.084, 1.184, -0.153],
        [-0.018, 1.309, -0.162],
        [-0.101, 1.423, -0.131],
        [-0.126, 1.507, -0.04],
        [-0.134, 1.49, 0.083],
      ],
      0.042,
    );
    const pouch = group(body, 0.135, 1.031, -0.133);
    const bag = surface(3, style === 0 ? 0x984635 : 0x6c604a, 0.8, 0.04, 0.008, 'field');
    bag.color.multiplyScalar(3.4);
    mesh(pouch, new RoundedBoxGeometry(0.196, 0.174, 0.079, 2, 0.026), bag, 0, 0, 0);
    mesh(pouch, new RoundedBoxGeometry(0.196, 0.065, 0.031, 2, 0.014), web, 0, 0.042, -0.037);
    box(pouch, agedMetal, 0, 0.014, -0.06, 0.04, 0.028, 0.007);
    pouch.rotation.set(0.12, -0.43, -0.14);
    j.Hips.attach(pouch);
  } else if (style === 2 || hero || style === 1) {
    for (const s of [-1, 1]) {
      const pts = [
        [s * 0.183, 1.192, -0.038],
        [s * 0.135, 1.261, -0.118],
        [s * 0.124, 1.356, -0.142],
        [s * 0.139, 1.442, -0.115],
        [s * 0.143, 1.518, -0.011],
        [s * 0.145, 1.483, 0.113],
        [s * 0.125, 1.354, 0.162],
      ];
      belt(torso, lining, pts, 0.061);
      belt(
        torso,
        web,
        pts.map(([x, y, z]) => [x, y, z - 0.003]),
        0.041,
      );
      box(torso, agedMetal, s * 0.131, 1.4, -0.146, 0.052, 0.026, 0.013).rotation.y = -s * 0.33;
      box(torso, lining, s * 0.13, 1.4, -0.152, 0.036, 0.011, 0.015).rotation.y = -s * 0.33;
    }
    const radio = group(torso, -0.126, 1.304, -0.156);
    radio.rotation.y = 0.31;
    mesh(radio, new RoundedBoxGeometry(0.072, 0.121, 0.051, 2, 0.008), lining, 0, 0, 0);
    for (let n = 0; n < 6; n++) box(radio, 0x55554b, 0, 0.008 - n * 0.005, -0.027, 0.05, 0.0018, 0.003);
    rod(radio, lining, [-0.022, 0.052, 0], [-0.034, 0.162, 0.01], 0.0048);
    box(radio, 0x9eaa8e, 0.001, 0.032, -0.027, 0.042, 0.015, 0.003);
    box(radio, web, 0, -0.034, -0.028, 0.083, 0.021, 0.006);
  }
  batch(torso);
  j.Spine2.attach(torso);
}
