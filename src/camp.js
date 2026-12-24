import { distance } from './route.js';
import { give } from './expedition.js';
import { count } from './dispatch.js';
import { demolitionError, slideDoor, structureError } from './house.js';
export { demolitionError, sheltered } from './house.js';
export const goods = { wood: ['Доски', 4, 3], metal: ['Металл', 7, 2], cloth: ['Ткань', 5, 2] };
export const plans = {
  bench: ['Верстак', 'Открывает сборку передатчика и ремонт топора', [4, 2, 0]],
  still: ['Очиститель', 'Бесплатно наполняет флягу раз в минуту', [2, 2, 1]],
  tent: ['Укрытие', 'Здесь можно отдохнуть и восстановить 35 здоровья', [4, 1, 3]],
  floor: ['Фундамент', 'Настил 4 × 4 м · Для пристройки встань на настил и посмотри за край', [3, 1, 0]],
  wall: ['Стена', 'Встань на настил и выбери край взглядом · R сменить сторону', [2, 0, 0]],
  window: ['Стена с окном', 'Открытый проём для стрельбы из укрытия · R сменить сторону', [2, 1, 0]],
  door: ['Стена с дверью', 'Раздвижная дверь · E открыть и закрыть · R сменить сторону', [2, 1, 0]],
  roof: ['Крыша', 'Встань на настил с двумя стенами · R повернуть конёк', [2, 2, 0]],
};
export const tools = {
  coil: ['Катушка', 'Есть на блокпосту · Или собери у верстака', [0, 6, 1]],
  transmitter: ['Передатчик', 'Для навигационного буя · Нужна катушка', [2, 4, 2]],
  med: ['Аптечка', 'Лечение в пути · Q', [0, 0, 2]],
  axe: ['Топор', 'Изготовить или восстановить прочность', [2, 2, 1]],
  repair: ['Ремонт топора', 'Восстановить прочность на верстаке', [1, 1, 0]],
};
export const types = Object.keys(goods);
export const names = (o) => types.map((k) => goods[k][0] + ' ' + o[k]).join('   ·   ');
export function initCamp(p) {
  p.builds ??= [];
  p.gathered ??= {};
  p.stock ??= { wood: 1, metal: 0, cloth: 1 };
  p.thirst ??= 100;
  p.flask ??= 1;
}
export function hydrate(p, dt) {
  const rate = p.swimming ? 0.28 : p.speed > 4 && !p.driving ? 0.25 : 0.12;
  p.thirst = Math.max(0, p.thirst - rate * dt);
  if (p.thirst < 1) p.hp = Math.min(p.hp, Math.max(15, p.hp - dt * 0.65));
}
export function drink(p) {
  if (!p.flask) return 'Фляга пуста · Купи воду у Боцмана или построй очиститель';
  if (p.thirst > 95) return 'Пить пока не хочется';
  p.thirst = Math.min(100, p.thirst + 65);
  p.flask = 0;
  return 'Вода выпита · Найди источник для фляги';
}
export function available(p, sites, t) {
  return sites.filter((q, i) => !(p.gathered[i] > t));
}
export function collect(p, i, q, t) {
  if (p.gathered[i] > t || !q || distance(p, q) > 2.05 || Math.abs(q.y - p.y) > 1.45) return false;
  p.gathered[i] = t + 560;
  p.stock[q.type] += goods[q.type][2];
  return true;
}
export function trade(p, k, buy = true) {
  if (k === 'drink') {
    if (p.marks < 5 || p.flask) return false;
    p.marks -= 5;
    p.flask = 1;
    return true;
  }
  if (!goods[k]) return false;
  const price = goods[k][1];
  if (buy ? p.marks < price : !p.stock[k]) return false;
  p.marks += buy ? -price : Math.floor(price * 0.5);
  p.stock[k] += buy ? 1 : -1;
  return true;
}
export function missing(p, k) {
  const cost = (plans[k] || tools[k])[2];
  return types
    .flatMap((a, i) => (p.stock[a] >= cost[i] ? [] : [goods[a][0] + ' ×' + (cost[i] - p.stock[a])]))
    .join(', ');
}
export function need(p, k, bench) {
  if (k === 'coil' && (p.coil || p.transmitter || p.evacuated)) return 'Уже есть';
  if (k === 'transmitter') {
    if (p.transmitter || p.evacuated) return 'Уже собран';
    if (count(p) !== 3) return 'Восстанови три службы · J';
    if (!p.coil) return 'Нужна катушка';
  }
  if (k === 'repair' && (!p.owned.includes('axe') || p.durability >= 100)) return 'Ремонт не требуется';
  if ((k === 'repair' || k === 'transmitter' || k === 'coil') && !bench) return 'Подойди к верстаку';
  if (k === 'axe' && p.owned.includes('axe')) return 'Уже есть';
  if (plans[k] && p.builds.length >= 128) return 'Разбери старые постройки';
  if (['wall', 'door', 'window', 'roof'].includes(k) && !p.builds.some((b) => b.type === 'floor'))
    return 'Сначала поставь фундамент';
  const scarce = missing(p, k);
  return scarce ? 'Нужно ещё · ' + scarce : '';
}
function adjust(p, k, n) {
  const cost = (plans[k] || tools[k])[2];
  types.forEach((a, i) => (p.stock[a] += n * cost[i]));
}
export function craft(p, k, bench) {
  if (!tools[k] || need(p, k, bench)) return false;
  adjust(p, k, -1);
  if (k === 'coil') {
    p.coil = true;
    p.trackRoad = false;
  } else if (k === 'transmitter') {
    p.transmitter = true;
    p.coil = false;
    p.trackRoad = false;
  } else if (k === 'repair') p.durability = 100;
  else give(p, k);
  return true;
}
export function build(p, site) {
  if (!site || site.error || !plans[site.type] || need(p, site.type)) return false;
  if (structureError(p.builds, site)) return false;
  const { x, y, z, type, yaw } = site;
  adjust(p, type, -1);
  const b = { type, x, y, z, yaw };
  if (type === 'door') b.open = false;
  p.builds.push(b);
  return b;
}
export function dismantle(p, b) {
  const i = p.builds.indexOf(b);
  if (i < 0 || demolitionError(p, b)) return false;
  p.builds.splice(i, 1);
  adjust(p, b.type, 1);
  return true;
}
export function useCamp(p, b, t, crowd = []) {
  if (!p.builds.includes(b) || b.ready > t) return;
  if (b.type === 'door') return slideDoor(p, b, crowd);
  if (b.type === 'still') {
    if (p.flask && p.thirst > 95) return 'Фляга уже полна';
    p.flask = 1;
    p.thirst = 100;
    b.ready = t + 60;
    return 'Чистая вода · Фляга полна';
  }
  if (b.type === 'tent') {
    if (p.hp >= 100 && p.energy >= 99) return 'Отдых пока не нужен';
    if (p.thirst < 15) return 'Сначала попей воды · T';
    p.thirst -= 10;
    p.hp = Math.min(100, p.hp + 35);
    p.energy = 100;
    b.ready = t + 90;
    return 'Передышка · Восстановлены силы и здоровье';
  }
}
export function upgrade(p, k) {
  const cost = upgradePrice(p, k);
  if (!['armor', 'engine'].includes(k) || p[k] || !count(p) || p.marks < cost) return false;
  p.marks -= cost;
  p[k] = true;
  return true;
}
export const upgradePrice = (p, k) => (k === 'engine' ? 90 : 60) - (p.rescued ? 20 : 0);
