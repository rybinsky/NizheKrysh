import { distance, clamp } from './route.js';
import { station, blockaded } from './campaign.js';
import { goods, types } from './camp.js';
import { shop } from './expedition.js';

export const clearing = { x: 38, z: 147, y: 1.25, id: 'clearing', label: 'Сосновый лог' };
export const companions = [
  {
    name: 'Тимур',
    profession: 'Следопыт',
    benefit: 'Прикрывает из пистолета. Увеличивает грузоподъёмность отряда на 10 кг.',
    cost: 1,
  },
  {
    name: 'Мира',
    profession: 'Фельдшер',
    benefit: 'Перевязывает раны за один отрез ткани, когда здоровье ниже 45.',
    cost: 2,
  },
  {
    name: 'Семён',
    profession: 'Плотник',
    benefit: 'На дежурстве заготавливает по три доски за смену. Укрепляет оборону.',
    cost: 2,
  },
];
export const factions = { people: 'Ковчег', works: 'Артель', ash: 'Гарь' };
export const districts = ['mill', 'depot', 'quarry', 'garden', 'radio'];
export const conflicts = {
  raid: 'Налёт на дом',
  siege: 'Битва за пост',
  surge: 'Штормовой нагон',
  drought: 'Засуха',
  cache: 'Караван',
};
export function initCommunity(p, t = 0) {
  p.food ??= { fish: 0, meat: 0, meal: 2, hunger: 92 };
  p.gear ??= { pack: false, armor: 0 };
  p.community ??= {
    day: 1,
    crew: {},
    rep: { people: 0, works: 0 },
    control: {},
    fort: {},
    materials: { wood: 0, metal: 0, cloth: 0, meal: 0 },
    market: {},
    next: t + 132,
    shift: t + 180,
    seed: Math.floor(Math.random() * 2147483646) + 1,
    event: null,
    log: [],
    round: 0,
    victories: 0,
    route: null,
  };
}
export function home(p) {
  return p.builds.find((b) => b.type === 'floor') || p.builds.find((b) => b.type === 'tent');
}
export function nearHome(p) {
  const b = home(p);
  return !!b && distance(p, b) < 12 && !p.driving && !p.swimming && p.grounded;
}
export function nearCamp(p) {
  return nearHome(p) || (!p.driving && p.grounded && !p.swimming && distance(p, clearing) < 10);
}
export function canCook(p) {
  return (
    nearCamp(p) || (!p.driving && p.grounded && p.builds.some((b) => b.type === 'tent' && distance(b, p) < 4))
  );
}
export function homeLevel(p) {
  const b = home(p);
  if (!b) return 0;
  const near = p.builds.filter((v) => distance(v, b) < 21);
  const covered = near.some((q) => q.type === 'roof');
  if (!covered) return 1;
  return ['bench', 'still', 'tent'].every((type) => near.some((q) => q.type === type)) ? 3 : 2;
}
export function defense(p) {
  const b = home(p);
  if (!b) return 0;
  const walls = p.builds.filter(
    (a) => ['wall', 'window', 'door'].includes(a.type) && distance(b, a) < 15,
  ).length;
  const guard = Object.entries(p.community.crew).reduce(
    (n, [i, a]) => n + (a.role === 'guard' && a.hp > 0 ? (i === '2' ? 4 : 2) : 0),
    0,
  );
  return Math.min(6, Math.floor(walls / 2) + guard + Number(homeLevel(p) > 1));
}
export function postOwner(p, id) {
  return p.community?.control[id] || p.campaign.done[id] || (['depot', 'quarry'].includes(id) ? 'ash' : null);
}
export function factionScore(p, k) {
  return (
    p.community.rep[k] +
    Object.entries(p.campaign.done).filter(([id, side]) => side === k && id !== 'dam').length * 2
  );
}
export function ally(p) {
  return p.community.ally;
}
// Once the settlements form a corridor, its supply convoys continue even
// after the campaign ending. Each station can still lose its own delivery.
export function corridor(p) {
  const side = ally(p);
  const posts = side ? districts.filter((id) => postOwner(p, id) === side).length : 0;
  const crew = Object.keys(p.community.crew).length;
  const level = homeLevel(p),
    wins = p.community.victories || 0;
  return {
    posts,
    crew,
    level,
    wins,
    ready: level === 3 && posts === districts.length && crew === companions.length && wins >= 2,
  };
}
export function openCorridor(p) {
  const c = p.community;
  if (c.corridor || !nearHome(p) || !corridor(p).ready) return false;
  c.corridor = true;
  p.marks += 250;
  p.campaign.points += 2;
  record(p, 'Шоссе открыто. Первый конвой прибыл в Сосновый лог.');
  return true;
}
export function record(p, msg) {
  const c = p.community;
  c.log.unshift('День ' + c.day + '  ·  ' + msg);
  c.log.length = Math.min(c.log.length, 8);
  return msg;
}
function random(c) {
  c.seed = (c.seed * 16807) % 2147483647;
  return c.seed / 2147483647;
}
export function burden(p) {
  const stock = p.stock,
    f = p.food;
  const kg =
    stock.wood * 1.15 +
    stock.metal * 1.45 +
    stock.cloth * 0.28 +
    (f.meat + f.fish) * 0.65 +
    f.meal * 0.42 +
    p.med * 0.3 +
    (p.gear.armor ? 3.1 : 0) +
    p.owned.reduce((n, k) => n + ({ axe: 1.3, pistol: 0.86, rifle: 3.3, shotgun: 3.6 }[k] || 0), 0);
  const cap =
    (p.gear.pack ? 62 : 34) + (p.community.crew[0]?.role === 'follow' && p.community.crew[0].hp ? 10 : 0);
  return { kg, cap, over: kg > cap, slow: 1 - Math.min(0.53, Math.max(0, kg / cap - 1) * 0.56) };
}
export function protection(p, amount) {
  const absorbed = Math.min(p.gear.armor, Math.round(amount * 0.54));
  p.gear.armor -= absorbed;
  return amount - absorbed;
}
export function kit(p, type) {
  const fit = type === 'pack';
  if (!['armor', 'pack'].includes(type) || (fit ? p.gear.pack : p.gear.armor > 70)) return false;
  const metal = fit ? 1 : 4,
    cloth = fit ? 5 : 2;
  if (p.stock.metal < metal || p.stock.cloth < cloth) return false;
  p.stock.metal -= metal;
  p.stock.cloth -= cloth;
  if (fit) p.gear.pack = true;
  else p.gear.armor = 100;
  return true;
}
export function consume(p, what) {
  const f = p.food;
  if (what === 'meal') {
    if (!f.meal || f.hunger > 94) return false;
    f.meal--;
    f.hunger = Math.min(100, f.hunger + 48);
    p.energy = Math.min(100, p.energy + 18);
    return true;
  }
  if (!['fish', 'meat'].includes(what) || !f[what] || p.stock.wood < 1 || !canCook(p)) return false;
  p.stock.wood--;
  f[what]--;
  f.meal += what === 'fish' ? 2 : 3;
  return true;
}
export function assign(p, i, role) {
  const c = p.community,
    b = companions[i],
    a = c.crew[i];
  if (!b || !['follow', 'guard', 'work'].includes(role)) return false;
  if (!a) {
    if (!p.grounded || p.swimming || (role !== 'follow' && !home(p))) return false;
    if (
      distance(p, clearing) > 10 ||
      p.driving ||
      p.food.meal < b.cost ||
      (!home(p) && Object.keys(c.crew).length)
    )
      return false;
    p.food.meal -= b.cost;
    c.crew[i] = { hp: 100, role: 'follow' };
  }
  if (role !== 'follow' && !home(p)) return false;
  c.crew[i].role = role;
  return true;
}
export function transferStore(p, k, inward) {
  if (!nearHome(p) || !['wood', 'metal', 'cloth', 'meal'].includes(k)) return false;
  const bag = k === 'meal' ? p.food : p.stock,
    cache = p.community.materials;
  const count = Math.min(5, inward ? bag[k] : cache[k]);
  if (!count) return false;
  bag[k] += inward ? -count : count;
  cache[k] += inward ? count : -count;
  return true;
}
export function support(p, faction) {
  if (!['people', 'works'].includes(faction)) return false;
  const c = p.community,
    k = faction === 'people' ? 'meal' : 'metal',
    bag = k === 'meal' ? p.food : p.stock;
  if (
    bag[k] < 2 ||
    (!nearCamp(p) && !districts.some((id) => postOwner(p, id) === faction && distance(p, station[id]) < 4))
  )
    return false;
  bag[k] -= 2;
  c.rep[faction] += 2;
  return true;
}
export function treaty(p, faction) {
  if (!['people', 'works'].includes(faction) || factionScore(p, faction) < 4 || p.community.ally === faction)
    return false;
  if (ally(p)) p.community.rep[ally(p)] -= 2;
  p.community.ally = faction;
  return true;
}
const floorPrices = { ...Object.fromEntries(types.map((k) => [k, goods[k][1]])), meal: 9 };
function market(c, id) {
  return (c.market[id] ??= {
    wood: id === 'mill' ? 24 : 13,
    metal: id === 'quarry' ? 26 : 12,
    cloth: id === 'garden' ? 21 : 9,
    meal: id === 'garden' ? 14 : 7,
  });
}
export function prices(p, id, k) {
  const c = p.community,
    qty = market(c, id)[k],
    e = c.event;
  const scarce = e?.kind === 'drought' && (k === 'meal' || k === 'cloth');
  const supply = e?.kind === 'cache' && id === e.target;
  const aligned = ally(p) && ally(p) === postOwner(p, id);
  const base =
    floorPrices[k] *
    (scarce ? 1.85 : 1) *
    (supply ? 0.58 : 1) *
    clamp(1.72 - 0.055 * qty, 0.52, 1.86) *
    (aligned ? 0.84 : 1);
  return { qty, buy: Math.ceil(base), sell: Math.max(1, Math.floor(base * 0.58)) };
}
export function exchange(p, id, k, buy) {
  if (!Object.hasOwn(floorPrices, k)) return false;
  if (
    id !== 'market' &&
    (!p.campaign.done[id] || postOwner(p, id) === 'ash' || !station[id] || distance(p, station[id]) > 3)
  )
    return false;
  const q = prices(p, id, k),
    bag = k === 'meal' ? p.food : p.stock;
  if (buy ? !q.qty || p.marks < q.buy : !bag[k]) return false;
  bag[k] += buy ? 1 : -1;
  p.marks += buy ? -q.buy : q.sell;
  market(p.community, id)[k] += buy ? -1 : 1;
  return true;
}
export function takePost(p, id, hostile) {
  if (
    !districts.includes(id) ||
    !p.campaign.done[id] ||
    (!ally(p) && !blockaded(p, id)) ||
    postOwner(p, id) === ally(p) ||
    distance(p, station[id]) > 3 ||
    hostile ||
    p.driving ||
    !p.grounded
  )
    return false;
  const prev = postOwner(p, id);
  if (prev !== 'ash' && p.marks < 40) return false;
  if (prev !== 'ash') {
    p.marks -= 40;
    if (prev) p.community.rep[prev]--;
  }
  const c = p.community;
  c.control[id] = ally(p) || p.campaign.done[id];
  if (ally(p)) c.rep[ally(p)]++;
  return true;
}
export function fortify(p, id) {
  if (
    !districts.includes(id) ||
    !p.campaign.done[id] ||
    postOwner(p, id) === 'ash' ||
    distance(p, station[id]) > 3 ||
    p.stock.metal < 2 ||
    p.stock.wood < 2 ||
    (p.community.fort[id] || 0) >= 3
  )
    return false;
  p.stock.wood -= 2;
  p.stock.metal -= 2;
  p.community.fort[id] = (p.community.fort[id] || 0) + 1;
  return true;
}
function shift(p) {
  const c = p.community,
    m = c.materials;
  for (const [id, store] of Object.entries(c.market)) {
    if (postOwner(p, id) === 'ash') continue;
    for (const k of [...types, 'meal'])
      store[k] = Math.min(
        38,
        store[k] +
          (k === 'meal' ? 2 : 3) +
          ((id === 'mill' && k === 'wood') ||
          (id === 'quarry' && k === 'metal') ||
          (id === 'garden' && k === 'meal')
            ? 6
            : 0),
      );
  }
  const level = homeLevel(p);
  if (!level) return;
  let needFood = false;
  for (const [i, a] of Object.entries(c.crew)) {
    if (a.role === 'follow') continue;
    if (!m.meal) {
      needFood = true;
      continue;
    }
    m.meal--;
    a.hp = Math.min(100, a.hp + 40);
    if (a.role === 'work' && a.hp) {
      if (i === '0') m.meal += 2;
      if (i === '1') m.cloth += 2;
      if (i === '2') m.wood += 3;
      if (level === 3) m.metal++;
    }
  }
  if (needFood) record(p, 'На складе нет порций. Производство остановилось.');
  for (const id of districts) {
    if (ally(p) && postOwner(p, id) === ally(p))
      m[id === 'garden' ? 'meal' : id === 'mill' ? 'wood' : 'metal'] += c.corridor ? 2 : 1;
  }
}
export function beginEvent(p, t, kind, id) {
  const c = p.community,
    b = home(p);
  if (c.event || !Object.hasOwn(conflicts, kind) || (kind === 'raid' && !b)) return false;
  if (kind === 'cache' && id !== 'market' && (!districts.includes(id) || !p.campaign.done[id])) return false;
  const q =
    kind === 'raid'
      ? b
      : kind === 'cache' && id === 'market'
        ? { ...shop, label: 'Рынок' }
        : station[id] || clearing;
  if ((kind === 'siege' || kind === 'cache') && blockaded(p, id)) return false;
  if (kind === 'siege' && (!districts.includes(id) || !p.campaign.done[id])) return false;
  c.round++;
  const battle = kind === 'raid' || kind === 'siege';
  const wait = battle ? 45 : kind === 'surge' ? 15 : 0;
  c.event = {
    kind,
    target: id,
    x: q.x,
    y: q.y,
    z: q.z,
    label: kind === 'raid' ? 'Дом' : q.label,
    start: t + wait,
    end: t + wait + (battle ? 105 : 85),
    round: c.round,
    spawned: false,
  };
  if (kind === 'cache') for (const k in floorPrices) market(c, id)[k] += 6;
  return true;
}
export function conclude(p, t, won) {
  const c = p.community,
    e = c.event;
  if (!e) return;
  let result = conflicts[e.kind] + ' · Отбой';
  if (e.kind === 'raid' || e.kind === 'siege') {
    if (won) {
      c.victories = (c.victories || 0) + 1;
      p.marks += 50;
      p.campaign.points++;
      if (ally(p)) c.rep[ally(p)]++;
      result = e.label + ' · Отбились! +50 марок и навык';
    } else if (e.kind === 'siege') {
      c.control[e.target] = 'ash';
      c.fort[e.target] = 0;
      result = e.label + ' заняла Гарь · Остановлена торговля';
    } else {
      for (const k in c.materials) c.materials[k] = Math.floor(c.materials[k] * 0.5);
      result = 'Гарь забрала половину запасов дома';
    }
  }
  c.event = null;
  if (c.route === 'event') c.route = null;
  c.next = t + 125 + random(c) * 95;
  return record(p, result);
}
function nextEvent(p, t) {
  const c = p.community,
    open = districts.filter((id) => p.campaign.done[id] && !blockaded(p, id));
  const pool = ['surge', 'drought', 'cache'];
  if (home(p)) pool.push('raid', 'raid');
  if (open.length) pool.push('siege', 'siege');
  if (c.last) for (let i = pool.length - 1; i >= 0; i--) if (pool[i] === c.last) pool.splice(i, 1);
  const kind = c.round === 0 && home(p) ? 'raid' : pool[Math.floor(random(c) * pool.length)];
  const id = open.length ? open[Math.floor(random(c) * open.length)] : 'market';
  beginEvent(p, t, kind, id);
  c.last = kind;
}
export function communityStep(p, t, dt, underRoof, tell) {
  const c = p.community,
    f = p.food;
  const old = f.hunger;
  f.hunger = Math.max(0, f.hunger - dt * (p.speed > 4 && !p.driving ? 0.117 : 0.063));
  if (f.hunger < 1) p.hp = Math.min(p.hp, Math.max(15, p.hp - dt * 0.52));
  if (old > 20 && f.hunger <= 20) tell('Пора поесть · O → Снаряжение', 4);
  if (t >= c.shift) {
    c.shift = t + 180;
    shift(p);
  }
  if (!c.event && t >= c.next) {
    nextEvent(p, t);
    const e = c.event;
    tell(
      conflicts[e.kind] +
        ' · ' +
        (['raid', 'siege', 'cache'].includes(e.kind) ? e.label + ' · O' : 'Ищи укрытие · O'),
      6,
    );
  }
  const e = c.event;
  if (!e) return;
  if (e.kind === 'drought') p.thirst = Math.max(0, p.thirst - dt * 0.12);
  if (e.kind === 'surge' && t > e.start && t < e.end && !underRoof && !p.inCar) {
    p.energy = Math.max(0, p.energy - dt * 1.4);
    if (p.swimming) p.hp = Math.max(0, p.hp - dt * 1.8);
  }
  if (t >= e.end && !['raid', 'siege'].includes(e.kind)) tell(conclude(p, t), 3);
}
