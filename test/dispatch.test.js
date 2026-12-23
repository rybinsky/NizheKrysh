import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, docks } from '../src/expedition.js';
import {
  initDispatch,
  nearGoal,
  destination,
  transfer,
  radioOnline,
  count,
  loseLoad,
  select,
  raft,
  contract,
  beacon,
  filters,
} from '../src/dispatch.js';
import {
  initCamp,
  collect,
  craft,
  available,
  trade,
  hydrate,
  drink,
  build,
  dismantle,
  upgrade,
  useCamp,
} from '../src/camp.js';
const player = () => {
  const p = fresh();
  initCamp(p);
  initDispatch(p);
  return p;
};
const load = (p, at, t = 10) => transfer(p, { ...at, speed: 0, scale: 1 }, t);
test('0.6 saves preserve the battery mission and do not repeat earlier radio rewards', () => {
  for (const stage of [0, 1, 2]) {
    const p = { ...fresh(), stage };
    initCamp(p);
    initDispatch(p, true);
    assert.equal(p.job, stage === 2 ? 'medic' : 'radio');
    if (stage === 1) {
      assert.equal(radioOnline(p).amount, 100);
      assert.equal(p.job, 'medic');
    }
    assert.equal(radioOnline(p), undefined);
    assert.equal(p.marks, stage === 1 ? 160 : 60);
  }
});
test('rescue requires an actual slow approach and only pays once on return', () => {
  const p = player();
  assert.equal(transfer(p, { ...raft, speed: -2 }, 2), undefined);
  assert.equal(nearGoal(docks[0], destination(p)), false);
  load(p, raft);
  assert.ok(p.passenger);
  assert.equal(select(p, 'water'), false);
  assert.equal(load(p, raft), undefined);
  assert.equal(load(p, docks[0]).amount, 45);
  assert.equal(p.med, 2);
  assert.ok(p.medic);
  assert.equal(load(p, docks[0]), undefined);
  assert.equal(p.job, 'water');
  assert.ok(upgrade(p, 'armor'));
  assert.ok(!upgrade(p, 'armor'));
});
test('partial filter shipment survives a failed return, dead players lose only cargo still aboard', () => {
  const p = player();
  select(p, 'water');
  load(p, filters[0]);
  assert.equal(p.freight, 1);
  assert.equal(destination(p).x, filters[1].x);
  p.returning = true;
  load(p, docks[0]);
  assert.equal(p.delivered, 1);
  load(p, filters[1]);
  loseLoad(p);
  assert.equal(p.delivered, 1);
  assert.equal(p.freight, 0);
  const q = JSON.parse(JSON.stringify(p));
  initDispatch(q, true);
  load(q, filters[1]);
  assert.equal(q.cargo, 2);
  assert.equal(load(q, docks[0]).amount, 60);
  assert.ok(q.water);
});
test('complete the services in any order, then build the beacon and run timed supply jobs', () => {
  const p = player();
  p.stage = 1;
  radioOnline(p);
  select(p, 'water');
  for (const q of filters) load(p, q);
  assert.equal(p.freight, 2);
  load(p, docks[0]);
  assert.equal(count(p), 2);
  Object.assign(p.stock, { metal: 10, wood: 2, cloth: 3 });
  assert.ok(craft(p, 'coil', true));
  assert.equal(craft(p, 'transmitter', true), false);
  load(p, raft);
  load(p, docks[0]);
  assert.equal(p.job, 'final');
  assert.equal(craft(p, 'transmitter', false), false);
  assert.equal(load(p, beacon), undefined);
  assert.ok(craft(p, 'transmitter', true));
  assert.equal(load(p, beacon).amount, 150);
  assert.equal(p.job, 'supply');
  assert.equal(load(p, beacon), undefined);
  for (const [seconds, pay] of [
    [45, 65],
    [46, 45],
  ]) {
    const q = contract(p);
    load(p, q, 10);
    assert.equal(load(p, docks[0], 10 + seconds).amount, pay);
    assert.notEqual(contract(p), q);
  }
  assert.equal(p.runs, 2);
});
test('salvage, buying, selling and construction consume exactly their stated materials', () => {
  const p = player(),
    q = { x: p.x, y: p.y, z: p.z, type: 'wood' };
  assert.ok(collect(p, 0, q, 1));
  assert.ok(!collect(p, 0, q, 1));
  assert.equal(available(p, [q], 560).length, 0);
  assert.equal(available(p, [q], 561).length, 1);
  assert.equal(trade(p, 'metal', false), false);
  trade(p, 'metal');
  trade(p, 'metal');
  assert.equal(p.marks, 46);
  assert.equal(p.stock.wood, 4);
  assert.equal(build(p, { type: 'bench', error: 'blocked' }), false);
  const b = build(p, { ...q, type: 'bench', yaw: 0 });
  assert.equal(p.stock.wood, 0);
  assert.equal(dismantle(p, b), true);
  assert.equal(dismantle(p, b), false);
  assert.equal(p.stock.metal, 2);
  assert.equal(trade(p, 'metal', false), true);
  assert.equal(p.marks, 49);
});
test('camp water and rest have cooldowns, a full flask cannot be bought twice', () => {
  const p = player();
  hydrate(p, 360);
  drink(p);
  assert.equal(p.flask, 0);
  assert.ok(trade(p, 'drink'));
  assert.equal(trade(p, 'drink'), false);
  const a = { type: 'still' },
    b = { type: 'tent' };
  p.builds.push(a, b);
  p.hp = 40;
  p.thirst = 15;
  assert.ok(useCamp(p, a, 0));
  assert.equal(p.thirst, 100);
  assert.ok(useCamp(p, b, 1));
  assert.equal(p.hp, 75);
  assert.equal(useCamp(p, b, 2), undefined);
  assert.equal(p.thirst, 90);
});
