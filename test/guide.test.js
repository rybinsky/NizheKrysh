import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { guide } from '../src/guide.js';
import { fresh, plots, docks, give, radio } from '../src/expedition.js';
import { residentCare, shipyardKit } from '../src/life.js';
import { space, location } from '../src/traverse.js';
import { flats } from '../src/flats.js';
import { fleet } from '../src/fleet.js';
import { islands } from '../src/islands.js';
import { distance } from '../src/route.js';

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
const geo = space([...land.solids, ...houses.solids], houses.windows);
const world = () => ({
  items: [
    { x: 0, z: 51.6, y: 1.26, type: 'axe' },
    { x: -1.16, z: 45, y: 0.716, type: 'pistol' },
  ],
  cell: houses.loot.find((a) => distance(a, plots[3]) < 6 && a.floor === 1.25),
  people: [{ engineer: true, x: -37.8, y: 1.25, z: -4.35, hp: 0, name: 'Яков' }],
  medkit: shipyardKit(geo),
});
const testFleet = () => fleet(new Scene(), land.blocks.concat(houses.blocks.slice(6)), geo, () => {});
function check(p, w, s) {
  const route = guide(p, location(p, plots), w, houses, s);
  assert.ok(route.detail.length >= 25 && route.detail.length <= 40, route.detail);
  if (route.point) for (const axis of ['x', 'y', 'z']) assert.ok(Number.isFinite(route.point[axis]));
  return route;
}
test('Start hints follow the road, track pickups, and let players pass the whole tutorial', () => {
  const p = fresh(),
    w = world(),
    s = testFleet();
  assert.equal(check(p, w, s).label, 'Топор');
  give(p, 'axe');
  assert.equal(check(p, w, s).label, 'Пистолет');
  p.z = 45;
  give(p, 'pistol');
  assert.match(check(p, w, s).detail, /D вправо/);
  p.x = 1.9;
  assert.match(check(p, w, s).detail, /за штурвал/i);
  const skip = { ...fresh(), z: 42.4 };
  assert.equal(check(skip, w, s).label, 'Катер');
  skip.x = -2.1;
  assert.equal(check(skip, w, s).label, 'Моторка');
  skip.swimming = true;
  assert.match(check(skip, w, s).label, /Окно/);
});
test('Follow a real cutter to both berths, enter through the indicated window and deliver the battery', () => {
  const p = fresh(),
    w = world(),
    s = testFleet(),
    cam = new PerspectiveCamera(54, 1, 0.045, 1100);
  for (const i of [1, 2]) {
    s.board(s.boats[0], p);
    assert.match(check(p, w, s).detail, /F .*W/);
    s.route(docks[i]);
    assert.match(check(p, w, s).detail, /Держи W/);
    let arrived = false;
    for (let frame = 0; frame < 600; frame++) {
      s.tick(p, frame * 0.08, 0.08, { gas: 1, turn: 0, brake: false }, cam);
      const hint = check(p, w, s);
      if (hint.detail.includes('Высадись')) {
        assert.ok(s.landing());
        assert.ok(distance(hint.point, docks[i]) < 11);
        arrived = true;
        break;
      }
    }
    assert.ok(arrived);
    s.leave(p);
    if (i === 1) {
      const hint = check(p, w, s);
      const window = houses.windows.find((a) => distance(a, hint.point) < 0.01 && a.level === 0);
      assert.equal(window.building, 3);
      assert.equal(window.nz, 1);
      assert.equal(window.level, 0);
      Object.assign(p, { x: window.x, y: window.floor, z: window.z + 0.89 });
      assert.match(check(p, w, s).detail, /Выбей/);
      houses.breakPane(window);
      assert.match(check(p, w, s).detail, /Перелезь/);
      assert.ok(geo.vault(p, window));
      geo.walk(p, { f: 0, h: 0 }, 0.6, 0);
      assert.equal(distance(check(p, w, s).point, w.cell), 0);
      give(p, 'cell');
      assert.equal(check(p, w, s).label, 'Выход');
      assert.ok(geo.vault(p, window));
      geo.walk(p, { f: 0, h: 0 }, 0.6, 0);
      assert.match(check(p, w, s).label, /Катер|Моторка/);
    } else {
      assert.equal(distance(check(p, w, s).point, radio), 0);
      p.stage = 2;
      assert.equal(check(p, w, s).point, null);
    }
  }
});
test('A player without supplies can collect the floor kit by Yakov and then rescue him', () => {
  const w = world(),
    m = w.medkit;
  const p = { ...fresh(), x: -36.8, z: -5.12, med: 0 };
  assert.ok(geo.clear(m.x, m.floor, m.z));
  assert.equal(geo.floor(m.x, m.z, m.floor + 0.02), m.floor);
  const visible = (a, y) => {
    const dx = a.x - p.x,
      dy = y - p.y - 1.49,
      dz = a.z - p.z,
      d = Math.hypot(dx, dy, dz);
    return !geo.ray({ x: p.x, y: p.y + 1.49, z: p.z }, { x: dx / d, y: dy / d, z: dz / d }, d - 0.09);
  };
  assert.ok(visible(m, m.y + 0.19) && distance(p, m) < 2.01);
  const care = residentCare(w.people, m);
  assert.equal(check(p, w, {}).label, 'Аптечка');
  assert.equal(care.aid(p, visible), undefined);
  give(p, 'med');
  m.taken = true;
  assert.equal(check(p, w, {}).label, 'Яков');
  care.aid(
    p,
    visible,
    () => {},
    () => {},
  )[1]();
  assert.equal(p.rescued, true);
  assert.equal(check(p, w, {}).label, 'Батарея');
});
