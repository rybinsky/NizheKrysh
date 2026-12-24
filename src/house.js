// All joins live in world metres. No parent pointers to serialize, and a
// partition between two rooms belongs equally to either floor.
export const tile = 4,
  deck = 0.2,
  eave = 2.8,
  rise = 0.84,
  quarter = Math.PI / 2;
export const bay = 1.24,
  sill = 0.96,
  lintel = 2.18,
  opening = 1.84;
export const panel = (type) => type === 'wall' || type === 'window' || type === 'door';
export const moduleType = (type) => panel(type) || type === 'floor' || type === 'roof';
export const across = (yaw) => Math.round((yaw || 0) / quarter) % 2 !== 0;
export const houseSizes = {
  floor: [tile, tile, deck],
  wall: [tile, 0.24, eave],
  door: [tile, 0.24, eave],
  window: [tile, 0.24, eave],
  roof: [tile, tile, rise],
};
export const over = (o, q, pad = 0) =>
  Math.abs(o.x - q.x) <= tile / 2 + pad && Math.abs(o.z - q.z) <= tile / 2 + pad;
const same = (a, b) => Math.abs(a - b) < 0.001;
const centered = (a, b) => same(a.x, b.x) && same(a.z, b.z);
const edge = (b, q) => {
  const dx = Math.abs(b.x - q.x),
    dz = Math.abs(b.z - q.z);
  return across(b.yaw) ? same(dx, tile / 2) && same(dz, 0) : same(dz, tile / 2) && same(dx, 0);
};
const supports = (floor, b) => {
  if (floor.type !== 'floor') return false;
  const top = floor.y + deck;
  if (panel(b.type)) return same(b.y, top) && edge(b, floor);
  if (b.type === 'roof') return same(b.y, top + eave) && centered(floor, b);
  return same(b.y, top) && over(floor, b);
};
const bears = (wall, roof) => panel(wall.type) && same(wall.y + eave, roof.y) && edge(wall, roof);
const braced = (builds, roof) => builds.filter((b) => bears(b, roof)).length >= 2;

export function structureError(builds, b) {
  if (!moduleType(b.type)) return '';
  if (b.type === 'floor')
    return builds.some((q) => q.type === 'floor' && over(q, b, tile / 2 - 0.001))
      ? 'Здесь уже есть фундамент'
      : '';
  if (!builds.some((q) => supports(q, b))) return 'Подойди к фундаменту';
  if (b.type === 'roof') {
    if (builds.some((q) => q.type === 'roof' && centered(q, b))) return 'Здесь уже есть крыша';
    if (!braced(builds, b)) return 'Для крыши нужны две стены · Окно и дверь тоже подходят';
  } else if (builds.some((q) => panel(q.type) && centered(q, b))) return 'Край занят · R сменить сторону';
  return '';
}

export function demolitionError(p, b) {
  if (!p.builds.includes(b)) return 'Уже разобрано';
  const rest = p.builds.filter((q) => q !== b);
  if (b.type === 'floor' && rest.some((q) => supports(b, q) && !rest.some((a) => supports(a, q))))
    return 'Сначала разбери постройки на этом фундаменте';
  if (panel(b.type) && rest.some((q) => q.type === 'roof' && bears(b, q) && !braced(rest, q)))
    return 'Сначала сними крышу · Посмотри вверх и нажми K';
  return '';
}

export function sheltered(p) {
  return (
    p.builds?.some((b) => b.type === 'roof' && over(b, p) && p.y < b.y && p.y >= b.y - eave - 0.05) ?? false
  );
}

// The leaf slides clear of the passage along the outside wall. Never close
// it around an actor on the threshold, including the player standing still.
export function slideDoor(p, b, crowd) {
  const inWay = (q) => {
    if (q.hp <= 0 || q.y + 1.72 <= b.y || q.y >= b.y + lintel) return false;
    const x = Math.abs(q.x - b.x),
      z = Math.abs(q.z - b.z);
    return across(b.yaw) ? x < 0.47 && z < bay / 2 + 0.3 : z < 0.47 && x < bay / 2 + 0.3;
  };
  if (b.open && (inWay(p) || crowd.some(inWay))) return 'Освободи дверной проём';
  b.open = !b.open;
  return b.open ? 'Дверь открыта' : 'Дверь закрыта';
}
