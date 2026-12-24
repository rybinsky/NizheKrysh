import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { fresh } from '../src/expedition.js';
import { initCamp, build, dismantle, useCamp, sheltered, demolitionError } from '../src/camp.js';
import { placement, buildingBlocks, closestCamp } from '../src/placement.js';
import { deck, eave, quarter, tile, bay } from '../src/house.js';
import { space } from '../src/traverse.js';
import { campArt } from '../src/campArt.js';

const land = { x: 38, z: 147, w: 40, d: 40, top: 1.25, bottom: -3 };
const supplies = { wood: 90, metal: 80, cloth: 10 };
function yard(saved) {
  const p = saved || { ...fresh(), x: land.x, z: land.z + 2.75, stock: { ...supplies } };
  initCamp(p);
  const geo = space([land]),
    blocks = new Map();
  function install(b) {
    blocks.set(b, buildingBlocks(b).map(geo.add));
    return b;
  }
  p.builds.forEach(install);
  function add(type, rotation = 0) {
    const site = placement(p, type, rotation, geo);
    assert.equal(site.error, '', JSON.stringify(site));
    const b = build(p, site);
    assert.ok(b);
    return install(b);
  }
  function remove(b) {
    assert.equal(dismantle(p, b), true);
    blocks.get(b).forEach((o) => assert.ok(geo.remove(o)));
    assert.equal(dismantle(p, b), false);
  }
  function stand(floor) {
    Object.assign(p, { x: floor.x, y: floor.y + deck, z: floor.z });
  }
  return { p, geo, add, remove, stand };
}

test('A foundation extends in four directions, shares edges and does not drift across cells', () => {
  const { p, geo, add, remove, stand } = yard();
  assert.ok(placement(p, 'door', 0, geo).error);
  const floor = add('floor');
  assert.deepEqual([floor.x, floor.z], [38, 147]);
  stand(floor);
  for (let i = 0; i < 4; i++) {
    p.yaw = quarter * i;
    const q = add('floor');
    assert.equal(q.x, floor.x + tile * Math.round(Math.sin(p.yaw)));
    assert.equal(q.z, floor.z - tile * Math.round(Math.cos(p.yaw)));
    assert.equal(geo.floor(q.x, q.z), q.y + deck);
    const partition = add('wall');
    stand(q);
    p.yaw += Math.PI;
    const repeat = placement(p, 'door', 0, geo);
    assert.match(repeat.error, /занят/);
    assert.equal(build(p, { ...repeat, error: '' }), false);
    assert.equal(geo.clear(partition.x, p.y, partition.z), false);
    remove(q);
    assert.ok(geo.floor(q.x, q.z) === land.top);
    assert.ok(demolitionError(p, floor));
    remove(partition);
    stand(floor);
  }
  remove(floor);
  assert.deepEqual(p.stock, supplies);
});

test('Supports must remain in place until unloaded and all construction costs are refundable', () => {
  const { p, geo, add, remove, stand } = yard();
  const floor = add('floor');
  stand(floor);
  const north = add('wall');
  assert.match(placement(p, 'roof', 0, geo).error, /две стены/);
  const east = add('window', -1),
    roof = add('roof');
  assert.equal(sheltered(p), true);
  assert.equal(sheltered({ ...p, x: p.x + tile }), false);
  assert.equal(sheltered({ ...p, y: roof.y + 1 }), false);
  assert.equal(dismantle(p, floor), false);
  assert.equal(dismantle(p, north), false);
  assert.match(demolitionError(p, east), /крышу/);
  assert.equal(geo.clear(p.x, p.y, p.z), true);
  assert.equal(geo.clear(p.x, p.y + eave - 1.6, p.z), false);
  p.pitch = 0.79;
  assert.equal(closestCamp(p, geo), roof);
  p.pitch = -1.1;
  assert.equal(closestCamp(p, geo), floor);
  p.pitch = -0.11;
  assert.equal(closestCamp(p, geo), north);
  const west = add('wall', 1);
  const south = add('door', 2);
  assert.deepEqual(p.stock, { wood: 77, metal: 75, cloth: 10 });
  remove(west);
  remove(east);
  remove(roof);
  assert.equal(sheltered(p), false);
  remove(north);
  remove(south);
  remove(floor);
  assert.deepEqual(p.stock, supplies);
});

