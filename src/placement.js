import { lowerBody } from './stance.js';
import { plots, shop, radio, spawns } from './expedition.js';
import { clinic } from './dispatch.js';
import {
  tile,
  deck,
  eave,
  rise,
  quarter,
  bay,
  sill,
  lintel,
  opening,
  panel,
  moduleType,
  across,
  houseSizes,
  over,
  structureError,
} from './house.js';

const dimensions = {
  bench: [1.8, 1.2, 1.08],
  still: [1.6, 1.6, 2],
  tent: [2.4, 2.6, 1.9],
  ...houseSizes,
};

export function buildingBlock({ type, x, y, z, yaw = 0 }) {
  const [width, depth, height] = dimensions[type];
  const sideways = across(yaw);
  return {
    x,
    z,
    w: sideways ? depth : width,
    d: sideways ? width : depth,
    bottom: y,
    top: y + height,
  };
}

// The saved part owns its individual collision boxes. The spatial index
// watches "open", so toggling a door needs no removal or re-insertion.
export function buildingBlocks(b) {
  const bounds = { ...buildingBlock(b), owner: b };
  const side = across(b.yaw);
  const strip = (x, width, y, top) => ({
    ...bounds,
    x: b.x + (side ? 0 : x),
    z: b.z + (side ? x : 0),
    w: side ? bounds.w : width,
    d: side ? width : bounds.d,
    bottom: b.y + y,
    top: b.y + top,
  });
  if (b.type === 'roof') {
    // The ridge runs along local Z. Progressively narrower courses keep
    // the sight line, standing height and bullet cover close to the slopes.
    return Array.from({ length: 7 }, (_, i) =>
      strip(0, tile * (1 - i / 7), rise * (i / 7), rise * ((i + 1) / 7)),
    );
  }
  if (b.type !== 'door' && b.type !== 'window') return [bounds];
  const span = b.type === 'door' ? bay : opening;
  const jambs = [-1, 1].map((s) => strip((s * (tile + span)) / 4, (tile - span) / 2, 0, lintel));
  const centre =
    b.type === 'window'
      ? strip(0, span, 0, sill)
      : {
          ...strip(0, span, 0, lintel),
          get open() {
            return b.open;
          },
        };
  return [...jambs, strip(0, tile, lintel, eave), centre];
}

const snap = (value) => Math.round(value * 4) / 4;
const respawn = { x: 0, z: 56 };
const services = { x: clinic.x, z: clinic.z + 1.7, w: 2.29, d: 5.8 };
const overlaps = (block, other, gap) =>
  Math.abs(block.x - other.x) < (block.w + (other.w ?? 0)) * 0.5 + gap &&
  Math.abs(block.z - other.z) < (block.d + (other.d ?? 0)) * 0.5 + gap;
const yawAt = (turns) => (((turns % 4) + 4) % 4) * quarter;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const directions = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

function extend(floors, target, under) {
  let best = under ? 3.25 : 2.55,
    join;
  for (const f of floors) {
    if (dist(f, target) > tile + best) continue;
    for (const [u, v] of directions) {
      const q = { x: f.x + tile * u, z: f.z + tile * v, y: f.y };
      const d = dist(q, target);
      if (d < best) {
        best = d;
        join = q;
      }
    }
  }
  return join;
}

