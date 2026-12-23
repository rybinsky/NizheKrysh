// World metres, +Z south. These solid shoreline strips also drive the paper map,
// vehicle traction, wave contact and the landscape material.
export const landRects = [];
function band(north, south, ...banks) {
  for (let i = 0; i < banks.length; i += 2) {
    const a = banks[i],
      b = banks[i + 1];
    landRects.push({ x: (a + b) / 2, z: (north + south) / 2, w: b - a, d: south - north });
  }
}
band(24, 38, -490, -416, 305, 373);
band(38, 54, -547, -312, 232, 449);
band(54, 73, -563, -285, -213, -167, 173, 536);
band(73, 116, -572, -110, 110, 568);
band(116, 157, -611, 598);
band(157, 185, -623, -301, -198, 238, 313, 620);
band(185, 244, -599, -335, -142, 192, 351, 582);
band(244, 278, -562, -262, -158, 163, 299, 544);
band(278, 343, -588, 555);
band(343, 388, -627, 592);
band(388, 427, -610, -263, -181, 599);
band(427, 480, -577, -305, -138, 170, 282, 558);
band(480, 532, -528, -264, -154, 204, 310, 508);
band(532, 564, -493, -239, -182, 493);
band(564, 592, -454, 484);
band(592, 643, -425, 468);
band(643, 664, -412, -168, -92, 121, 217, 403);
band(664, 687, -377, -194, -47, 41, 305, 389);
band(687, 702, -324, -263, 344, 379);

export const landSites = {
  mill: ['Лесопилка', -380, 106],
  depot: ['Депо', 395, 106],
  quarry: ['Карьер', -460, 390],
  garden: ['Теплицы', 450, 390],
  radio: ['Радиоцентр', 0, 338],
  dam: ['Плотина', 0, 630],
};
export const sites = Object.values(landSites).map(([name, x, z]) => [x, z, name]);

export const roads = [];
// Sample quadratic corners only. Keep the long straights as single spans.
function road(points) {
  let last = points[0];
  const to = (p) => {
    roads.push([...last, ...p]);
    last = p;
  };
  for (const p of points.slice(1)) {
    if (p.length === 2) {
      to(p);
      continue;
    }
    const [ax, az] = last;
    const [bx, bz, x, z] = p;
    for (let k = 1; k <= 9; k++) {
      const t = k / 9,
        s = 1 - t;
      to([ax * s * s + bx * 2 * t * s + x * t * t, az * s * s + bz * 2 * t * s + z * t * t]);
    }
  }
}
road([
  [-110, 90],
  [-420, 90],
  [-476, 90, -476, 146],
  [-476, 434],
  [-476, 475, -430, 508],
  [-377, 546, -377, 568],
  [-377, 614, -331, 614],
  [354, 614],
  [408, 614, 408, 560],
  [408, 518, 437, 484],
  [466, 450, 466, 420],
  [466, 294],
  [466, 250, 491, 212],
  [511, 185, 511, 149],
  [511, 90, 450, 90],
  [110, 90],
]);
road([
  [-476, 322],
  [466, 322],
]);
road([
  [0, 116],
  [0, 188],
  [0, 222, -8, 246],
  [-16, 270, -16, 290],
  [-16, 424],
  [-16, 486, 3, 508],
  [22, 530, 22, 574],
  [22, 614],
]);

// A local lookup for steering substeps, also useful for keeping roadside
// vegetation off the tarmac. The padding includes the gravel shoulders.
const spans = new Map();
const key = (x, z) => (x + 32) * 64 + z;
for (const [x, z, u, v] of roads) {
  const dx = u - x,
    dz = v - z;
  const span = { x, z, dx, dz, inv: 1 / (dx * dx + dz * dz) };
  for (let i = Math.floor((Math.min(x, u) - 12) / 32); i <= Math.floor((Math.max(x, u) + 12) / 32); i++)
    for (let j = Math.floor((Math.min(z, v) - 12) / 32); j <= Math.floor((Math.max(z, v) + 12) / 32); j++) {
      const id = key(i, j);
      if (!spans.has(id)) spans.set(id, []);
      spans.get(id).push(span);
    }
}
export function onRoad(x, z, radius = 5) {
  const local = spans.get(key(Math.floor(x / 32), Math.floor(z / 32)));
  if (!local) return false;
  for (const s of local) {
    const a = x - s.x,
      b = z - s.z;
    const t = Math.max(0, Math.min(1, (a * s.dx + b * s.dz) * s.inv));
    if ((a - t * s.dx) ** 2 + (b - t * s.dz) ** 2 < radius * radius) return true;
  }
  return false;
}
