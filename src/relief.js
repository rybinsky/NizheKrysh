import { landRects, sites, onRoad } from './geography.js';

// Heights in metres on the same 2 m triangle lattice used by the renderer.
// A pair of distance sweeps bounds the gradient near quays and building pads.
export const datum = 1.25;
const width = 641,
  rows = 353,
  spacing = 2;
const offset = (i, j) => j * width + i;
export function relief(pads = []) {
  const values = new Float32Array(width * rows);
  const k = (x, z) => offset((x + 640) / spacing, z / spacing);
  const clear = (x, z) =>
    onRoad(x, z, 10.4) ||
    (x >= 16 && x <= 56 && z >= 120 && z <= 162) ||
    (x >= 76 && x < 168 && z < 224) ||
    (x > 305 && x < 407 && z > 360 && z < 565) ||
    sites.some(([u, v]) => Math.abs(x - u) <= 42 && Math.abs(z - v) <= 45);
  // Adjacent horizontal strips share rows. Leave an apron at the water,
  // including the narrow central neck and the joins to the harbour.
  for (const b of landRects) {
    const west = b.x - b.w * 0.5,
      east = b.x + b.w * 0.5,
      north = b.z - b.d * 0.5,
      south = b.z + b.d * 0.5;
    for (let z = Math.ceil(north / 2) * 2; z <= south; z += 2) {
      for (let x = Math.ceil(west / 2) * 2; x <= east; x += 2) {
        if (clear(x, z)) continue;
        const waves =
          0.98 * Math.sin(x * 0.037 + z * 0.012) +
          1.26 * Math.sin(z * 0.056 - x * 0.027) +
          0.96 * Math.cos(z * 0.03 + x * 0.051);
        const ripple = 0.21 * Math.sin(0.146 * x - 0.06 * z) + 0.14 * Math.sin(0.14 * z + 0.181 * x);
        const h = 1.35 + waves * 2.83 + ripple;
        values[k(x, z)] = Math.min(9.3, Math.max(0, h));
      }
    }
  }
  // Retain a flat apron under legacy foundations when upgrading an old save.
  for (const { x, z } of pads) {
    for (let v = Math.floor((z - 5) / 2); v <= Math.ceil((z + 5) / 2); v++)
      for (let u = Math.floor((x - 5) / 2); u <= Math.ceil((x + 5) / 2); u++)
        if (v >= 0 && v < rows && u >= -320 && u <= 320) values[offset(u + 320, v)] = 0;
  }
  // Erode shoreline vertices and keep a setback for rocks. Do not erode
  // along the artificial seams between adjacent strips.
  const positive = values.slice();
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < width - 1; i++) {
      const n = offset(i, j);
      if (!positive[n - 1] || !positive[n + 1] || !positive[n + width] || !positive[n - width]) values[n] = 0;
    }
  for (const sign of [1, -1]) {
    for (let j = sign === 1 ? 1 : rows - 2; j > 0 && j < rows - 1; j += sign)
      for (let i = sign === 1 ? 1 : width - 2; i > 0 && i < width - 1; i += sign) {
        const n = offset(i, j);
        values[n] = Math.min(
          values[n],
          0.45 + values[n - sign],
          0.45 + values[n - width * sign],
          0.64 + values[n - width * sign - 1],
          0.64 + values[n - width * sign + 1],
        );
      }
  }
  const smooth = values.slice();
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < width - 1; i++) {
      const n = offset(i, j);
      if (!smooth[n]) continue;
      const avg = (smooth[n - 1] + smooth[n + 1] + smooth[n - width] + smooth[n + width]) * 0.25;
      values[n] = Math.max(0, Math.min(smooth[n], 0.4 * smooth[n] + 0.6 * avg) - 0.19);
    }
  function sample(x, z) {
    const u = (x + 640) * 0.5,
      v = z * 0.5;
    if (!(u >= 0 && u < width - 1 && v >= 0 && v < rows - 1)) return datum;
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      t = offset(i, j);
    return (
      datum +
      (a + b < 1
        ? values[t] * (1 - a - b) + values[t + 1] * a + values[t + width] * b
        : values[t + width + 1] * (a + b - 1) + values[t + 1] * (1 - b) + values[t + width] * (1 - a))
    );
  }
  // Each grid line, including x+z on a diagonal, changes the plane.
  // Within each span the signed ray height is linear, so even a grazing
  // hit on a crest has a single exact solution without fixed-length steps.
  function ray(o, d, limit, radius = 0) {
    if (o.y - radius > 10.5 && d.y >= 0) return Infinity;
    if (!Number.isFinite(limit)) limit = 2 * Math.hypot(1280, 704) + Math.hypot(o.x, o.y, o.z);
    const first = (p, s) =>
      Math.abs(s) < 1e-10 ? Infinity : ((s > 0 ? Math.floor(p / 2) + 1 : Math.ceil(p / 2) - 1) * 2 - p) / s;
    let x = first(o.x, d.x),
      z = first(o.z, d.z),
      diag = first(o.x + o.z, d.x + d.z);
    const stepX = 2 / Math.abs(d.x),
      stepZ = 2 / Math.abs(d.z),
      stepDiag = 2 / Math.abs(d.x + d.z);
    let t = 0,
      gap = o.y - radius - sample(o.x, o.z);
    if (gap <= 0 && o.y - radius > datum) return 0;
    if (gap <= 0) return Infinity;
    while (t < limit) {
      const end = Math.min(x, z, diag, limit);
      const y = o.y + d.y * end - radius;
      const h = sample(o.x + d.x * end, o.z + d.z * end);
      const next = y - h;
      if (next <= 0) {
        const hit = t + ((end - t) * gap) / (gap - next);
        return o.y + d.y * hit - radius > datum + 1e-6 ? hit : Infinity;
      }
      if (end === x) x += stepX;
      if (end === z) z += stepZ;
      if (end === diag) diag += stepDiag;
      t = end;
      gap = next;
    }
    return Infinity;
  }
  return { sample, ray };
}
