import { sites, station } from './campaign.js';
import { distance } from './route.js';
import { embark } from './guide.js';
import { docks } from './expedition.js';

export const ports = sites.filter((s) => s.island);
export const portDocks = ports.map((s) => s.dock);
export const islandRects = ports.flatMap((s) => {
  // The whole ship sits in dry dock. The other two quays follow rocky headlands.
  const shapes =
    s.id === 'icebreaker'
      ? [
          [0, 2, 26, 58],
          [0, -31, 17, 8],
          [0, -37, 9, 4],
        ]
      : [
          [0, 0, 58, 62],
          [-36, -6, 14, 36],
          [36, 6, 14, 32],
          [3, -36, 34, 10],
        ];
  return [...shapes, [0, 36, 5, 10]].map(([x, z, w, d], i) => ({
    x: s.x + x,
    z: s.z + z,
    w,
    d,
    top: i === shapes.length ? 0.7 : 1.25,
    bottom: -4,
    site: s.id,
  }));
});

export const outpostGuards = [
  ['depot', 3, 2, true],
  ['quarry', 2, -2, false],
  ['quarry', -3, 2, true],
  ['dam', -3, 1, false],
  ['dam', 3, 1, true],
  ['icebreaker', -4, 9, false],
  ['icebreaker', 5, -3, true],
].map(([id, x, z, gun]) => ({ x: station[id].x + x, z: station[id].z + z, y: 1.25, guard: true, gun }));

// Resolve small layout conflicts once, before any mutable camp or vehicle
// colliders are added. The resulting save indices stay stable across visits.
export function fieldStock(geo) {
  const bundles = [];
  for (const [i, s] of sites.entries()) {
    for (let n = 0; n < 7; n++) {
      for (let k = 0; k < 48; k++) {
        const yaw = (n + i * 0.43) * 2.4 + k * 0.39;
        const r = 5 + ((n * 7 + i + k) % (s.id === 'icebreaker' ? 7 : 19));
        const x = s.x + Math.sin(yaw) * r,
          z = s.z + Math.cos(yaw) * r;
        if (geo.floor(x, z, 1.26, 0) !== 1.25 || !geo.clear(x, 1.25, z, 0.65)) continue;
        if (bundles.some((b) => distance(b, { x, z }) < 2.3)) continue;
        bundles.push({ type: ['wood', 'metal', 'cloth'][(n + i) % 3], x, z, y: 1.25, yaw });
        break;
      }
    }
  }
  return bundles;
}

export function district(p) {
  const s = sites.find((a) => distance(p, a) < 65);
  if (s) return s.label;
  if (Math.max(Math.abs(p.x), Math.abs(p.z)) <= 119) return '';
  if (p.swimming || (p.driving && !p.inCar)) return p.z < -370 ? 'Северный плёс' : 'Водохранилище';
  if (p.z > 512) return 'Нижний бьеф';
  if (p.z > 270) return p.x < -180 ? 'Горный тракт' : p.x > 170 ? 'Долина' : 'Линия связи';
  return 'Южное шоссе';
}

// Guide each mode of travel to the correct intermediate stop. The player
// may leave a boat at any pier or take a car to the opposite end of the lake.
export function regionalGuide(p, goal, ships) {
  const port = ports.find((s) => distance(p, s) < 59);
  const gap = distance(p, goal);
  const mark = (q, label, detail) => ({ point: { x: q.x, z: q.z, y: 2.6 }, label, detail });
  if (ships.active) {
    const dock = goal.dock || docks[0];
    if (distance(ships.active, dock) < 10 && ships.landing())
      return mark(dock, 'Причал', 'E · Высадись на берег');
    const next = ships.path[0];
    return mark(
      next || dock,
      next ? 'Курс' : 'Причал',
      next ? 'Держи W до остановки у причала' : 'F · Проложи курс, затем держи W',
    );
  }
  if ((goal.island || port) && gap >= 60) {
    const boat = ships.boats.reduce((a, b) => (distance(a, p) < distance(b, p) ? a : b));
    if (p.inCar) return mark(docks[0], 'Причал', 'Доедь до рынка и пересядь на лодку');
    return embark(p, boat);
  }
  if (goal.id === 'quarry' && p.campaign.sample !== null && p.campaign.sample < 5)
    return mark(
      goal,
      goal.label,
      gap < 35
        ? 'Отойди от пульта ещё на ' + Math.ceil(35 - gap) + ' м'
        : gap > 65
          ? 'Вернись в радиус 35–65 м'
          : 'Выйди из машины и замри на 5 секунд',
    );
  if (p.inCar)
    return mark(goal, goal.label, gap < 22 ? 'Пробел · Тормоз   E · Выйти' : 'M · Сверь поворот по карте');
  if (!goal.island && gap > 85) {
    const car = distance(p, p.car) < distance(p, p.pickup) ? p.car : p.pickup;
    if (distance(car, p) < Math.min(95, gap * 0.5))
      return mark(car, car.pickup ? 'Рудник 16' : 'Дозор 07', 'E · Садись за руль или N · Автобег');
  }
  return mark(goal, goal.label, gap < 8 ? 'E · Используй пульт поста' : 'Дойди до поста · N автобег');
}
