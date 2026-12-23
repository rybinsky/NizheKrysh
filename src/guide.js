import { docks, plots, radio } from './expedition.js';
import { course, delta, distance } from './route.js';

// Guidance is optional. Recompute from the current position, inventory and
// route, never from the order in which the player visited the locations.
const mark = ({ x, z, y = 0 }, label, detail, lift = 0) => ({ point: { x, y: y + lift, z }, label, detail });
const workshop = plots[3];
function sailing(p, ships) {
  const boat = ships.active;
  const goal = docks[p.stage + 1];
  const label = p.stage ? 'Маяк' : 'Верфь';
  const next = ships.path[0];
  if (distance(boat, goal) < 13) {
    if (Math.abs(boat.speed) <= 1.85) {
      const land = ships.landing();
      if (land && distance(land, goal) < 11)
        return mark(land, 'Причал', 'E · Высадись с лодки на причал', 0.65);
    } else if (!next) return mark(goal, 'Причал', 'Пробел · Затормози у причала', 1.25);
  }
  if (next)
    return mark(
      next,
      ships.path.length === 1 ? 'Причал' : 'Курс',
      next.reverse
        ? 'Держи W · Выход задним ходом'
        : ships.path.length === 1
          ? 'Держи W до остановки у причала'
          : 'Держи W · Автокурс ведёт к причалу',
      1.1,
    );
  return mark(goal, label, 'F · Проложи курс, затем держи W', 1.3);
}
export function embark(p, boat) {
  const label = boat.scale === 1 ? 'Катер' : 'Моторка';
  const dx = p.x - boat.x,
    dz = p.z - boat.z,
    c = Math.cos(boat.yaw),
    s = Math.sin(boat.yaw);
  const beside =
    distance(p, boat) < 4.8 &&
    Math.abs(dx * c + dz * s) < 1.8 * boat.scale + 2.5 &&
    Math.abs(-dx * s + dz * c) < 3.6 * boat.scale + 1.7;
  let detail = 'Дойди до причала · E за штурвал';
  if (beside) detail = 'E · За штурвал, F · проложить курс';
  else if (distance(p, boat) < 8) {
    const turn = delta(course(p, boat) - p.yaw);
    if (turn > 0.4 && turn < 2)
      detail =
        dz > 3.6 && Math.abs(p.yaw) < 0.4 ? 'W + D вперёд и вправо · E сесть' : 'D вправо к борту · E сесть';
    else if (turn < -0.4 && turn > -2) detail = 'A влево к борту · E сесть';
    else detail = 'Подойди к борту · E за штурвал';
  }
  return mark(boat, label, detail, boat.scale === 1 ? 2.2 : 1.1);
}
function southWindow(p, houses, exit) {
  let choice = null,
    best = Infinity;
  for (const w of houses.windows) {
    if (w.building !== workshop.id || w.level !== 0 || w.nz !== 1) continue;
    const score = distance(w, p) - (w.broken ? 2 : 0);
    if (score < best) {
      choice = w;
      best = score;
    }
  }
  if (!choice) return mark(workshop, 'Дом 4', 'Найди южное окно первого этажа', 2.9);
  const near = distance(p, choice) < 1.81;
  const detail = choice.broken
    ? exit
      ? 'E · Вылезай через окно к лодке'
      : 'E · Перелезь через подоконник'
    : near
      ? 'E · Выбей стекло, ещё E · перелезь'
      : 'Дом 4 · Подойди к южному окну';
  return mark(choice, exit ? 'Выход' : 'Окно · 4', detail);
}
function indoors(p, room, world, houses) {
  if (room.level > 0) {
    const ladder = houses.ladders.find(
      (a) =>
        Math.abs(a.high - workshop.base - 3.2 * room.level) < 0.01 &&
        Math.abs(a.x - workshop.x) < 3 &&
        Math.abs(a.z - workshop.z) < 3,
    );
    if (ladder) return mark(ladder, 'Лестница', 'E · Спустись на первый этаж', ladder.high + 0.45);
  }
  if (p.z < workshop.z) {
    const door = houses.doors.find((a) => a.building === workshop.id && a.level === 0);
    if (door)
      return mark(
        door,
        'Проход',
        door.open ? 'Пройди через дверь к южным окнам' : 'E · Открой дверь в жилую комнату',
        1.3,
      );
  }
  const injured = !p.rescued && world.people.find((a) => a.engineer && !a.hp);
  if (injured && distance(p, injured) <= 2.1) {
    if (!p.med && world.medkit && !world.medkit.taken)
      return mark(world.medkit, 'Аптечка', 'E · Возьми аптечку у шкафа', 0.38);
    if (p.med) return mark(injured, 'Яков', 'По желанию · E помочь Якову аптечкой', 1.4);
  }
  if (p.stage) return southWindow(p, houses, true);
  return mark(
    world.cell,
    'Батарея',
    injured ? 'Батарея на столе · Яков ранен' : 'E · Возьми аккумулятор со стола',
    0.5,
  );
}

