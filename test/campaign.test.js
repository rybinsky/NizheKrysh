import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/expedition.js';
import { initCamp } from '../src/camp.js';
import { initDispatch } from '../src/dispatch.js';
import {
  campaignGoal,
  campaignTick,
  campaignProgress,
  initCampaign,
  atStation,
  markSite,
  resolveSite,
  startSurvey,
  station,
  circuit,
  level,
  toggle,
  readyAt,
  prerequisite,
  completed,
  jointNeeds,
  offer,
  dispatch,
  deliver,
  resupply,
  train,
  postSupply,
} from '../src/campaign.js';

function start() {
  const p = fresh();
  initCamp(p);
  initDispatch(p);
  initCampaign(p);
  return p;
}
function restore(p) {
  const copy = JSON.parse(JSON.stringify(p));
  initDispatch(copy, true);
  initCamp(copy);
  initCampaign(copy);
  return copy;
}
function visit(p, s) {
  p.x = s.x;
  p.z = s.z + 1;
}
function solve(p, s) {
  const d = circuit(p, s.id);
  let mask = 0;
  while (mask < 1 << d.switches.length && level(d, mask) !== d.target) mask++;
  assert.ok(mask < 1 << d.switches.length, s.label + ' has no solution');
  d.switches.forEach((n, i) => {
    if (mask & (1 << i)) assert.ok(toggle(p, s, i));
  });
  assert.ok(readyAt(p, s));
}

test('regional routing preserves old calls and cannot strand a ferry passenger or cargo', () => {
  const p = start();
  delete p.campaign;
  p.job = 'water';
  p.delivered = 1;
  const q = restore(p);
  assert.equal(campaignGoal(q), null);
  assert.equal(q.job, 'water');
  assert.equal(q.delivered, 1);
  q.passenger = true;
  assert.equal(markSite(q, 'mill'), false);
  q.passenger = false;
  q.freight = 1;
  assert.equal(markSite(q, 'clinic'), false);
  q.freight = 0;
  q.trackRoad = true;
  assert.ok(markSite(q, 'clinic'));
  assert.equal(q.trackRoad, false);
  assert.deepEqual(campaignGoal(q).dock, { x: 340, z: -224 });
  assert.equal(campaignGoal(restore(q)).id, 'clinic');
  assert.ok(markSite(q, null));
  assert.equal(campaignGoal(q), null);
});

test('actual local structures substitute for a single supply donation, out-of-reach interaction is rejected', () => {
  const p = start(),
    s = station.mill;
  p.stock.wood = 5;
  assert.equal(resolveSite(p, s, 'people'), false);
  visit(p, s);
  for (const blocked of ['driving', 'swimming', 'roll', 'transition']) {
    p[blocked] = true;
    assert.equal(atStation(p), undefined);
    p[blocked] = false;
  }
  assert.ok(resolveSite(p, s, 'people'));
  assert.equal(p.stock.wood, 0);
  assert.equal(resolveSite(p, s, 'works'), false);
  assert.equal(p.campaign.points, 1);
  assert.equal(resupply(p, s, 10), true);
  assert.equal(resupply(restore(p), s, 189), false);
  assert.equal(resupply(p, s, 190), true);
  p.med = 1;
  visit(p, station.clinic);
  p.builds.push({ type: 'tent', x: p.x - 50, z: p.z });
  assert.equal(readyAt(p, station.clinic), false);
  p.builds[0].x += 30;
  assert.equal(resolveSite(p, station.clinic, 'works'), true);
  assert.equal(p.med, 1);
});

test('field sensor needs five uninterrupted seconds on foot and a return to the quarry', () => {
  const p = start(),
    s = station.quarry;
  visit(p, s);
  assert.equal(startSurvey(p), false);
  p.campaign.done.mill = 'works';
  assert.ok(startSurvey(p));
  campaignTick(p, 5);
  assert.equal(p.campaign.sample, 0);
  p.z += 45;
  campaignTick(p, 4);
  assert.match(campaignProgress(p, 4), /4\/5/);
  p.speed = 1;
  campaignTick(p, 1);
  assert.equal(p.campaign.sample, 0);
  p.speed = 0;
  campaignTick(p, 5);
  assert.equal(resolveSite(p, s, 'people'), false);
  const q = restore(p);
  visit(q, s);
  assert.ok(resolveSite(q, s, 'people'));
  assert.equal(q.campaign.sample, null);
});

test('every pair of island decisions gives a different solvable icebreaker signal', () => {
  const targets = new Set();
  for (const observatory of ['works', 'people']) {
    for (const clinic of ['works', 'people']) {
      const p = start();
      visit(p, station.icebreaker);
      assert.equal(toggle(p, station.icebreaker, 0), false);
      p.campaign.done = { observatory, clinic };
      targets.add(circuit(p, 'icebreaker').target);
      solve(p, station.icebreaker);
      assert.ok(resolveSite(restore(p), station.icebreaker, 'people'));
    }
  }
  assert.equal(targets.size, 4);
});

