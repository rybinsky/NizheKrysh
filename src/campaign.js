import { landSites } from './geography.js';
import { loaded } from './dispatch.js';
import { docks, nearest, give } from './expedition.js';
import { distance } from './route.js';

// Station ids, not array indices, go into the save. Road trips from an island
// always lead back to the market dock first.
export const sites = [
  ['mill', ...landSites.mill, 'Укрыть ночную смену'],
  ['depot', ...landSites.depot, 'Запустить генератор'],
  ['quarry', ...landSites.quarry, 'Замерить вибрацию', ['mill']],
  ['garden', ...landSites.garden, 'Промыть контур', ['depot']],
  ['radio', ...landSites.radio, 'Свести каналы', ['quarry', 'garden', 'icebreaker']],
  ['dam', ...landSites.dam, 'Выбрать режим шлюзов', ['radio']],
  ['observatory', 'Обсерватория', -340, -260, 'Поймать сигнал'],
  ['clinic', 'Санаторий', 340, -260, 'Развернуть лазарет'],
  ['icebreaker', 'Ледокол', 0, -590, 'Открыть рубку', ['observatory', 'clinic']],
].map(([id, label, x, z, title, needs = []]) => ({
  id,
  label,
  x,
  y: 1.25,
  z,
  title,
  needs,
  island: z < 0,
  dock: z < 0 ? { x, z: z + 36 } : docks[0],
  campaign: true,
}));
export const station = Object.fromEntries(sites.map((s) => [s.id, s]));

export function initCampaign(p) {
  p.campaign ??= {
    done: {},
    active: null,
    nextStock: {},
    circuits: {},
    points: 0,
    runs: 0,
    skills: { trail: 0, aid: 0, trade: 0 },
    delivery: null,
    sample: null,
    rest: 0,
  };
}

export const completed = (p) => Object.keys(p.campaign.done).length;
export function prerequisite(p, s) {
  const missing = s.needs.filter((id) => !p.campaign.done[id]).map((id) => station[id].label);
  if (s.id === 'dam' && !p.evacuated) missing.push('Фарватер · J');
  return missing.join(' · ');
}
export const atStation = (p) =>
  !p.driving && p.grounded && !p.transition && !p.swimming && !p.roll && Math.abs(p.y - 1.25) < 0.42
    ? nearest(sites, p, 2.7)
    : undefined;
export function markSite(p, id) {
  if (loaded(p) || (id && !station[id])) return false;
  if (p.community) p.community.route = null;
  p.campaign.active = id;
  p.trackRoad = false;
  return true;
}
export function campaignGoal(p) {
  const c = p.campaign;
  const s = station[c.active];
  if (!s || loaded(p)) return null;
  if (c.delivery?.to === s.id) return { ...s, title: 'Передать груз' };
  if (c.done[s.id]) return { ...s, title: 'Посетить пост' };
  if (s.id === 'quarry' && c.sample !== null)
    return { ...s, title: c.sample >= 5 ? 'Сдать показания' : 'Отойди на 35–65 м' };
  return s;
}
export function campaignProgress(p, t) {
  const c = p.campaign;
  if (!c.active || loaded(p)) return '';
  if (c.delivery?.to === c.active) {
    const left = Math.ceil(c.delivery.due - t);
    return left > 0 ? 'Заказ  ·  Премия ещё ' + left + ' с' : 'Заказ  ·  Базовая оплата';
  }
  if (c.active === 'quarry' && c.sample !== null && c.sample < 5)
    return 'Стой на земле  ·  ' + Math.floor(c.sample) + '/5 с';
  return 'Вторая волна  ·  ' + completed(p) + '/9  ·  U';
}

