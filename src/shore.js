// Signed distance to the wet edge in metres. Bake only the vicinity of each
// obstacle once. Sampling texel centres lets bilinear filtering resolve thin
// foam lines and corners without a per-fragment loop over the city.
export const shoreSpan = 1600;
export function coastline(blocks, size = 1024) {
  const map = new Uint8Array(size * size).fill(255);
  const spacing = shoreSpan / size;
  const cell = (x) => Math.max(0, Math.min(size, Math.floor((x + shoreSpan / 2) / spacing)));
  for (const { x, z, w, d } of blocks) {
    const x0 = cell(x - w / 2 - 3),
      x1 = cell(x + w / 2 + 3);
    const z0 = cell(z - d / 2 - 3),
      z1 = cell(z + d / 2 + 3);
    for (let j = z0; j < z1; j++) {
      const dz = Math.abs((j + 0.5) * spacing - shoreSpan / 2 - z) - d / 2;
      for (let i = x0; i < x1; i++) {
        const dx = Math.abs((i + 0.5) * spacing - shoreSpan / 2 - x) - w / 2;
        if (dx < -1 && dz < -1) {
          map[i + j * size] = 0;
          continue;
        }
        const gap = Math.hypot(Math.max(0, dx), Math.max(0, dz)) + Math.min(0, Math.max(dx, dz));
        const index = i + j * size;
        // One metre inside, three metres outside.
        map[index] = Math.min(map[index], Math.max(0, Math.round(((gap + 1) * 255) / 4)));
      }
    }
  }
  return map;
}

// A cached planar reflection keeps its own projection, so ordinary motion
// still samples the last image in world space. Limit parallax and staleness.
export function reflectionDue(age, distanceSq, turnCos, eyeHeight) {
  if (age < 0 || distanceSq > 0.27 ** 2 || turnCos < 0.99985) return true;
  const moving = eyeHeight < 1.3 || distanceSq > 0.025 ** 2 || turnCos < 0.999998;
  return age >= (moving ? 1 / 30 : 1 / 15) - 0.001;
}