test('all three districts can precede buoy activation and the dam decision changes all post services', () => {
  const p = start();
  p.stock.wood = 5;
  p.stock.cloth = 4;
  p.med = 2;
  for (const id of ['depot', 'garden', 'observatory', 'clinic', 'icebreaker', 'mill', 'quarry', 'radio']) {
    const s = station[id];
    visit(p, s);
    assert.equal(prerequisite(p, s), '');
    if (circuit(p, id)) solve(p, s);
    if (id === 'quarry') {
      assert.ok(startSurvey(p));
      p.z += 42;
      campaignTick(p, 5);
      visit(p, s);
    }
    assert.ok(resolveSite(p, s, completed(p) % 2 ? 'people' : 'works'));
  }
  assert.equal(completed(p), 8);
  visit(p, station.dam);
  assert.equal(resolveSite(p, station.dam, 'works'), false);
  p.evacuated = true;
  for (const outcome of ['people', 'works']) {
    const q = restore(p);
    assert.ok(resolveSite(q, station.dam, outcome));
    assert.equal(completed(q), 9);
    assert.ok(postSupply(q, station.depot)[outcome === 'people' ? 'clinic' : 'stores']);
    assert.equal(resolveSite(q, station.dam, 'joint'), false);
  }
  assert.equal(resolveSite(p, station.dam, 'joint'), false);
  p.builds = ['tent', 'still', 'bench'].map((type) => ({ type }));
  p.campaign.runs = 2;
  assert.equal(jointNeeds(p), '');
  assert.ok(resolveSite(p, station.dam, 'joint'));
  assert.deepEqual(postSupply(p, station.depot), { clinic: true, stores: true, delay: 120 });
});

test('a contract charges cargo once, keeps its fee on reload, and still pays after the deadline', () => {
  const p = start();
  const source = station.depot;
  visit(p, source);
  p.campaign.done = { depot: 'people', quarry: 'works', clinic: 'works' };
  const first = offer(p, source);
  assert.equal(dispatch(p, source, 1), false);
  p.stock[first.item] = 2;
  assert.ok(dispatch(p, source, 5));
  assert.equal(p.stock[first.item], 0);
  assert.equal(dispatch(p, source, 6), false);
  assert.equal(deliver(p, station[first.to], 7), 0);
  for (const late of [false, true]) {
    const q = restore(p);
    visit(q, station[first.to]);
    const t = q.campaign.delivery.due + Number(late);
    assert.equal(deliver(q, station[first.to], t), first.fee + (late ? 0 : 35));
    assert.equal(deliver(q, station[first.to], t), 0);
    assert.equal(q.campaign.points, 1);
    assert.notEqual(offer(q, source).to, first.to);
  }
});

test('specialisations require earned points, cap at three levels and benefit gameplay', () => {
  const p = start();
  p.campaign.done = { mill: 'people', depot: 'works' };
  const base = offer(p, station.mill).fee;
  assert.equal(train(p, 'aid'), false);
  p.campaign.points = 18;
  for (const skill of ['trail', 'aid', 'trade']) {
    for (let i = 1; i <= 3; i++) assert.ok(train(p, skill));
    assert.equal(train(p, skill), false);
  }
  assert.equal(p.campaign.points, 0);
  assert.ok(offer(p, station.mill).fee > base);
  p.speed = 6;
  p.energy = 40;
  campaignTick(p, 1);
  assert.equal(p.energy, 43.6);
  p.hp = 11;
  p.speed = 0;
  for (let i = 0; i < 50; i++) campaignTick(p, 1);
  assert.equal(p.hp, 70);
  p.hp = 0;
  campaignTick(p, 10);
  assert.equal(p.hp, 0);
});

test('a dispatcher can offer every restored destination, with no payment for a closed post', () => {
  const p = start();
  visit(p, station.mill);
  p.campaign.done = { mill: 'people', depot: 'works', clinic: 'people', garden: 'works' };
  for (const to of ['depot', 'clinic', 'garden']) {
    const q = restore(p);
    const offerHere = offer(q, station.mill, to);
    q.stock[offerHere.item] = 2;
    assert.ok(dispatch(q, station.mill, 5, to));
    assert.equal(q.campaign.delivery.to, to);
    assert.equal(q.stock[offerHere.item], 0);
  }
  assert.equal(offer(p, station.mill, 'dam'), null);
  assert.equal(offer(p, station.mill, 'mill'), null);
});
