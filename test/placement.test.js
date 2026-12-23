import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { space, location } from '../src/traverse.js';
import { islands } from '../src/islands.js';
import { flats } from '../src/flats.js';
import { fresh, plots } from '../src/expedition.js';
import { stationBlockers } from '../src/dispatchArt.js';
import { placement, salvage, buildingBlock } from '../src/placement.js';

const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  },
  { get: (o, k) => o[k] || (() => {}) },
);
global.document = { createElement: () => ({ getContext: () => ctx }) };
const scene = new Scene(),
  land = islands(scene),
  houses = flats(scene, plots);
const city = () => space([...land.solids, ...houses.solids, ...stationBlockers], houses.windows);
const axe = { x: 0, y: 1.26, z: 51.6 };
const quarter = Math.PI / 2;

test('The first street has room for a full camp, a clear respawn and both future services', () => {
  const geo = city(),
    p = fresh();
  for (const [type, turn, x, z] of [
    ['bench', 0, 0, 53.25],
    ['tent', -1, -2.75, 56],
    ['still', 2, 0, 58.75],
  ]) {
    p.yaw = turn * quarter;
    const site = placement(p, type, 0, geo, [], [axe, ...salvage]);
    assert.equal(site.error, '');
    assert.deepEqual([site.x, site.z], [x, z]);
    assert.ok(Math.abs(Math.sin(site.yaw) - Math.sin(-p.yaw)) < 1e-8);
    assert.ok(Math.abs(Math.cos(site.yaw) - Math.cos(p.yaw)) < 1e-8);
    geo.add(buildingBlock(site));
    assert.ok(placement(p, type, 0, geo).error);
    assert.ok(geo.clear(p.x, p.y, p.z));
  }
  assert.ok(placement({ ...p, yaw: quarter }, 'tent', 0, geo).error);
  assert.ok(placement({ ...p, x: 2.75, yaw: -quarter }, 'still', 0, geo).error);
});

test('Rotation changes the footprint, not the snapped position or its height', () => {
  const geo = city(),
    p = fresh();
  for (const type of ['bench', 'still', 'tent']) {
    const a = placement(p, type, 0, geo);
    const b = placement(p, type, 5, geo);
    assert.equal(a.error, '');
    assert.equal(b.error, '');
    assert.equal(b.yaw, quarter);
    const left = buildingBlock(a),
      right = buildingBlock(b);
    assert.deepEqual(right, { ...left, w: left.d, d: left.w });
  }
});

test('Building across four grid cells obstructs movement, bullets and floor queries until removed', () => {
  const geo = space([]);
  const block = buildingBlock({ x: -6, y: 1.25, z: 6, type: 'tent', yaw: quarter });
  const aim = () => geo.ray({ x: -6, y: 2, z: 2 }, { x: 0, y: 0, z: 1 }, 8);
  for (let i = 0; i < 2; i++) {
    assert.equal(geo.add(block), block);
    geo.add(block);
    assert.equal(aim().solid, block);
    for (const x of [-6.75, -5.25])
      for (const z of [5.25, 6.75]) {
        assert.equal(geo.nearby(x, z).filter((o) => o === block).length, 1);
        assert.equal(geo.floor(x, z, 4), block.top);
        assert.equal(geo.clear(x, 1.25, z), false);
      }
    assert.ok(geo.remove(block));
    assert.equal(geo.remove(block), false);
    assert.equal(aim(), null);
    for (const x of [-6.75, -5.25])
      for (const z of [5.25, 6.75]) {
        assert.ok(geo.clear(x, 1.25, z));
        assert.equal(geo.floor(x, z, 4), -Infinity);
        assert.equal(geo.nearby(x, z).length, 0);
      }
  }
});

test('Reject blocked or unsupported sites, the dock, residents, loose items and interior rooms', () => {
  const geo = city(),
    p = fresh();
  const probe = (overrides = {}, crowd = [], items = []) =>
    placement({ ...p, ...overrides }, 'bench', 0, geo, crowd, items).error;
  for (const o of [
    { swimming: true },
    { driving: true },
    { grounded: false },
    { x: 0, z: 45, y: 0.7 },
    { x: 0, z: 49 },
    { x: 10, z: 50.48 },
    { x: -12, z: 62 },
    { x: 12, z: 70.5 },
  ])
    assert.ok(probe(o), JSON.stringify(o));
  const point = { x: 0.77, z: 53.49, y: 1.25 };
  assert.ok(probe({}, [point]));
  assert.ok(probe({}, [], [point]));
  assert.equal(probe({}, [], [{ ...point, taken: true }]), '');
  // A narrow off-axis post evades both a centre ray and corner samples.
  const post = geo.add({ x: 0.83, z: 53.72, w: 0.08, d: 0.08, bottom: 1.25, top: 1.42 });
  assert.ok(probe());
  geo.remove(post);
  assert.equal(probe(), '');
});

test('Supplies are reachable, supported and clear of props, including after the clinic opens', () => {
  const geo = city();
  assert.ok(salvage.length >= 30 && salvage.length <= 40);
  const street = new Set();
  const interiors = new Set();
  for (const a of salvage) {
    const { x, y, z, type } = a;
    assert.ok(geo.clear(x, y, z, 0.53), JSON.stringify(a));
    assert.ok(Math.abs(y - geo.floor(x, z, y + 0.04, 0)) < 0.01);
    if (Math.hypot(x, z - 56) < 7 && z < 56) street.add(type);
    const room = location(a, plots);
    if (room) interiors.add(room.house.id);
    for (const b of salvage)
      if (a !== b && Math.abs(y - b.y) < 1) assert.ok(Math.hypot(x - b.x, z - b.z) > 1);
  }
  assert.deepEqual([...street].sort(), ['cloth', 'metal', 'wood']);
  assert.equal(interiors.size, 16);
});