export function guide(p, room, world, houses, ships) {
  if (p.stage >= 2) return { point: null, label: '', detail: 'Маяк работает · Свободный поход' };
  if (ships.active) return sailing(p, ships);
  if (room?.house.id === workshop.id) return indoors(p, room, world, houses);
  if (
    !p.stage &&
    !room &&
    !p.swimming &&
    !p.firstApproachDone &&
    Math.abs(p.x) < 12 &&
    p.z > 37 &&
    p.z < 73
  ) {
    const [axe, pistol] = world.items;
    if (p.z > 50.2 && axe && !axe.taken && !p.owned.includes('axe') && !p.owned.includes('pistol'))
      return mark(
        axe,
        'Топор',
        distance(p, axe) < 2.01 ? 'E · Подними и возьми топор в руки' : 'W · Подойди, E · возьми топор',
        0.38,
      );
    if (
      p.z > 43.7 &&
      (p.z > 47 || Math.abs(p.x) < 1.75) &&
      pistol &&
      !pistol.taken &&
      !p.owned.includes('pistol')
    )
      return mark(pistol, 'Пистолет', 'E · Возьми пистолет на причале', 0.38);
    const [cutter, skiff] = ships.boats;
    if (p.x < -1.85 && skiff && distance(skiff, p) < 5) return embark(p, skiff);
    if (cutter && distance(cutter, docks[0]) < 10) return embark(p, cutter);
    if (skiff && distance(skiff, docks[0]) < 11) return embark(p, skiff);
  }
  if (!p.stage) return southWindow(p, houses, false);
  if (!room && !p.swimming && p.x < -24 && p.x > -64 && p.z > -20 && p.z < 24) {
    let nearest = null;
    for (const boat of ships.boats) {
      if (distance(boat, docks[1]) > 13) continue;
      if (!nearest || distance(p, boat) < distance(p, nearest)) nearest = boat;
    }
    if (nearest) return embark(p, nearest);
  }
  return mark(radio, 'Рация', 'E · Выйди в эфир у северной мачты', 1.55);
}

import { nearGoal, slow } from './dispatch.js';
export function pilot(p, goal, ships) {
  const b = ships.active;
  if (!goal.action && !b && goal.label !== 'Блокпост')
    return mark(
      goal,
      goal.label,
      p.builds.some((a) => a.type === 'bench')
        ? 'У верстака нажми E · Собери передатчик'
        : 'K · Построй верстак на суше',
      1,
    );
  if (!b) {
    const nearest = ships.boats.reduce((a, b) => (distance(a, p) < distance(b, p) ? a : b));
    // Default to the larger vessel at the first pier.
    const cutter = ships.boats[0];
    return embark(p, distance(p, cutter) < 16 && p.x >= -1.8 ? cutter : nearest);
  }
  const stop = nearGoal(b, goal);
  if (stop) return mark(goal, goal.label, slow(b) ? 'E · ' + goal.action : 'Пробел · Затормози у цели', 1.5);
  const next = ships.path[0];
  if (!goal.action && distance(b, docks[0]) < 13 && ships.landing())
    return mark(ships.landing(), 'Рынок', 'E · Сойди на причал', 1.1);
  return mark(
    next || goal.dock,
    next && ships.path.length > 1 ? 'Курс' : goal.action ? goal.label : 'Причал',
    next
      ? next.reverse
        ? 'Держи W · Выход задним ходом'
        : 'Держи W до остановки'
      : 'F · Проложи курс, затем держи W',
    1.4,
  );
}
