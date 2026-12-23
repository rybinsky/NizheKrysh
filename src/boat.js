import { breeze } from './weather.js';
import { hull, cabin } from './hull.js';
import * as T from 'three';
import {
  group,
  box,
  mesh,
  cyl,
  ball,
  ring,
  rod,
  basic,
  batch,
  label,
  canvas,
  weather,
  TAU,
} from './model.js';
import { surface, wire, halo } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export function cutter(scene) {
  const p = group(scene),
    steel = surface(2, 0x939d9c, 0.42, 0.58, 0.012),
    paint = surface(0, 0xffffff, 0.42, 0.23, 0.007),
    black = surface(2, 0x474a46, 0.71, 0.07),
    cream = surface(1, 0xffffff, 0.49, 0.19, 0.009),
    deck = surface(3, 0x898b82, 0.61, 0.05),
    red = surface(0, 0xb88c71, 0.46, 0.21),
    glow = basic(0xffedd0);
  const chrome = new T.MeshStandardMaterial({
    color: 0xd5d1c8,
    roughness: 0.25,
    metalness: 0.79,
    envMapIntensity: 2,
  });
  const lens = new T.MeshPhysicalMaterial({
    color: 0x243b3c,
    roughness: 0.13,
    metalness: 0.14,
    clearcoat: 1,
    envMapIntensity: 1.8,
  });
  const glass = lens;
  function rounded(m, x, y, z, w, h, d, r = 0.03) {
    return mesh(p, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z);
  }
  hull(p, { red, paint, steel, black, cream, chrome, deck });
  cabin(p, { chrome, steel, cream, black, paint, glass });
  rounded(cream, 0, 1.61, -0.89, 2.48, 1.91, 2.42, 0.088);
  box(p, steel, 0, 2.61, -0.89, 2.78, 0.11, 2.73);
  rounded(paint, 0, 2.71, -0.89, 2.76, 0.13, 2.7);
  for (let side of [-1, 1]) {
    let x = side * 1.47;
    cyl(p, steel, side * 0.95, 1.92, 0.62, 0.106, 2.64);
    cyl(p, black, side * 0.95, 3.26, 0.62, 0.16, 0.12);
    box(p, paint, side * 0.99, 1.48, 2.22, 0.14, 1.86, 0.18).rotation.x = 0.28;
    rod(p, steel, [side * 0.98, 0.8, 1.58], [side * 0.98, 2.36, 2.47], 0.068);
    ball(p, glow, side * 1.01, 2.49, 0.54, 0.119);
    cyl(p, basic(side > 0 ? 0x64eeaa : 0xff4c27), side * 1.19, 2.85, -1.75, 0.09, 0.18);
  }
  rounded(paint, 0, 2.37, 2.46, 2.2, 0.19, 0.17);
  for (let x of [-0.73, 0.73]) box(p, steel, x, 0.96, 1.95, 0.12, 0.7, 0.72);
  for (let i = -29; i <= 29; i++)
    cyl(p, i % 3 ? steel : chrome, i * 0.022, 1.14, 1.95, 0.36, 0.021).rotation.z = Math.PI / 2;
  for (let i of [-0.71, 0.71]) cyl(p, paint, i, 1.14, 1.95, 0.456, 0.068).rotation.z = Math.PI / 2;
  rod(p, steel, [0, 1.28, 2.14], [0, 2.46, 2.6]);
  rod(p, black, [0, 2.4, 2.58], [0, 1.72, 2.58], 0.023);

  for (let i of [-1, 1]) {
    const x = i * 1.02;
    for (let j = 0; j < 8; j++) cyl(p, chrome, i * 0.95, 2.65 + j * 0.079, 0.62, 0.112, 0.018);
    rounded(steel, x, 2.83, 0.374, 0.245, 0.255, 0.2);
    ball(p, glow, x, 2.83, 0.5, 0.089, 0.089, 0.047);
    halo(p, x, 2.84, 0.56, 0.96, 0xffaa4f, 0.68);
    rod(p, black, [x, 1.67, 2.29], [x, 2.36, 2.49], 0.13);
    rod(p, paint, [x, 1.88, 2.36], [x, 2.36, 2.49], 0.139);
    cyl(p, steel, x, 2.35, 2.494, 0.121, 0.214).rotation.x = 1.571;
    cyl(p, chrome, x, 2.35, 2.61, 0.052, 0.041).rotation.x = 1.571;
    for (let j of [0, 1])
      wire(
        p,
        j ? black : steel,
        [
          [x + 0.06 * j, 1.02, 1.83],
          [x + 0.12 * i, 1.2, 2.15],
          [x + 0.12 * i, 2.2, 2.52],
          [x * 0.89, 2.54, 2.48],
          [x * 0.62, 2.44, 2.43],
        ],
        0.026,
      );
    for (let j = 0; j < 5; j++) ball(p, chrome, x * j * 0.2, 2.38, 2.55, 0.019);
    const k = i * 1.505;
    for (let j = -2; j < 4; j++) rod(p, chrome, [k, 0.8, j], [k, 1.19, j], 0.018);
    rod(p, steel, [k, 1.2, -2], [k, 1.2, 3], 0.029);
    wire(
      p,
      black,
      [
        [x, 2.69, 0.345],
        [x * 0.8, 3.11, 0.15],
        [0, 4.16, -1.05],
      ],
      0.009,
    );
    for (let j of [1, 2, 3]) ring(p, steel, 1.493 * i, 0.72, j - 0.6, 0.092, 0.029).rotation.y = 1.57;
  }
  for (let k of [-1, 1]) {
    wire(
      p,
      black,
      [
        [0, 3.61, -1],
        [k * 0.58, 3.03, -0.73],
        [k * 1.28, 2.72, -0.35],
      ],
      0.016,
    );
    for (let j = 0; j < 7; j++) ball(p, chrome, k * (0.15 + j * 0.17), 2.72, 0.465, 0.016);
  }

  rounded(steel, 0, 3.565, -1, 0.26, 0.15, 0.26);
  cyl(p, steel, -0.56, 2.785, -0.26, 0.192, 0.12);
  ball(p, glow, -0.56, 2.973, -0.26, 0.115, 0.154, 0.115);
  halo(p, -0.56, 2.99, -0.2, 0.98);
  // Compact inspection ROV tied down beside the winch.
  const yellow = surface(1, 0xfabc34, 0.41);
  rounded(black, 0.84, 1.043, 2.72, 0.514, 0.428, 0.45);
  rounded(yellow, 0.84, 1.282, 2.69, 0.638, 0.158, 0.52, 0.071);
  for (let x of [0.56, 1.12]) {
    rod(p, yellow, [x, 0.81, 2.99], [x, 1.31, 2.99], 0.035);
    rod(p, yellow, [x, 0.81, 2.4], [x, 1.31, 2.4], 0.035);
    rod(p, steel, [x, 0.815, 2.37], [x, 0.815, 3.0], 0.044);
    rod(p, yellow, [x, 1.31, 2.4], [x, 1.31, 2.99], 0.035);
    ring(p, steel, x, 1.086, 2.967, 0.083, 0.027);
    ball(p, chrome, x, 1.086, 2.98, 0.061);
  }
  for (let x of [0.62, 0.83, 1.05]) {
    ring(p, steel, x, 1.186, 2.96, 0.071, 0.021);
    ball(p, lens, x, 1.186, 2.975, 0.051);
  }
  for (let y of [0.85, 0.89, 0.93, 0.97, 1.01]) ring(p, deck, -0.84, y, 2.58, 0.318, 0.028).rotation.x = 1.57;
  wire(
    p,
    deck,
    [
      [-0.55, 0.99, 2.62],
      [-0.82, 1.047, 2.92],
      [-1.17, 1.14, 3.02],
      [-1.37, 0.88, 3.3],
      [-1.49, 0.59, 3.28],
    ],
    0.026,
  );

  box(p, label('К А С К А Д    07'), 0, 0.819, 3.768, 1.314, 0.211, 0.023);
  for (let i = 0; i < 4; i++) ring(p, 0xdab481, 1, 0.755 + i * 0.037, 2.68, 0.244, 0.026).rotation.x = 1.57;
  for (let i = 0; i < 4; i++)
    mesh(
      p,
      new T.TorusGeometry(0.25, 0.082, 8, 12, Math.PI / 2),
      i % 2 ? cream : red,
      -0.808,
      1.27,
      0.776,
    ).rotation.z = (i * Math.PI) / 2;
  cyl(p, cream, 0, 3.5, -1.06, 0.064, 1.55);
  box(p, steel, 0, 3.47, -1.06, 1.78, 0.056, 0.08);
  cyl(p, glow, 0, 4.27, -1.06, 0.098, 0.18);
  cyl(p, steel, 0, 4.4, -1.06, 0.12, 0.065);
  rod(p, black, [-0.76, 2.7, -0.3], [-0.9, 4.69, -0.28], 0.017);
  cyl(p, cream, 0.77, 3, -0.32, 0.232, 0.32);
  ball(p, cream, 0.77, 3.14, -0.32, 0.23, 0.14, 0.23);

  halo(p, 0, 4.27, -1, 1.35, 0xff9e47, 0.83);
  const light = new T.PointLight(0xffc47a, 1.7, 4);
  light.position.set(-0.48, 2.4, 1.5);
  p.add(light);

  // Forward working light for dusk and bad weather, fixed to the pilothouse.
  const search = new T.SpotLight(0xffe0ac, 0, 58, 0.4, 0.71, 1.85);
  search.position.set(0, 2.89, -2.31);
  search.target.position.set(0, 0.51, -22);
  p.add(search, search.target);
  cyl(p, steel, 0, 2.89, -2.21, 0.145, 0.27).rotation.x = Math.PI / 2;
  cyl(p, glow, 0, 2.89, -2.355, 0.113, 0.021).rotation.x = Math.PI / 2;
  batch(p);

  const radar = rounded(cream, 0, 3.662, -1, 1.045, 0.105, 0.164);
  const flag = mesh(p, new T.PlaneGeometry(0.72, 0.304, 19, 6), red.clone(), 0, 3.941, -1.04);
  flag.material.side = T.DoubleSide;
  const f = flag.geometry.attributes.position,
    rest = f.array.slice();
  p.userData.animate = (t, b, dt) => {
    radar.rotation.y = t * 2.3;
    search.intensity = 225 * breeze.darkness.value + 75 * breeze.squall.value;
    light.intensity = 1.7 + 2.6 * breeze.darkness.value;
    let a,
      gust = breeze.gust.value,
      windX = gust * (1.6 * Math.cos(b.yaw) + 0.7 * Math.sin(b.yaw)),
      windZ = gust * (0.7 * Math.cos(b.yaw) - 1.6 * Math.sin(b.yaw)) + b.speed;
    a = Math.atan2(windZ, windX);
    let w = Math.hypot(windX, windZ);
    for (let i = 0; i < f.count; i++) {
      const u = rest[3 * i] + 0.36,
        h = rest[3 * i + 1];
      const flap =
        0.133 * u * Math.sin(u * 18 - t * (7 + w) + h * 1.8) + 0.05 * u * Math.sin(t * 10 + u * 11);
      f.setXYZ(
        i,
        u * Math.cos(a) - flap * Math.sin(a),
        h - (0.22 * u * u) / (1 + 0.35 * w) + flap * 0.31,
        u * Math.sin(a) + flap * Math.cos(a),
      );
    }
    f.needsUpdate = true;
    flag.geometry.computeVertexNormals();
  };
  return p;
}
