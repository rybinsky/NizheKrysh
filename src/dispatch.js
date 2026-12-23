import { depot } from './road.js';
import { docks, radio } from './expedition.js';
import { distance } from './route.js';

export const raft = { x: 14, z: 27 },
  filters = [
    { x: -14, z: 27 },
    { x: -37, z: 34 },
  ],
  beacon = { x: 49, z: -20 };
const buoys = [
  [-62, 33],
  [22, -18],
  [-30, -33],
  [4, 20],
].map(([x, z]) => ({ x, z }));
export const contract = (p) => buoys[p.runs % buoys.length];
export const count = (p) => Number(!!p.medic) + Number(!!p.water) + Number(p.stage === 2);
export const loaded = (p) => !!(p.passenger || p.freight);
export const complete = (p, id) =>
  ({ medic: p.medic, water: p.water, radio: p.stage === 2, final: p.evacuated })[id];
export const calls = ['medic', 'water', 'radio', 'final'];
export function initDispatch(p, legacy = false) {
  Object.assign(p, {
    medic: !!p.medic,
    passenger: !!p.passenger,
    cargo: p.cargo || 0,
    freight: p.freight || 0,
    delivered: p.delivered || 0,
    runs: p.runs || 0,
    water: !!p.water,
    evacuated: !!p.evacuated,
  });
  if (!p.job) p.job = legacy && p.stage !== 2 ? 'radio' : 'medic';
  advance(p);
}
function advance(p) {
  if (p.evacuated) p.job = 'supply';
  else if (complete(p, p.job) || !calls.includes(p.job)) p.job = calls.find((k) => !complete(p, k));
}
export function select(p, k) {
  if (loaded(p) || complete(p, k) || !calls.includes(k) || (k === 'final' && count(p) !== 3)) return false;
  p.job = k;
  p.trackRoad = false;
  return true;
}
const bits = (n) => (n & 1) + ((n >> 1) & 1);
export const clinic = { x: 4.42, y: 1.25, z: 53.5 };

export const jobTitle = (p) =>
  ({
    medic: 'Спасти Лиду',
    water: 'Чистая вода',
    radio: 'Запустить маяк',
    final: 'Открыть фарватер',
    supply: 'Снабжение №' + (p.runs + 1),
  })[p.job];
export function destination(p, cell) {
  const goal = (q, label, title, action, dock = q) => ({ ...q, label, title, action, dock });
  if (p.job === 'radio')
    return p.stage
      ? goal(radio, 'Мачта', 'Выйти в эфир', null, docks[2])
      : goal(cell, 'Дом 4', 'Батарея на верфи', null, docks[1]);
  if (p.job === 'final') {
    if (!p.coil && !p.transmitter) return goal(depot, 'Блокпост', 'Найти катушку', null, docks[0]);
    if (p.transmitter) return goal(beacon, 'Буй', 'Открыть фарватер', 'Установить передатчик');
    const bench = p.builds?.find((a) => a.type === 'bench');
    return bench
      ? goal(bench, 'Верстак', 'Собрать передатчик', null, docks[0])
      : goal({ x: 0, z: 56 }, 'Мастерская', 'Построить верстак', null, docks[0]);
  }
  if (p.passenger || (p.freight && (p.job === 'supply' || p.returning || (p.cargo | p.delivered) === 3))) {
    return goal(
      docks[0],
      'Рынок',
      p.passenger ? 'Лиду на берег' : 'Доставить груз',
      p.passenger ? 'Высадить Лиду' : 'Разгрузить катер',
    );
  }
  if (p.job === 'medic') return goal(raft, 'Плот', 'Спасти Лиду', 'Взять Лиду на борт');
  if (p.job === 'supply') return goal(contract(p), 'Груз', 'Забрать припасы', 'Поднять припасы');
  const n = (p.cargo | p.delivered) & 1 ? 1 : 0;
  return goal(
    filters[n],
    'Фильтр',
    'Найти фильтр ' + (bits(p.cargo | p.delivered) + 1) + '/2',
    'Загрузить фильтр',
  );
}
export function nearGoal(b, goal) {
  if (!goal.action || !b) return false;
  return goal.dock === docks[0]
    ? Math.abs(b.x) < 8.6 && Math.abs(b.z - 42) < 8
    : distance(b, goal) < (b.scale === 1 ? 7.35 : 5.8);
}
export const slow = (b) => Math.abs(b.speed) <= 1.85;
export function loseLoad(p) {
  p.passenger = false;
  p.cargo = 0;
  p.freight = 0;
  p.returning = false;
  p.dispatched = null;
}
function reward(p, amount, title, story) {
  p.marks += amount;
  advance(p);
  return { amount, title, story };
}
export function radioOnline(p) {
  if (p.stage !== 1) return;
  p.stage = 2;
  return reward(
    p,
    100,
    'Маяк в эфире',
    (p.rescued ? 'Яков передал чертежи. Улучшения лодок стали дешевле. ' : '') +
      'Буксир услышал сигнал. Для прохода к рынку ему нужен работающий навигационный буй.',
  );
}
// Re-evaluate the action here so holding E or double tapping cannot
// issue a second reward or remotely pick up a different crate.
export function transfer(p, b, t) {
  const goal = destination(p);
  if (!nearGoal(b, goal) || !slow(b)) return;
  if (p.job === 'final' && p.transmitter) {
    p.evacuated = true;
    p.transmitter = false;
    p.trackRoad = false;
    return reward(
      p,
      150,
      'Фарватер открыт',
      '«Каскад, зелёный вижу. Подтверждаю проход к рынку для всех 23 человек». Буксир на востоке. Теперь ты можешь остаться у переправы и возить припасы за марки.',
    );
  }
  if (goal.dock !== docks[0]) {
    if (p.job === 'medic') {
      p.passenger = true;
      return 'Лида на борту  ·  F → W к рынку';
    }
    if (p.job === 'supply') {
      p.freight = 1;
      p.dispatched = t;
      return 'Груз на борту  ·  Доставь за 45 с для премии';
    }
    p.cargo |= goal.x === filters[0].x ? 1 : 2;
    p.freight = bits(p.cargo);
    return (p.delivered | p.cargo) === 3
      ? 'Фильтры собраны  ·  F → W к рынку'
      : 'Первый на борту  ·  F ко второму  /  J вернуться';
  }
  if (p.passenger) {
    loseLoad(p);
    p.medic = true;
    p.med++;
    p.hp = 100;
    return reward(
      p,
      45,
      'Медпункт открыт',
      'Лида снова принимает людей. Подойди к стойке со знаком «+» на рынке для бесплатного лечения. Она оставила тебе аптечку.',
    );
  }
  if (p.job === 'water') {
    p.delivered |= p.cargo;
    loseLoad(p);
    if (p.delivered !== 3) return 'Один фильтр на рынке  ·  Остался второй';
    p.water = true;
    return reward(
      p,
      60,
      'Вода пошла',
      'Оба фильтра стоят на насосной станции. Наполняй флягу на рынке бесплатно. Выносливость восстанавливается на четверть быстрее.',
    );
  }
  const fast = t - p.dispatched <= 45;
  loseLoad(p);
  p.runs++;
  return reward(
    p,
    fast ? 65 : 45,
    'Припасы доставлены',
    fast ? 'За срочную доставку добавили 20 марок.' : 'Склад принял груз. Следующая точка уже на карте.',
  );
}
