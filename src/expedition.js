import { clamp, distance } from './route.js';
export const plots = [
  [-12, 62, 11, 10, 2],
  [12, 61, 11, 12, 3],
  [-54, -4, 12, 12, 3],
  [-35, -7, 11, 14, 2],
  [22, -68, 11, 13, 2],
  [46, -64, 11, 14, 3],
  [-24, 36, 10, 12, 3],
  [28, 30, 12, 15, 4],
  [6, 3, 13, 12, 2],
  [-16, -32, 12, 11, 3],
  [61, 6, 12, 13, 3],
  [-78, 50, 14, 12, 2],
  [-67, -57, 13, 12, 3],
  [76, -42, 12, 11, 2],
  [6, -94, 14, 11, 4],
  [48, 70, 12, 13, 2],
].map(([x, z, w, d, floors], id) => ({ x, z, w, d, floors, id, base: id < 6 ? 1.25 : 0.62 }));
export const shop = { x: -6, z: 54, y: 1.25 },
  radio = { x: 34, z: -65, y: 1.25 };
export const docks = [
  { x: 5, z: 42 },
  { x: -39, z: 18 },
  { x: 39, z: -43 },
];
export const spawns = [
  [-44, 9, 0],
  [-50, 4, 1],
  [-34, 6, 0],
  [-44, -10, 1],
  [33, -53, 0],
  [40, -57, 1],
  [27, -59, 0],
  [36, -76, 1],
  [-9, 16, 0],
  [27, -25, 0],
].map(([x, z, g]) => ({ x, z, y: z > 12 || z === -25 ? -0.9 : 1.25, gun: !!g }));
export const kinds = {
  fists: 'Кулаки',
  axe: 'Топор',
  pistol: 'Пистолет',
  rifle: 'Карабин',
  shotgun: 'Дробовик',
  med: 'Аптечка',
  rounds: 'Патроны',
  money: 'Марки',
  cell: 'Аккумулятор маяка',
  pack: 'Трофеи',
};
export const stock = [
  ['axe', 20, 'Для ближнего боя'],
  ['pistol', 45, '12 + 24 патрона'],
  ['shotgun', 60, 'Помповое · 6 + 12 патронов'],
  ['rifle', 105, '30 + 60 патронов'],
  ['rounds', 12, '18 пистолетных, 30 винтовочных, 6 для ружья'],
  ['med', 15, 'Восстановит 45 здоровья'],
];
export const fresh = () => ({
  durability: 100,
  third: true,
  x: 0,
  y: 1.25,
  z: 56,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: -0.11,
  stepPhase: 0,
  offset: 0,
  speed: 0,
  grounded: true,
  swimming: false,
  driving: false,
  hp: 100,
  energy: 100,
  marks: 60,
  med: 1,
  weapon: 'fists',
  owned: ['fists'],
  ammo: { pistol: 0, rifle: 0, shotgun: 0 },
  reserve: { pistol: 0, rifle: 0, shotgun: 0 },
  stage: 0,
  kills: 0,
});
export function give(p, type) {
  if (type === 'cell') p.stage = 1;
  else if (type === 'med') p.med++;
  else if (type === 'money') p.marks += 24;
  else if (type === 'pack') {
    p.marks += 16;
    p.reserve.pistol += 6;
    p.reserve.rifle += 9;
    p.reserve.shotgun += 3;
  } else if (type === 'rounds') {
    p.reserve.pistol += 18;
    p.reserve.rifle += 30;
    p.reserve.shotgun += 6;
  } else {
    if (!p.owned.includes(type)) {
      p.owned.push(type);
      if (type === 'axe') p.durability = 100;
      if (type !== 'axe') {
        const n = type === 'pistol' ? 12 : type === 'shotgun' ? 6 : 30;
        p.ammo[type] = n;
        p.reserve[type] += n * 2;
      }
    } else if (type === 'axe') {
      if (p.durability >= 100) p.marks += 10;
      else p.durability = 100;
    } else p.reserve[type] += type === 'pistol' ? 12 : type === 'shotgun' ? 6 : 30;
    p.weapon = type;
  }
}
export function buy(p, type) {
  const item = stock.find((a) => a[0] === type);
  if (!item || p.owned.includes(type) || p.marks < item[1]) return false;
  p.marks -= item[1];
  give(p, type);
  return true;
}
export function heal(p) {
  if (!p.med || p.hp >= 100) return false;
  p.hp = clamp(p.hp + 45, 0, 100);
  p.med--;
  return true;
}
export function useLock(door, needle, center) {
  if (!door.locked) return true;
  if (Math.abs(needle - center) > 0.128) return false;
  door.locked = false;
  return true;
}
export function safe(x, z) {
  return Math.hypot(x - shop.x, z - shop.z) < 9;
}
export function nearest(list, p, range, fn = () => true) {
  let closest;
  for (const o of list) {
    const d = distance(o, p);
    if (d < range && fn(o)) {
      closest = o;
      range = d;
    }
  }
  return closest;
}