function suggest(p, type, rotation, floors, under) {
  // Avatar heading is clockwise from -Z. A model faces +Z in local space.
  const fx = Math.sin(p.yaw),
    fz = -Math.cos(p.yaw);
  const yaw = yawAt(rotation - Math.round(p.yaw / quarter));
  const reach = type === 'floor' ? Math.max(2.75, 2.61 / Math.max(Math.abs(fx), Math.abs(fz))) : 2.75;
  const site = {
    x: snap(p.x + fx * reach),
    z: snap(p.z + fz * reach),
    y: under?.y ?? (type === 'floor' ? p.y : shop.y),
    yaw,
    type,
  };
  if (type === 'floor') return Object.assign(site, extend(floors, site, under));
  if (panel(type) || type === 'roof') {
    const f = under ?? floors.find((q) => over(q, site, 0.3));
    if (type === 'roof') {
      const { x, y, z } = f ?? site;
      return { ...site, x, z, y: y + deck + eave };
    }
    if (!f) return { ...site, y: site.y + deck };
    // Inside: extend the view ray to the first edge. Outside: present the
    // near edge. R cycles all four, even when looking straight down.
    const dx = under ? fx : p.x - f.x,
      dz = under ? fz : p.z - f.z;
    const crossX = under ? (tile / 2 - Math.sign(dx) * (p.x - f.x)) / Math.abs(dx) : -Math.abs(dx);
    const crossZ = under ? (tile / 2 - Math.sign(dz) * (p.z - f.z)) / Math.abs(dz) : -Math.abs(dz);
    const turn = crossX < crossZ ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2;
    const side = (turn + (rotation % 4) + 4) % 4;
    const [u, v] = directions[side];
    return { type, x: f.x + (u * tile) / 2, z: f.z + (v * tile) / 2, y: f.y + deck, yaw: side * quarter };
  }
  // Bring the work surface closer when furnishing a room. The entire
  // footprint must fit its deck, leaving clearance for future wall trim.
  const f = floors.find((q) => over(q, site)) ?? under;
  if (f && Object.hasOwn(dimensions, type)) {
    const { w, d } = buildingBlock(site);
    const fit = (x, a, width) => {
      const span = (tile - width) / 2 - 0.34;
      return a + Math.max(-span, Math.min(x - a, span));
    };
    return { ...site, x: fit(site.x, f.x, w), z: fit(site.z, f.z, d), y: f.y + deck };
  }
  return site;
}

function sameGrid(a, b) {
  const anchor = (q, axis) => q[axis] + (panel(q.type) && across(q.yaw) === (axis === 'x') ? tile / 2 : 0);
  return ['x', 'z'].every((axis) => Math.abs((anchor(a, axis) - anchor(b, axis)) % tile) < 0.001);
}

function blocksEntrance(door, furniture) {
  const width = bay - 0.15,
    length = 1.64;
  const passage = {
    x: door.x,
    z: door.z,
    w: across(door.yaw) ? length : width,
    d: across(door.yaw) ? width : length,
  };
  return overlaps(passage, furniture, 0);
}

function invalidSite(p, site, geo, crowd, items) {
  if (!Object.hasOwn(dimensions, site.type)) return 'Выбери постройку';
  const { x, y, z, type } = site;
  const roof = type === 'roof',
    floor = type === 'floor',
    join = roof || panel(type);
  const base = roof ? y - eave : y;
  const reason = structureError(p.builds ?? [], site);
  if (reason) return reason;
  if (
    p.driving ||
    p.swimming ||
    p.grounded === false ||
    p.prone ||
    p.low ||
    p.transition ||
    p.roll ||
    Math.abs(p.y - base) > deck + 0.04
  )
    return 'Встань на ровную сушу';
  const block = buildingBlock(site);
  // Keep enough space to cross the sill and turn, including when the
  // workstation was installed before the entrance.
  if (type === 'door' || !moduleType(type)) {
    for (const q of p.builds ?? []) {
      if (Math.abs(q.y - y) > 0.3) continue;
      if (type === 'door' && !moduleType(q.type) && blocksEntrance(site, buildingBlock(q)))
        return 'Освободи место для входа';
      if (q.type === 'door' && !moduleType(type) && blocksEntrance(q, block)) return 'Оставь проход у двери';
    }
  }
  if (plots.some((h) => overlaps(block, h, 1.24) || overlaps(h, p, 0))) return 'Оставь проход у окон';
  if (!roof && overlaps(block, p, 0.39)) return 'Отойди от постройки';
  if (overlaps(block, respawn, 1.1)) return 'Оставь место для возвращения';
  if (overlaps(block, shop, 1.05) || overlaps(block, radio, 1.05) || overlaps(block, services, 0.61))
    return 'Оставь подход свободным';
  if (spawns.some((o) => Math.abs(o.y - base) < 0.4 && overlaps(block, o, 0.56)))
    return 'Здесь ходит патруль';
  // Sample the centre as well as the perimeter for holes in the shore.
  // Adjoining parts may share a seam, but unrelated props must keep clear.
  const onDeck = p.builds?.some(
    (b) => b.type === 'floor' && over(b, site) && Math.abs(b.y + deck - y) < 0.005,
  );
  const margin = floor || onDeck ? 0.12 : 0.42;
  for (const sx of [-1, 0, 1])
    for (const sz of [-1, 0, 1]) {
      const u = x + sx * (block.w * 0.5 + margin);
      const v = z + sz * (block.d * 0.5 + margin);
      if (!onDeck && !join && geo.relief?.(u, v) > 1.255) return 'Найди ровную площадку у подножия склона';
      if (!join && Math.abs(geo.floor(u, v, y, 0) - y) > 0.005) return 'Отступи от края берега';
      for (const o of geo.nearby(u, v)) {
        if (
          o.open ||
          o.pane?.broken ||
          o.bottom >= (floor ? y + deck + eave : block.top) - 0.001 ||
          o.top <= y + 0.005 ||
          !overlaps(block, o, 0.18)
        )
          continue;
        if ((floor || join) && moduleType(o.owner?.type) && sameGrid(site, o.owner)) continue;
        return 'Место занято';
      }
    }
  const distance = dist(p, site);
  if (distance > 5) return 'Подойди ближе';
  if (
    distance > 0.01 &&
    geo.ray(
      { x: p.x, y: p.y + 0.95, z: p.z },
      { x: (x - p.x) / distance, y: 0, z: (z - p.z) / distance },
      distance,
    )
  )
    return 'Подойди с другой стороны';
  if (!roof) {
    if (salvage.some((o) => Math.abs(o.y - y) < 1 && overlaps(block, o, 0.54)))
      return 'Здесь появятся новые припасы';
    if (
      crowd.some(
        (o) => (o.hp ?? 1) > 0 && !o.aboard && Math.abs((o.y ?? y) - y) < 2 && overlaps(block, o, 0.5),
      )
    )
      return 'Дождись, пока люди отойдут';
    if (items.some((o) => !o.taken && Math.abs((o.y ?? y) - y) < 2 && overlaps(block, o, 0.49)))
      return 'Сначала подними предметы';
  }
  return '';
}