export function campaignTick(p, dt) {
  const c = p.campaign;
  if (p.hp <= 0) return;
  const stopped = p.grounded && !p.driving && !p.transition && !p.swimming && !p.roll && p.speed < 0.2;
  if (c.sample !== null && c.sample < 5) {
    const radius = distance(p, station.quarry);
    c.sample = stopped && radius >= 35 && radius <= 65 ? Math.min(5, c.sample + dt) : 0;
  }
  const { trail, aid } = c.skills;
  if (trail && p.speed > 4 && !p.driving && !p.swimming && p.grounded)
    p.energy = Math.min(100, p.energy + dt * trail * 1.2);
  if (aid) {
    c.rest = stopped && p.hp >= (c.lastHP ?? p.hp) ? c.rest + dt : 0;
    const cap = 25 + 15 * aid;
    if (c.rest >= 8 && p.hp < cap && p.thirst > 15) p.hp = Math.min(cap, p.hp + dt * 2);
    c.lastHP = p.hp;
  }
}
export function train(p, skill) {
  const c = p.campaign,
    current = c.skills[skill];
  if (!Object.hasOwn(c.skills, skill) || current >= 3 || c.points <= current) return false;
  c.points -= current + 1;
  c.skills[skill]++;
  return true;
}

// A local shelter, still or donated supplies can solve the same emergency.
// Construction stays usable in the world. A donation is consumed once.
const relief = {
  mill: ['tent', 'Укрытие', 'wood', 5],
  garden: ['still', 'Очиститель', 'cloth', 4],
  clinic: ['tent', 'Укрытие', 'med', 2],
};
export function reliefAt(p, s) {
  if (!relief[s.id]) return null;
  const [type, label, item, amount] = relief[s.id];
  const built = p.builds.some((b) => b.type === type && distance(b, s) <= 32);
  const have = item === 'med' ? p.med : p.stock[item];
  return { type, label, item, amount, have, built };
}

// The caravan that reaches the ship determines its two signal flags.
// All switch combinations can be undone without losing supplies.
export function circuit(p, id) {
  const c = p.campaign;
  switch (id) {
    case 'depot':
      return { unit: 'кВт', target: 17, switches: [4, 7, 8, 11, 6] };
    case 'observatory':
      return { unit: 'кГц', target: 143, switches: [48, 57, 41, 26, 38] };
    case 'icebreaker': {
      const a = c.done.observatory === 'people' ? 1 : 2;
      const b = c.done.clinic === 'people' ? 4 : 8;
      return { unit: 'флаги', target: a + b, switches: [1, 2, 4, 8], flags: true };
    }
    case 'radio':
      return { unit: 'В', target: 48, switches: [12, 18, 7, 16, 11, 14] };
    default:
      return null;
  }
}
export const level = (dial, mask) => dial.switches.reduce((sum, n, i) => sum + (mask & (1 << i) ? n : 0), 0);
function canWork(p, s) {
  return atStation(p) === s && !loaded(p) && !p.campaign.done[s.id] && !prerequisite(p, s);
}
export function toggle(p, s, i) {
  if (!canWork(p, s)) return false;
  const dial = circuit(p, s.id);
  if (!dial || !Number.isInteger(i) || i < 0 || i >= dial.switches.length) return false;
  p.campaign.circuits[s.id] ^= 1 << i;
  return true;
}
export function startSurvey(p) {
  if (!canWork(p, station.quarry) || p.campaign.sample !== null) return false;
  markSite(p, 'quarry');
  p.campaign.sample = 0;
  return true;
}
export const balance = (p) => Object.values(p.campaign.done).filter((f) => f === 'people').length;
export function jointNeeds(p) {
  const people = balance(p);
  const gaps = [];
  if (people < 3 || people > 5) gaps.push('от 3 до 5 постов помощи из 8');
  if (!['bench', 'tent', 'still'].every((type) => p.builds.some((b) => b.type === type)))
    gaps.push('верстак, укрытие и очиститель');
  if (p.campaign.runs < 2) gaps.push('2 межрайонных заказа');
  return gaps.join(' · ');
}
export function readyAt(p, s) {
  if (!canWork(p, s)) return false;
  const r = reliefAt(p, s);
  if (r) return r.built || r.have >= r.amount;
  const dial = circuit(p, s.id);
  if (dial) return level(dial, p.campaign.circuits[s.id]) === dial.target;
  if (s.id === 'quarry') return p.campaign.sample >= 5;
  return s.id === 'dam';
}
export function resolveSite(p, s, choice, time = 0) {
  if (!readyAt(p, s)) return false;
  if (choice !== 'people' && choice !== 'works' && !(choice === 'joint' && s.id === 'dam' && !jointNeeds(p)))
    return false;
  const c = p.campaign,
    r = reliefAt(p, s);
  if (r && !r.built) {
    if (r.item === 'med') p.med -= r.amount;
    else p.stock[r.item] -= r.amount;
  }
  c.done[s.id] = choice;
  if (s.id === 'dam') c.damTime = time;
  if (s.id === 'quarry') c.sample = null;
  if (c.active === s.id) c.active = null;
  c.points++;
  p.marks += s.id === 'dam' ? 200 : 60;
  return true;
}