test('A sliding door blocks movement, sight and shots, opens in place and restores open', () => {
  for (const turn of [0, 1, 2, 3]) {
    const { p, geo, add, stand } = yard();
    const floor = add('floor');
    stand(floor);
    const door = add('door', turn);
    p.yaw = Math.PI - door.yaw;
    const dir = { x: Math.sin(p.yaw), y: 0, z: -Math.cos(p.yaw) };
    const origin = { ...p, y: p.y + 1.4 };
    assert.equal(geo.ray(origin, dir, 5).solid.owner, door);
    assert.equal(closestCamp(p, geo), door);
    const walk = () => {
      for (let i = 0; i < 60; i++) geo.walk(p, { f: 1, h: 0 }, 1 / 60, i / 60);
    };
    walk();
    assert.ok(Math.hypot(p.x - floor.x, p.z - floor.z) < tile / 2);
    useCamp(p, door, 0);
    assert.equal(geo.ray(origin, dir, 5), null);
    assert.equal(geo.clear(door.x, door.y, door.z), true);
    assert.equal(closestCamp(p, geo), door);
    assert.match(useCamp(p, door, 0), /Освободи/);
    assert.equal(door.open, true);
    const revived = yard(JSON.parse(JSON.stringify(p)));
    assert.equal(revived.geo.ray(origin, dir, 5), null);
    walk();
    assert.ok(Math.hypot(p.x - floor.x, p.z - floor.z) > tile / 2);
    assert.equal(p.y, land.top);
    assert.match(useCamp(p, door, 0, [{ ...door, hp: 100 }]), /Освободи/);
    useCamp(p, door, 0);
    assert.equal(door.open, false);
    assert.equal(geo.clear(door.x, door.y, door.z), false);
  }
});

test('A window is real cover at the jambs, sill and header, with a clear firing aperture', () => {
  const { p, geo, add, remove, stand } = yard();
  stand(add('floor'));
  const window = add('window', -1);
  p.yaw = quarter;
  assert.equal(closestCamp(p, geo), window);
  const ray = (h, z = 0) => geo.ray({ x: p.x, y: p.y + h, z: p.z + z }, { x: 1, y: 0, z: 0 }, 4);
  assert.equal(ray(1.5), null);
  assert.equal(ray(1.5, 1.3).solid.owner, window);
  assert.equal(ray(0.8).solid.owner, window);
  assert.equal(ray(2.4).solid.owner, window);
  assert.equal(geo.clear(window.x, p.y, window.z), false);
  remove(window);
  assert.equal(ray(1.5, 1.3), null);
  assert.equal(geo.clear(window.x, p.y, window.z), true);
});

test('The path through the doorway stays clear regardless of construction order', () => {
  const { p, geo, add, stand, remove } = yard();
  stand(add('floor'));
  const b = add('bench');
  assert.match(placement(p, 'door', 0, geo).error, /входа/);
  remove(b);
  add('door');
  assert.match(placement(p, 'bench', 0, geo).error, /проход/);
  p.yaw = Math.PI;
  assert.equal(placement(p, 'bench', 0, geo).error, '');
});

test('The three camp recipes still work on dry land and fit under a finished roof', () => {
  for (const type of ['bench', 'tent', 'still']) {
    const { p, geo, add, remove, stand } = yard();
    const old = add(type);
    assert.equal(old.y, land.top);
    remove(old);
    const floor = add('floor');
    stand(floor);
    const a = add('wall'),
      b = add('wall', 1),
      roof = add('roof');
    p.z += 1.4;
    const prop = add(type);
    assert.equal(prop.y, floor.y + deck);
    p.z -= 0.1;
    assert.equal(closestCamp(p, geo), prop);
    remove(roof);
    remove(a);
    remove(b);
    assert.equal(dismantle(p, floor), false);
    remove(prop);
    remove(floor);
    assert.deepEqual(p.stock, supplies);
  }
});

test('Blocked foundations, the shore and off-grid free-floating parts cost nothing', () => {
  const { p, geo } = yard();
  const obstruction = geo.add({ x: 38.5, z: 147, w: 0.1, d: 0.1, bottom: land.top, top: land.top + 2 });
  assert.equal(build(p, placement(p, 'floor', 0, geo)), false);
  geo.remove(obstruction);
  assert.ok(placement(p, 'floor', 0, geo, [land]).error);
  assert.ok(placement(p, 'floor', 0, geo, [], [land]).error);
  assert.ok(placement({ ...p, z: 131 }, 'floor', 0, geo).error);
  assert.equal(build(p, { type: 'wall', x: 38, y: 1.45, z: 147, yaw: 0 }), false);
  assert.deepEqual(p.stock, supplies);
});

test('House art batches boards, preserves grain and dirt, reuses previews and animates only the leaf', () => {
  global.document = {};
  try {
    const { p, add, stand } = yard();
    stand(add('floor'));
    add('window');
    add('wall', 1);
    const door = add('door', 2);
    add('roof');
    const scene = new Scene(),
      art = campArt(scene);
    art.sync(p, []);
    const camp = scene.children[0],
      buildings = camp.children[0];
    for (const [i, b] of p.builds.entries()) {
      const model = buildings.children[i];
      assert.ok(model.children.length <= 8);
      assert.ok(model.children.some((q) => q.material?.map && q.geometry.attributes.color));
      art.preview(b.type, b, true);
      const count = camp.children.length;
      art.preview(b.type, b, false);
      assert.equal(count, camp.children.length);
    }
    const leaf = buildings.children[3].children.find((o) => o.isGroup);
    useCamp(p, door, 0);
    art.tick(1, 0.05, p);
    assert.ok(leaf.position.x > 0 && leaf.position.x < bay);
    art.tick(2, 0.5, p);
    assert.ok(leaf.position.x >= bay);
    art.sync(p, []);
    assert.ok(buildings.children[3].children.find((o) => o.isGroup).position.x >= bay);
    art.preview(null);
  } finally {
    delete global.document;
  }
});
