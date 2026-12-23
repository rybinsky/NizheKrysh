import * as T from 'three';
import { group, mesh, box, rod, ball, cyl, roll, TAU, ring, basic } from './model.js';
import { wire, halo } from './textures.js';
// The reveal, ledge and frame of every window have their own depth.
// Pixel stations correspond to structural boundaries in the scanned atlas.
export function tenement() {
  const pos = [],
    uv = [],
    faces = [];
  const cols = [
    [52, 166],
    [215, 320],
    [361, 470],
    [514, 614],
    [656, 761],
    [814, 918],
    [964, 1069],
    [1111, 1226],
  ];
  const tiers = [
    [74, 215],
    [302, 443],
    [526, 665],
    [749, 882],
    [959, 1069],
    [1127, 1236],
  ];
  for (let side = 0; side < 4; side++) {
    const width = side % 2 ? 13 : 29,
      depth = side % 2 ? 29 : 13,
      count = side % 2 ? 4 : 8,
      span = side % 2 ? 627 : 1254;
    const put = (x, y, d) => {
      const X = (x / span - 0.5) * width,
        Z = depth * 0.5 + d,
        Y = (-19.15 * y) / 1254;
      if (side === 0) pos.push(X, Y, Z);
      if (side === 1) pos.push(Z, Y, -X);
      if (side === 2) pos.push(-X, Y, -Z);
      if (side === 3) pos.push(-Z, Y, X);
      uv.push(x / 1254, 1 - y / 1254);
    };
    function layer(a, b, c, d, h, bottom = h) {
      const j = pos.length / 3;
      put(a, b, h);
      put(c, b, h);
      put(c, d, bottom);
      put(a, d, bottom);
      return j;
    }
    function band(a, b) {
      for (let q = 0; q < 4; q++) {
        const w = (q + 1) % 4;
        faces.push(a + q, b + q, a + w, a + w, b + q, b + w);
      }
    }
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 6; j++) {
        const [l, r] = cols[i],
          [t, d] = tiers[j];
        let prev = layer(
          i ? (cols[i - 1][1] + l) / 2 : 0,
          j ? (tiers[j - 1][1] + t) / 2 : 0,
          i === count - 1 ? span : (cols[i + 1][0] + r) / 2,
          j === 5 ? 1254 : (tiers[j + 1][0] + d) / 2,
          0,
        );
        for (const row of [
          [l - 3, t - 2, r + 3, d + 4, 0],
          [l - 2, t - 1, r + 2, d + 3, 0.017, 0.14],
          [l, t, r, d, 0.012, 0.14],
          [l + 3, t + 4, r - 3, d - 5, -0.16],
          [l + 6, t + 7, r - 6, d - 9, -0.11],
          [l + 9, t + 10, r - 9, d - 12, -0.185],
        ]) {
          let next = layer(...row);
          band(prev, next);
          prev = next;
        }
        faces.push(prev, prev + 2, prev + 1, prev, prev + 3, prev + 2);
      }
  }
  let geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(faces);
  geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}
export function detailStation(p, { stone, bar, tar, scarlet, warm }) {
  const tower = group(p, 47, 0, -18);
  for (let k = 0; k < 28; k++) {
    const a = (TAU * k) / 28;
    const bay = group(tower);
    bay.rotation.y = a;
    box(bay, bar, 0, 5, 8.585, 0.164, 10.1, 0.163);
    for (let j of [1.5, 4.65, 8.28]) {
      box(bay, k % 9 === 3 && j > 4.7 ? warm : tar, 0, j, 8.548, 1.21, 1.65, 0.18);
      box(bay, stone, 0, j - 0.866, 8.64, 1.45, 0.103, 0.36);
      box(bay, bar, 0, j, 8.689, 0.064, 1.67, 0.092);
    }
    for (let y of [10.78, 17]) {
      rod(bay, bar, [0, y, 10.93], [0, y + 0.95, 10.93], 0.046);
    }
  }
  for (let y of [10.65, 16.94]) {
    cyl(tower, tar, 0, y, 0, 11.44, 0.29);
    for (let r of [0.35, 0.97]) ring(tower, bar, 0, y + r, 0, 11.06, 0.068).rotation.x = 1.571;
  }
  for (let i of [-1, 1]) {
    const dish = group(tower, i * 7, 19.5, 1);
    cyl(tower, bar, 7 * i, 18.16, 1, 0.264, 2.65);
    dish.rotation.set(0.42, -i * 0.46, 0);
    const curve = Array.from({ length: 19 }, (_, k) => new T.Vector2(k * 0.145, 0.0031 * k * k));
    const bowl = mesh(dish, new T.LatheGeometry(curve, 42), stone.clone(), 0, 0, 0);
    bowl.material.side = T.DoubleSide;
    ring(dish, bar, 0, 1.004, 0, 2.61, 0.05).rotation.x = 1.57;
    cyl(dish, tar, 0, 2.155, 0, 0.25, 0.36);
    for (let k = 0; k < 12; k++) {
      let a = (TAU * k) / 12,
        X = Math.cos(a) * 2.54,
        Z = Math.sin(a) * 2.54;
      wire(
        dish,
        bar,
        [
          [0, 0, 0],
          [X * 0.5, 0.22, Z * 0.5],
          [X, 1, Z],
        ],
        0.041,
      );
      if (k % 3 === 0) rod(dish, bar, [X, 1, Z], [0, 2.2, 0], 0.034);
    }
  }
  for (let i = 0; i < 7; i++) {
    const r = 2.65 - 0.34 * i,
      h = 17 + i * 2.1;
    for (let j of [-1, 1]) {
      const R = r - 0.34;
      rod(tower, scarlet, [0, h, j * r], [0, h + 2.1, j * R], 0.132);
      for (let k of [-1, 1]) rod(tower, bar, [0, h, j * r], [k * R, h + 2.1, 0], 0.057);
    }
    ring(tower, bar, 0, h, 0, r + 0.13, 0.082).rotation.x = 1.571;
  }
  for (let k = 0; k < 2; k++)
    wire(
      tower,
      bar,
      [
        [0, 26, -1],
        [7, 19, -3 - k],
        [13, 10, -4 - k],
        [21, 5.2, -6 - k],
      ],
      0.025,
    );
}
