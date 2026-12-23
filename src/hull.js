import * as T from 'three';
import { mesh, box, rod, ball, cyl, ring, v, TAU, group } from './model.js';
import { wire, photo, surface } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// Longitudinal stations: distance aft, half beam, local sheer height, keel.
const offsets = [
  [-4.57, 0.018, 1.61, 0.81],
  [-4.41, 0.29, 1.59, 0.3],
  [-4.04, 0.72, 1.52, -0.4],
  [-3.49, 1.13, 1.45, -0.72],
  [-2.65, 1.49, 1.31, -0.95],
  [-1.61, 1.67, 1.18, -1.02],
  [-0.45, 1.736, 1.12, -1.06],
  [0.9, 1.744, 1.09, -1.01],
  [2.24, 1.695, 1.06, -0.91],
  [2.99, 1.61, 1.04, -0.76],
  [3.36, 1.468, 1.04, -0.68],
  [3.59, 1.092, 1.04, -0.63],
  [3.68, 0.592, 1.04, -0.62],
  [3.697, 0.001, 1.04, -0.61],
];
export function hull(p, { red, paint, steel, black, cream, chrome, deck }) {
  const curve = new T.CatmullRomCurve3(offsets.map(([z, b, y]) => v(b, y, z)));
  const samples = curve.getPoints(94);
  const band = (a, b, mat) => {
    const pos = [],
      uv = [],
      faces = [];
    for (let i = 0; i < samples.length; i++) {
      for (let row of [a, b]) {
        pos.push(...row(samples[i]).toArray());
        uv.push((3 * i) / (samples.length - 1), row === a ? 0.01 : 0.99);
      }
      const j = i * 2;
      if (j > 0) faces.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(faces);
    g.computeVertexNormals();
    const m = mat.clone();
    m.side = T.DoubleSide;
    if (m.map) {
      m.map = mat.map.clone();
      m.map.wrapS = T.MirroredRepeatWrapping;
      m.bumpMap = m.map;
    }
    return mesh(p, g, m, 0, 0, 0);
  };
  for (const side of [-1, 1]) {
    function row(width, y, trim = 0) {
      return (q) => {
        const fore = Math.max(0, -q.z - 3.55);
        return v(Math.max(0, q.x * width + trim) * side, y(q), q.z + fore * Math.max(0, 0.52 - y(q)) * 0.96);
      };
    }
    const keel = row(0.015, (q) => -0.94 + Math.abs(q.z) * 0.07),
      chine = row(0.67, (q) => -0.48),
      wl = row(0.915, (q) => 0.015),
      rub = row(0.985, (q) => q.y - 0.61),
      deckLine = row(1, (q) => q.y - 0.06),
      lip = row(1, (q) => q.y),
      lower = row(0.986, (q) => q.y - 0.47),
      inside = row(0.92, (q) => q.y),
      floor = row(0.926, (q) => 0.71 + Math.max(0, -q.z - 2.21) * 0.154),
      center = row(0, (q) => 0.71 + Math.max(0, -q.z - 2.21) * 0.154);
    band(keel, chine, black);
    band(chine, wl, red);
    band(wl, rub, red);
    band(rub, lower, black);
    band(lower, deckLine, paint);
    band(deckLine, lip, steel);
    band(lip, inside, steel);
    band(inside, floor, red);
    band(floor, center, deck);
    for (const [r, rad, mat] of [
      [lip, 0.055, steel],
      [lower, 0.038, steel],
      [rub, 0.035, black],
    ]) {
      wire(
        p,
        mat,
        samples.filter((_, i) => i % 2 === 0).map((q) => r(q).toArray()),
        rad,
      );
    }
    // Guard rails on the rising foredeck. Fairleads follow the sheer.
    const rail = offsets.slice(0, 6).map(([z, b, y]) => [side * b, y + 0.39, z]);
    wire(p, chrome, rail, 0.023);
    wire(
      p,
      steel,
      rail.map(([x, y, z]) => [x, y - 0.19, z]),
      0.016,
    );
    for (let [x, y, z] of rail) rod(p, steel, [x, y - 0.4, z], [x, y, z], 0.024);
    for (let i = 4; i < 11; i++) {
      let [z, b, y] = offsets[i];
      rod(p, paint, [side * (b - 0.095), 0.69, z], [side * b, y, z], 0.058);
      if (i > 5) {
        const wheel = group(p, side * (b + 0.1), 0.52, z);
        wheel.rotation.y = Math.PI * 0.5 + side * (i > 8 ? 0.23 : 0);
        wheel.rotation.x = side * 0.14;
        ring(wheel, black, 0, 0, 0, 0.295, 0.104);
        for (let a of [-1, 1]) {
          ring(wheel, steel, 0, 0, a * 0.088, 0.259, 0.012);
          ring(wheel, black, 0, 0, a * 0.103, 0.302, 0.013);
        }
        rod(p, deck, [side * b, y + 0.07, z], [side * (b + 0.17), 0.78, z], 0.022);
        wire(
          p,
          deck,
          [
            [side * b, y, z + 0.17],
            [side * (b + 0.188), 0.86, z + 0.1],
            [side * (b + 0.19), 0.78, z],
            [side * b, y, z - 0.127],
          ],
          0.017,
        );
      }
    }
    for (let j of [-2.18, 2.82]) {
      cyl(p, steel, side * 1.57, 1.19, j, 0.068, 0.27);
      rod(p, chrome, [1.57 * side, 1.31, j - 0.13], [1.57 * side, 1.31, j + 0.13], 0.033);
    }
    for (let k = 0; k < 4; k++)
      wire(
        p,
        deck,
        [
          [side * 1.68, 0.9, 1.47],
          [side * 1.896, 0.44, 1.47 + k * 0.046],
          [side * 1.942, 0.61, 2.13],
          [side * 1.647, 1.16, 2.15 + k * 0.062],
        ],
        0.021,
      );
    for (let j of [-2.27, -2.7, -3.09]) {
      const g = group(p, side * (1.538 + (j + 2.27) * 0.37), 0.906, j);
      g.rotation.y = (side * Math.PI) / 2 + side * 0.315;
      ring(g, steel, 0, 0, 0, 0.127, 0.034);
      cyl(g, black, 0, 0, 0.006, 0.115, 0.054).rotation.x = 1.57;
    }
    // Grab arcs around the stern and mooring lines.
    wire(
      p,
      steel,
      [
        [side * 0.95, 1.02, 3.59],
        [side * 0.93, 1.235, 3.496],
        [side * 1.42, 1.228, 3.32],
        [side * 1.52, 1.04, 3.23],
      ],
      0.029,
    );
    wire(
      p,
      deck,
      [
        [side * 1.25, 1.18, 3.34],
        [side * 1.28, 0.82, 3.59],
        [side * 0.97, 0.45, 3.73],
        [side * 0.7, 0.78, 3.73],
        [side * 0.73, 1.07, 3.67],
      ],
      0.029,
    );
    const bumper = group(p, side * 1.028, 0.553, 3.69);
    bumper.rotation.y = side * 0.36;
    bumper.rotation.x = -0.17;
    ring(bumper, black, 0, 0, 0, 0.244, 0.093);
    ring(bumper, black, 0, 0, 0.071, 0.22, 0.018);
    rod(p, deck, [side * 1.16, 1.23, 3.45], [side * 1.06, 0.762, 3.77], 0.022);
  }
  // Close the two half shells at the stem, also visible from the bow camera.
  rod(p, steel, [0, 1.655, -4.56], [0, 0.49, -4.56], 0.057);
  rod(p, steel, [0, 0.49, -4.56], [0, -0.52, -3.53], 0.057);
  rod(p, chrome, [0, 1.61, -4.57], [0, 2.017, -4.57], 0.032);
  // Aft ladder and name plate.
  for (let x of [-0.38, 0.38])
    wire(
      p,
      chrome,
      [
        [x, 1, 3.47],
        [x, 1.12, 3.69],
        [x, 0.64, 3.775],
        [x, 0.04, 3.64],
      ],
      0.022,
    );
  for (let h of [0.2, 0.365, 0.528]) rod(p, chrome, [-0.38, h, 3.706], [0.38, h, 3.706], 0.019);
}
export function cabin(p, { chrome, steel, cream, black, paint, glass }) {
  const tex = photo('cabin');
  function face(pos, w, angle, side) {
    const map = tex.clone();
    map.repeat.set(0.992, 0.487);
    map.offset.set(0.004, side ? 0.006 : 0.508);
    const g = group(p, ...pos);
    g.rotation.y = angle;
    const mat = new T.MeshStandardMaterial({
      map,
      roughness: 0.43,
      metalness: 0.118,
      bumpMap: map,
      bumpScale: 0.009,
    });
    mesh(g, new T.PlaneGeometry(w, 1.856), mat, 0, 0, 0);
    const pane = new T.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0.24,
      color: 0x293234,
      roughness: 0.12,
      clearcoat: 1,
      metalness: 0.59,
      envMapIntensity: 2.1,
    });
    let n = side ? 4 : 3;
    for (let j = 0; j < n; j++) {
      let x = (j - (n - 1) * 0.5) * (side ? 0.59 : 0.728);
      mesh(g, new RoundedBoxGeometry(side ? 0.476 : 0.493, 0.769, 0.019, 3, 0.009), pane, x, 0.392, 0.013);
      rod(g, black, [x - 0.23, 0.032, 0.021], [x + 0.155, 0.255, 0.036], 0.009);
      rod(g, chrome, [x - 0.231, 0.035, 0.021], [x + 0.112, 0.144, 0.043], 0.007);
    }
    for (let k of [-1, 1])
      rod(g, steel, [k * (w * 0.5 - 0.024), -0.91, 0.028], [k * (w * 0.5 - 0.024), 0.91, 0.028], 0.026);
  }
  face([0, 1.638, 0.333], 2.41, 0, false);
  face([0, 1.638, -2.112], 2.4, Math.PI, false);
  for (const k of [-1, 1]) {
    face([k * 1.251, 1.638, -0.89], 2.39, (k * Math.PI) / 2, true);
    rod(p, chrome, [k * 1.32, 0.97, 0.126], [k * 1.32, 2.45, 0.126], 0.021);
    for (let j = 0; j <= 4; j++) {
      const z = -1.88 + j * 0.516;
      rod(p, steel, [k * 1.271, 2.735, z], [k * 1.271, 2.922, z], 0.026);
    }
    rod(p, chrome, [k * 1.271, 2.922, -1.88], [k * 1.271, 2.922, 0.18], 0.033);
    for (let j = 0; j < 8; j++) box(p, steel, k * 1.263, 1.075 + j * 0.035, -1.74, 0.032, 0.022, 0.39);
  }
}
