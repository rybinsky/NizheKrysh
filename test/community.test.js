import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/expedition.js';
import { initCamp } from '../src/camp.js';
import { initCampaign, station, markSite, resupply, offer } from '../src/campaign.js';
import { placement } from '../src/placement.js';
import { space } from '../src/traverse.js';
import { defend, reservePatrol, occupiers, crossesPlayer } from '../src/patrols.js';
import { height, setSurge } from '../src/hydrodynamics.js';
import {
  clearing,
  initCommunity,
  transferStore,
  consume,
  burden,
  kit,
  protection,
  assign,
  beginEvent,
  communityStep,
  conclude,
  prices,
  exchange,
  support,
  treaty,
  districts,
  corridor,
  openCorridor,
  postOwner,
  takePost,
  fortify,
  defense,
} from '../src/community.js';

function start() {
  const p = Object.assign(fresh(), { x: 38, z: 149.75 });
  initCamp(p);
  initCampaign(p);
  initCommunity(p);
  p.community.next = 1e6;
  p.stock = { wood: 15, metal: 7, cloth: 4 };
  p.food.meal = 4;
  return p;
}
const step = (p, t, roof = false) => communityStep(p, t, 1, roof, () => {});
const land = space([{ x: 0, z: 0, w: 1200, d: 1200, top: 1.25, bottom: -3 }]);
const house = (p, ...types) => {
  for (const type of types) p.builds.push({ ...clearing, type });
};
function attack(p, kind = 'raid', post) {
  const bots = [...reservePatrol, ...occupiers].map((o) => ({
    ...o,
    hp: 0,
    art: { root: { visible: false } },
  }));
  assert.ok(beginEvent(p, 10, kind, post));
  p.community.route = 'event';
  return { bots, tick: (t) => defend(p, t, land, bots, [{}, {}, {}, {}], () => {}) };
}
test('new expeditions and legacy saves gain provisions only once and can leave the settlement route', () => {
  const p = start();
  p.food.meal = 0;
  p.community.route = 'home';
  const copy = JSON.parse(JSON.stringify(p));
  initCommunity(copy, 900);
  assert.deepEqual(copy, p);
  assert.ok(markSite(copy, 'mill'));
  assert.equal(copy.community.route, null);
  copy.community.route = 'camp';
  assert.ok(markSite(copy, null));
  assert.equal(copy.community.route, null);
});
test('camp foundation ignores dormant raid reserves but a live combatant obstructs it', () => {
  const p = start(),
    bots = reservePatrol.map((q) => ({ ...q, hp: 0 }));
  assert.equal(placement(p, 'floor', 0, land, bots).error, '');
  bots[0].hp = 100;
  assert.match(placement(p, 'floor', 0, land, bots).error, /люди/);
});
test('fish and meat need a nearby hearth and each consume actual fuel', () => {
  const p = start();
  p.food.fish = 1;
  p.food.meat = 1;
  p.food.meal = 0;
  p.food.hunger = 22;
  p.x = 93;
  assert.ok(!consume(p, 'fish'));
  p.x = 38;
  assert.ok(consume(p, 'fish'));
  assert.ok(!consume(p, 'fish'));
  assert.ok(consume(p, 'meat'));
  assert.equal(p.stock.wood, 13);
  assert.equal(p.food.meal, 5);
  assert.ok(consume(p, 'meal'));
  assert.equal(p.food.hunger, 70);
  assert.ok(consume(p, 'meal'));
  assert.ok(!consume(p, 'meal'));
  assert.equal(p.food.meal, 3);
});
test('the bag and one trail companion increase carrying capacity, armour wears out on impact', () => {
  const p = start();
  p.stock.wood = 40;
  p.stock.cloth = 7;
  assert.ok(burden(p).slow < 1);
  assert.ok(assign(p, 0, 'follow'));
  assert.equal(burden(p).cap, 44);
  assert.ok(!assign(p, 1, 'follow'));
  assert.ok(!assign(p, 0, 'work'));
  assert.equal(p.food.meal, 3);
  assert.ok(kit(p, 'pack'));
  assert.ok(!kit(p, 'pack'));
  assert.equal(burden(p).cap, 72);
  assert.ok(kit(p, 'armor'));
  assert.equal(protection(p, 50), 23);
  assert.equal(p.gear.armor, 73);
  assert.equal(protection(p, 200), 127);
  assert.equal(protection(p, 50), 50);
});
test('only provisioned workers craft and recover at the shift boundary', () => {
  const p = start();
  house(p, 'floor');
  assert.ok(assign(p, 2, 'work'));
  const c = p.community;
  c.crew[2].hp = 20;
  step(p, 180);
  assert.equal(c.materials.wood, 0);
  assert.ok(transferStore(p, 'meal', true));
  assert.equal(c.materials.meal, 2);
  step(p, 360);
  assert.equal(c.materials.wood, 3);
  assert.equal(c.crew[2].hp, 60);
  assert.equal(c.materials.meal, 1);
  assert.ok(assign(p, 2, 'guard'));
  assert.equal(defense(p), 4);
  step(p, 540);
  assert.equal(c.materials.wood, 3);
  p.x = 80;
  assert.ok(!transferStore(p, 'wood', false));
});
test('stocks are local, scarce meals cost more, caravans discount the receiving market only', () => {
  const p = start();
  p.marks = 300;
  const meal = () => prices(p, 'market', 'meal');
  const initial = meal();
  for (let i = 0; i < initial.qty; i++) assert.ok(exchange(p, 'market', 'meal', true));
  assert.ok(!exchange(p, 'market', 'meal', true));
  assert.ok(meal().buy > initial.buy);
  step(p, 180);
  assert.equal(meal().qty, 2);
  assert.ok(exchange(p, 'market', 'meal', false));
  const ordinary = meal().buy;
  assert.ok(beginEvent(p, 181, 'drought'));
  assert.ok(meal().buy > ordinary);
  step(p, 280);
  assert.ok(!p.community.event);
  assert.equal(meal().buy, ordinary);
  const elsewhere = prices(p, 'garden', 'meal');
  assert.ok(beginEvent(p, 285, 'cache', 'market'));
  assert.ok(meal().buy < ordinary);
  assert.deepEqual(prices(p, 'garden', 'meal'), elsewhere);
});
test('a storm changes the same water samples used for buoyancy and spares sheltered people', () => {
  const p = start();
  beginEvent(p, 0, 'surge');
  p.swimming = true;
  step(p, 14);
  assert.equal(p.hp, 100);
  step(p, 17);
  assert.ok(p.hp < 100);
  p.swimming = false;
  const e = p.energy;
  step(p, 18, true);
  assert.equal(p.energy, e);
  const h = height(7, -11, 29);
  try {
    setSurge(1);
    assert.ok(Math.abs(height(7, -11, 29) - (h * 2.8 + 0.22)) < 1e-6);
  } finally {
    setSurge(0);
  }
});
test('when a raid is fought locally, it spawns once and pays once', () => {
  const p = start();
  house(p, 'floor');
  const { bots, tick } = attack(p);
  tick(54);
  assert.ok(!bots.some((o) => o.hp));
  tick(55);
  assert.equal(bots.filter((o) => o.hp).length, 3);
  bots[0].hp = 0;
  tick(58);
  assert.equal(bots[0].hp, 0);
  bots.forEach((o) => (o.hp = 0));
  tick(60);
  tick(61);
  conclude(p, 62, true);
  assert.equal(p.marks, 110);
  assert.equal(p.campaign.points, 1);
  assert.equal(p.community.victories, 1);
  assert.equal(p.community.route, null);
  assert.equal(p.community.event, null);
});
test('arriving just before expiry cannot save the warehouse', () => {
  const p = start();
  house(p, 'floor');
  p.community.materials.metal = 9;
  const { tick } = attack(p);
  p.x = 450;
  tick(60);
  p.x = 38;
  tick(159);
  tick(160);
  assert.equal(p.community.materials.metal, 4);
  assert.equal(p.community.route, null);
  assert.equal(p.marks, 60);
});
test('a captured post blocks trade and contracts and can be liberated before signing a treaty', () => {
  const p = start();
  p.campaign.done = { mill: 'people', garden: 'works' };
  const { bots, tick } = attack(p, 'siege', 'mill');
  tick(161);
  assert.equal(bots.filter((b) => b.hp && b.occupied === 'mill').length, 2);
  Object.assign(p, { x: station.mill.x, z: station.mill.z });
  assert.equal(postOwner(p, 'mill'), 'ash');
  assert.ok(!offer(p, station.mill));
  assert.ok(!resupply(p, station.mill, 170));
  assert.ok(!exchange(p, 'mill', 'wood', true));
  assert.ok(!takePost(p, 'mill', true));
  assert.ok(!beginEvent(p, 175, 'cache', 'mill'));
  assert.ok(!beginEvent(p, 175, 'siege', 'mill'));
  bots.forEach((b) => (b.hp = 0));
  assert.ok(takePost(p, 'mill', false));
  assert.equal(postOwner(p, 'mill'), 'people');
  assert.ok(exchange(p, 'mill', 'wood', true));
  assert.ok(fortify(p, 'mill'));
  assert.ok(fortify(p, 'mill'));
  p.x = 38;
  const second = attack(p, 'siege', 'mill');
  second.tick(161);
  assert.equal(postOwner(p, 'mill'), 'people');
});
test('a convoy requires a developed home, three recruits, a treaty, five posts and two victories; its reward survives reload', () => {
  const p = start();
  house(p, 'floor', 'wall', 'wall', 'roof', 'bench', 'tent', 'still');
  p.food.meal = 12;
  for (let i = 0; i < 3; i++) assert.ok(assign(p, i, 'follow'));
  assert.ok(support(p, 'people'));
  assert.ok(!treaty(p, 'people'));
  assert.ok(support(p, 'people'));
  assert.ok(treaty(p, 'people'));
  for (const id of districts) p.campaign.done[id] = 'people';
  assert.ok(!openCorridor(p));
  p.community.victories = 2;
  assert.ok(corridor(p).ready);
  p.community.control.mill = 'ash';
  assert.ok(!openCorridor(p));
  p.community.control.mill = 'people';
  assert.ok(openCorridor(p));
  const saved = JSON.parse(JSON.stringify(p));
  initCommunity(saved);
  assert.ok(!openCorridor(saved));
  assert.equal(saved.marks, 310);
  assert.equal(saved.campaign.points, 2);
  step(saved, 180);
  assert.deepEqual(saved.community.materials, { wood: 2, metal: 6, meal: 2, cloth: 0 });
});
test('a companion holds fire when the player steps into the shot, until they crouch or move clear', () => {
  const origin = { x: 0, y: 2.82, z: 6 },
    dir = { x: 0, y: 0, z: -1 };
  const p = { x: 0, y: 1.25, z: 4 };
  assert.ok(crossesPlayer(p, origin, dir, 9));
  assert.ok(!crossesPlayer({ ...p, duck: 1 }, origin, dir, 9));
  assert.ok(!crossesPlayer({ ...p, x: 0.6 }, origin, dir, 9));
  assert.ok(!crossesPlayer({ ...p, z: -5 }, origin, dir, 9));
  assert.ok(!crossesPlayer({ ...p, z: 7 }, origin, dir, 9));
});