export function postSupply(p, s) {
  const c = p.campaign;
  const full = c.done.dam === 'joint';
  return {
    clinic: full || c.done[s.id] === 'people' || c.done.dam === 'people',
    stores: full || c.done[s.id] === 'works' || c.done.dam === 'works',
    delay: full ? 120 : 180,
  };
}
export const blockaded = (p, id) => p.community?.control[id] === 'ash';
export function resupply(p, s, t) {
  const c = p.campaign;
  if (blockaded(p, s.id) || atStation(p) !== s || !c.done[s.id] || c.nextStock[s.id] > t) return false;
  const { clinic, stores, delay } = postSupply(p, s);
  if (clinic) {
    p.flask = 1;
    p.med++;
    p.hp = Math.min(100, p.hp + 35);
  }
  if (stores) {
    p.stock.metal += 2;
    p.stock.wood += 3;
    give(p, 'rounds');
  }
  c.nextStock[s.id] = t + delay;
  return true;
}

// Only friendly posts issue contracts. Lock in the fee and deadline on
// pickup so that new allies, training and reloading cannot reroll the job.
export function offer(p, s, destinationId) {
  const c = p.campaign;
  if (blockaded(p, s.id) || !c.done[s.id] || c.delivery) return null;
  const others = sites.filter((a) => c.done[a.id] && a !== s && !blockaded(p, a.id));
  if (!others.length) return null;
  const dest = destinationId
    ? others.find((q) => q.id === destinationId)
    : others[(c.runs + sites.indexOf(s)) % others.length];
  if (!dest) return null;
  const metres = distance(s, dest),
    transfer = dest.island !== s.island;
  const item = ['cloth', 'wood', 'metal'][(c.runs + sites.indexOf(dest)) % 3];
  const fee = Math.round((45 + metres * 0.055 + (transfer ? 35 : 0)) * (1 + 0.2 * c.skills.trade));
  const limit = Math.ceil(50 + metres / (s.island || dest.island ? 6 : 11) + (transfer ? 90 : 0));
  return { from: s.id, to: dest.id, item, fee, limit };
}
export function dispatch(p, s, t, destinationId) {
  const job = offer(p, s, destinationId);
  if (!job || atStation(p) !== s || p.stock[job.item] < 2 || !markSite(p, job.to)) return false;
  p.stock[job.item] -= 2;
  p.campaign.delivery = { ...job, due: t + job.limit };
  return true;
}
export function deliver(p, s, t) {
  const c = p.campaign,
    job = c.delivery;
  if (blockaded(p, s.id) || !job || job.to !== s.id || atStation(p) !== s) return 0;
  const reward = job.fee + (t <= job.due ? 35 : 0);
  p.marks += reward;
  c.runs++;
  c.points++;
  c.delivery = null;
  if (c.active === s.id) c.active = null;
  return reward;
}