export function placement(p, type, rotation, geo, crowd = [], items = []) {
  const floors = (p.builds ?? []).filter((b) => b.type === 'floor');
  const under =
    floors.find((q) => over(q, p)) ??
    floors.find((q) => over(q, p, 0.285) && Math.abs(q.y + deck - p.y) < 0.04);
  const site = suggest(p, type, Math.round(rotation ?? 0), floors, under);
  return { ...site, error: invalidSite(p, site, geo, crowd, items) };
}

// Looking up/down selects the roof or the floor for disassembly. A door
// remains operable from both sides when the ray passes through the opening.
export function closestCamp(p, geo) {
  if (!p.builds?.length) return;
  const eye = { x: p.x, y: p.y + 1.49 - lowerBody(p), z: p.z };
  const pitch = p.pitch || 0,
    fx = Math.sin(p.yaw),
    fz = -Math.cos(p.yaw);
  const dir = { x: fx * Math.cos(pitch), y: Math.sin(pitch), z: fz * Math.cos(pitch) };
  const hit = geo.ray(eye, dir, 3.3);
  const aimed = hit?.solid.owner;
  // Aiming through an empty aperture still selects the frame for removal
  // without introducing invisible collisions for bullets or the camera.
  for (const b of p.builds) {
    if (b.type !== 'window' && !(b.type === 'door' && b.open)) continue;
    const normal = across(b.yaw) ? 'x' : 'z',
      tangent = normal === 'x' ? 'z' : 'x';
    if (Math.abs(dir[normal]) < 0.001) continue;
    const t = (b[normal] - eye[normal]) / dir[normal];
    if (t < 0 || t >= (hit?.distance ?? 3.3)) continue;
    const y = eye.y + t * dir.y - b.y;
    if (y < (b.type === 'window' ? sill : 0) || y > lintel) continue;
    if (Math.abs(eye[tangent] + t * dir[tangent] - b[tangent]) < (b.type === 'window' ? opening : bay) / 2)
      return b;
  }
  if (aimed && (Math.abs(pitch) > 0.5 || aimed.type === 'door')) return aimed;
  let best = 2.42,
    target;
  for (const b of p.builds) {
    if ((moduleType(b.type) && b.type !== 'door') || Math.abs(b.y - p.y) >= 1.38) continue;
    const d = dist(p, b);
    if (d >= best) continue;
    const dx = b.x - p.x,
      dz = b.z - p.z;
    if (b.type === 'door' && d > 0.65 && dx * fx + dz * fz < d * 0.52) continue;
    const dy = b.y + 0.85 - eye.y,
      n = Math.hypot(d, dy);
    const ray = geo.ray(eye, { x: dx / n, y: dy / n, z: dz / n }, n - 0.09);
    if (ray && ray.solid.owner !== b) continue;
    target = b;
    best = d;
  }
  return target ?? aimed;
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
