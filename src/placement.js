import { plots, shop, radio, spawns } from './expedition.js';
import { clinic } from './dispatch.js';

const quarter = Math.PI / 2;
const dimensions = {
  bench: [1.8, 1.2, 1.08],
  still: [1.6, 1.6, 2],
  tent: [2.4, 2.6, 1.9],
};

export function buildingBlock({ type, x, y, z, yaw = 0 }) {
  const [width, depth, height] = dimensions[type];
  const sideways = Math.round(yaw / quarter) % 2 !== 0;
  return {
    x,
    z,
    w: sideways ? depth : width,
    d: sideways ? width : depth,
    bottom: y,
    top: y + height,
  };
}

const snap = (value) => Math.round(value * 4) / 4;
const respawn = { x: 0, z: 56 };
const services = { x: clinic.x, z: clinic.z + 1.7, w: 2.29, d: 5.8 };
const overlaps = (block, other, gap) =>
  Math.abs(block.x - other.x) < (block.w + (other.w ?? 0)) * 0.5 + gap &&
  Math.abs(block.z - other.z) < (block.d + (other.d ?? 0)) * 0.5 + gap;

function invalidSite(p, site, geo, crowd, items) {
  if (!Object.hasOwn(dimensions, site.type)) return 'Выбери постройку';
  const { x, y, z } = site;
  if (p.driving || p.swimming || p.grounded === false || p.transition || p.roll || Math.abs(p.y - y) > 0.04)
    return 'Встань на ровную сушу';
  const block = buildingBlock(site);
  if (plots.some((h) => overlaps(block, h, 1.24) || overlaps(h, p, 0))) return 'Оставь проход у окон';
  if (overlaps(block, p, 0.39)) return 'Отойди от постройки';
  if (overlaps(block, respawn, 1.1)) return 'Оставь место для возвращения';
  if (overlaps(block, shop, 1.05) || overlaps(block, radio, 1.05) || overlaps(block, services, 0.61))
    return 'Оставь подход свободным';
  if (spawns.some((o) => o.y === y && overlaps(block, o, 0.56))) return 'Здесь ходит патруль';
  // Each footprint (including its safety margin) is narrower than one
  // spatial cell. Its four corners therefore visit every intersected cell,
  // including a thin post in the middle and objects across cell boundaries.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const u = x + sx * (block.w * 0.5 + 0.42);
      const v = z + sz * (block.d * 0.5 + 0.42);
      if (Math.abs(geo.floor(u, v, y, 0) - y) > 0.005) return 'Отступи от края берега';
      for (const o of geo.nearby(u, v)) {
        if (o.open || o.pane?.broken || o.bottom >= block.top || o.top <= y + 0.005) continue;
        if (overlaps(block, o, 0.18)) return 'Место занято';
      }
    }
  const distance = Math.hypot(x - p.x, z - p.z);
  if (
    geo.ray(
      { x: p.x, y: y + 0.95, z: p.z },
      { x: (x - p.x) / distance, y: 0, z: (z - p.z) / distance },
      distance,
    )
  )
    return 'Подойди с другой стороны';
  if (salvage.some((o) => Math.abs(o.y - y) < 1 && overlaps(block, o, 0.54)))
    return 'Здесь появятся новые припасы';
  if (crowd.some((o) => Math.abs((o.y ?? y) - y) < 2 && overlaps(block, o, 0.5)))
    return 'Дождись, пока люди отойдут';
  if (items.some((o) => !o.taken && Math.abs((o.y ?? y) - y) < 2 && overlaps(block, o, 0.49)))
    return 'Сначала подними предметы';
  return '';
}

export function placement(p, type, rotation, geo, crowd = [], items = []) {
  // Avatar heading is clockwise from -Z. A model faces +Z in local space.
  const turns = Math.round(rotation ?? 0) - Math.round(p.yaw / quarter);
  const site = {
    x: snap(p.x + Math.sin(p.yaw) * 2.75),
    y: shop.y,
    z: snap(p.z - Math.cos(p.yaw) * 2.75),
    yaw: (((turns % 4) + 4) % 4) * quarter,
    type,
  };
  return { ...site, error: invalidSite(p, site, geo, crowd, items) };
}

// The order is also the save-game identity. Append new sites at the end.
// Ground stock is grouped by landmark, leaving a clear pad on either side
// of the initial spawn and the walking lane to the moorings.
export const salvage = [
  // Market. The first three bundles can all be seen from the starting street.
  ['wood', -2.78, 53.07],
  ['metal', 3.01, 51.22],
  ['cloth', -2.12, 49.78],
  ['metal', -8.63, 54.29],
  ['cloth', -4.76, 58.63],
  ['wood', 3.76, 60.39],
  ['metal', 5.13, 65.56],
  ['wood', -5.06, 64.16],
  ['cloth', -11.56, 68.62],
  ['metal', 13.32, 53.62],
  ['wood', 11.97, 68.74],
  // Shipyard.
  ['metal', -47.82, 8.27],
  ['wood', -40.37, 6.63],
  ['cloth', -32.67, 9.21],
  ['metal', -53.91, 4.19],
  ['wood', -48.34, -12.63],
  ['metal', -34.25, 2.16],
  ['cloth', -52.39, -14.45],
  // Radio island.
  ['cloth', 30.67, -54.48],
  ['metal', 40.15, -53.36],
  ['wood', 37.07, -61.45],
  ['metal', 31.84, -72.21],
  ['cloth', 45.22, -73.31],
  ['wood', 24.78, -57.62],
].map(([type, x, z], i) => ({ type, x, z, y: shop.y, yaw: 0.94 * Math.sin(i * 2.37) }));

// Place supplies beside the rear wall, outside the ladder and door lanes.
// Include the outlying flooded houses to reward exploring by boat.
for (const [id, type, floor] of [
  [0, 'cloth', 0],
  [1, 'metal', 0],
  [2, 'wood', 0],
  [3, 'cloth', 0],
  [4, 'wood', 1],
  [5, 'metal', 0],
  [6, 'wood', 0],
  [7, 'cloth', 0],
  [8, 'metal', 0],
  [9, 'wood', 1],
  [10, 'cloth', 0],
  [11, 'metal', 0],
  [12, 'wood', 0],
  [13, 'cloth', 0],
  [14, 'metal', 1],
  [15, 'wood', 0],
]) {
  const h = plots[id];
  salvage.push({
    type,
    x: h.x - 2.49,
    y: h.base + floor * 3.2 + 0.006,
    z: h.z - 1.78,
    yaw: 0.54 * Math.sin(id * 1.83),
  });
}
