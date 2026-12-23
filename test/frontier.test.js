import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { windfarm, turbines, restoreTurbine } from '../src/windfarm.js';
import { initDispatch } from '../src/dispatch.js';
import { outposts } from '../src/outposts.js';
import { mainland } from '../src/mainland.js';
import { sites } from '../src/campaign.js';
import { outpostGuards, fieldStock, portDocks, islandRects } from '../src/frontier.js';
import { routeRoad } from '../src/highway.js';
import { space } from '../src/traverse.js';
import { docks, fresh, plots } from '../src/expedition.js';
import { fleet } from '../src/fleet.js';
import { islands } from '../src/islands.js';
import { flats } from '../src/flats.js';
import { upland } from '../src/upland.js';
import { landRects } from '../src/geography.js';
import { restoreRoad } from '../src/restore.js';
import { initialCar, canDrive, drive } from '../src/road.js';

const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  },
  { get: (o, k) => o[k] || (() => {}) },
);
global.document = { createElement: () => ({ getContext: () => ctx }) };
const scene = new Scene();
const land = islands(scene),
  houses = flats(scene, plots),
  coast = upland(scene);
const blocks = [
  ...land.blocks,
  ...houses.blocks.slice(6),
  ...coast.blocks,
  ...landRects,
  ...islandRects,
  ...turbines,
];
const geo = space([...land.solids, ...houses.solids, ...coast.solids], houses.windows);
mainland(scene, geo);
windfarm(scene, geo);
outposts(scene, geo);
const camera = new PerspectiveCamera();
test('No post, spawn or field bundle is buried inside prop collision', () => {
  for (const a of [...sites, ...outpostGuards, ...fieldStock(geo)]) {
    assert.equal(geo.ground(a.x, a.z), 1.25, JSON.stringify(a));
  }
});
test('Every road destination can be reached through junctions supported by solid land', () => {
  for (const station of sites.filter((s) => !s.island)) {
    const path = routeRoad({ x: 0, z: 78 }, station);
    assert.ok(path.length > 20, station.id);
    for (const q of path) {
      assert.equal(geo.floor(q.x, q.z, 1.31, 0.01), 1.25, JSON.stringify(q));
      assert.ok(geo.clear(q.x, 1.25, q.z, 0.4), JSON.stringify(q));
    }
  }
});
for (const index of [0, 1])
  for (const dt of [1 / 60, 0.08]) {
    test(
      'Outlying harbours connect to market with working shore access, boat ' + index + ' step ' + dt,
      () => {
        const p = fresh(),
          ships = fleet(new Scene(), blocks, geo, () => {}, undefined, portDocks);
        initDispatch(p);
        const b = ships.boats[index];
        for (const dock of [portDocks[0], docks[0], ...portDocks, docks[0]]) {
          ships.board(b, p);
          ships.route(dock);
          let t = 0;
          for (; t < 145; t += dt) {
            if (!ships.path.length) break;
            ships.tick(p, t, dt, { gas: 1, turn: 0, brake: false }, camera);
            if (ships.path.length === 1 && Math.abs(b.speed) < 0.04 && ships.landing()) break;
          }
          assert.ok(
            t < 145 && ships.path.length,
            'route ' + JSON.stringify({ dock, t, x: b.x, z: b.z, speed: b.speed, path: ships.path }),
          );
          ships.leave(p);
          assert.ok(!p.driving && p.grounded && p.y === 0.7);
          assert.ok(Math.hypot(p.x - dock.x, p.z - dock.z) < 10);
        }
      },
    );
  }

test('Each wind turbine requires a repair on the platform and gives its perk once', () => {
  const p = { ...fresh(), campaign: { points: 0 }, stock: { metal: 6 } };
  for (const q of turbines) {
    assert.ok(!restoreTurbine(p));
    p.x = q.x;
    p.z = q.z + 1.2;
    p.y = 0.78;
    assert.equal(geo.ground(p.x, p.z), 0.78);
    assert.equal(restoreTurbine(p), q);
    assert.ok(!restoreTurbine(p));
  }
  assert.equal(p.stock.metal, 0);
  assert.equal(p.campaign.points, 3);
});

test('0.7 survivors and vehicles clear relocated supports and a formerly flooded shore', () => {
  const p = { ...fresh(), x: -6.76, z: 106.66, car: { ...initialCar(), x: 6.76, z: 106.66 } };
  assert.equal(geo.ground(p.x, p.z), null);
  assert.ok(!canDrive(p.car, geo, []));
  restoreRoad(p, geo);
  assert.equal(geo.ground(p.x, p.z), 1.25);
  assert.ok(canDrive(p.car, geo, []));
  const wet = { ...fresh(), x: 0, y: -0.9, z: 118, swimming: true };
  restoreRoad(wet, geo);
  assert.equal(wet.swimming, false);
  assert.equal(geo.ground(wet.x, wet.z), 1.25);
});

test('the first crossroads permits a controlled west turn from the market', () => {
  const car = initialCar();
  for (let frame = 0; frame < 280; frame++) {
    const right = car.z >= 84 && Math.sin(car.yaw) > -0.96 && car.x > -10;
    const hit = drive(car, 1 / 60, { gas: right ? 0 : 1, turn: right ? 1 : 0, brake: false }, geo);
    assert.equal(hit, 0, JSON.stringify(car));
  }
  assert.ok(car.x < -15, JSON.stringify(car));
});
