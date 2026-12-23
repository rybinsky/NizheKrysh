import * as T from 'three';
import { batch, box, group } from './model.js';

// Both banks share the head of water. Crossfade the openings over the
// last four seconds of each 24 s shift so the total discharge stays steady.
export function opening(choice, time, bank) {
  if (!choice || time <= 0) return 0;
  const rise = T.MathUtils.smoothstep(time, 0, 5);
  if (choice !== 'joint') return choice === (bank ? 'works' : 'people') ? rise : 0;
  const change = T.MathUtils.smoothstep(time % 24, 20, 24);
  const lower = Math.floor(time / 24) % 2 ? 1 - change : change;
  return rise * (bank ? lower : 1 - lower);
}

// x = across one bay, u = fraction of the flight to the stilling basin.
// Scale the reach with sqrt(head) for a constant horizontal exit speed.
function cascade(root, offset) {
  const grid = new T.PlaneGeometry(9.4, 1, 44, 20);
  const mat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.26,
    metalness: 0.13,
  });
  const water = new T.Mesh(grid, mat);
  water.receiveShadow = true;
  water.frustumCulled = false;
  const { position, uv } = grid.attributes;
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  grid.setAttribute('color', colors);
  const droplets = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(300 * 3), 3);
  droplets.setAttribute('position', points);
  const spray = new T.Points(
    droplets,
    new T.PointsMaterial({
      color: 0xe1f2ef,
      size: 0.092,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  spray.frustumCulled = false;
  for (let i = 0; i < 3; i++) {
    const bay = group(root, offset + 14 * i, 2.22, 30.76);
    bay.add(i ? water.clone() : water, i ? spray.clone() : spray);
  }
  return (t, lift) => {
    root.visible = lift > 0.015;
    if (!root.visible) return;
    const head = lift * 3.28;
    const flight = Math.sqrt((2 * head) / 9.81);
    const reach = 4.4 * flight;
    for (let i = 0; i < position.count; i++) {
      const u = uv.getY(i),
        x = position.getX(i);
      const phase = 14 * (flight * u - t);
      const ripples = Math.sin(7 * x + 1.6 * Math.sin(phase + x)) + 0.45 * Math.sin(x * 17 + phase * 1.4);
      const froth = T.MathUtils.clamp(
        0.13 + 0.2 * ripples + 0.61 * u * u + 0.16 * Math.sin(phase + x * 3),
        0,
        1,
      );
      position.setY(i, head * (1 - u * u) + ripples * 0.12 * u * lift);
      position.setZ(i, -reach * u);
      colors.setXYZ(i, 0.045 + 0.78 * froth, 0.154 + 0.73 * froth, 0.162 + 0.72 * froth);
    }
    colors.needsUpdate = position.needsUpdate = true;
    grid.computeVertexNormals();
    for (let i = 0; i < points.count; i++) {
      const v = (1.85 + 2.7 * ((i * 0.718) % 1)) * Math.sqrt(lift);
      const age = (t + i * 0.94273) % ((2 * v) / 9.81);
      points.setXYZ(
        i,
        9.27 * (((i * 0.618034) % 1) - 0.5),
        age * (v - 4.905 * age),
        -reach + age * Math.sin(i * 2.17) * 0.58,
      );
    }
    points.needsUpdate = true;
  };
}

export function sluices(motion, { steel, paint, rust }) {
  const banks = [-35, 7].map((offset, index) => {
    const gates = group(motion);
    gates.name = index ? 'Нижний канал' : 'Верхний канал';
    for (let x = offset; x <= offset + 28; x += 14) {
      box(gates, steel, x, 5.45, 31, 9.55, 6.56, 0.51);
      for (let j = 0; j < 10; j++) box(gates, paint, x, 2.4 + j * 0.65, 30.71, 9.57, 0.184, 0.22);
      for (const s of [-1, 1]) box(gates, rust, x + s * 3.92, 5.45, 30.6, 0.34, 6.56, 0.53);
    }
    batch(gates);
    const spray = cascade(group(motion), offset);
    return (t, choice, close) => {
      const lift = opening(choice, t, index);
      gates.position.y = 3.35 * lift;
      spray(t, close ? lift : 0);
    };
  });
  return (t, p, near) => {
    const c = p.campaign;
    const elapsed = t - (c?.damTime ?? 0);
    for (const bank of banks) bank(elapsed, c?.done.dam, near);
  };
}
