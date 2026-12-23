import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene } from 'three';
import { islands } from '../src/islands.js';
import { flats } from '../src/flats.js';
import { fresh, plots, docks } from '../src/expedition.js';
import { space } from '../src/traverse.js';
import { fleet } from '../src/fleet.js';

const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  },
  { get: (o, k) => o[k] || (() => {}) },
);
global.document = { createElement: () => ({ getContext: () => ctx }) };

const scene = new Scene(),
  camera = new PerspectiveCamera(54, 1, 0.045, 1100);
const land = islands(scene),
  houses = flats(scene, plots);
const blocks = land.blocks.concat(houses.blocks.slice(6));
const geo = space(land.solids.concat(houses.solids), houses.windows);

import { start, steer } from '../src/route.js';
import { driveHull, floatHull } from '../src/hydrodynamics.js';
for (const index of [0, 1])
  for (const dt of [1 / 60, 1 / 30, 0.08])
    for (const engine of [false, true])
      test(`Loaded vessel ${index} at dt=${dt}, upgraded=${engine} visits all docks`, () => {
        const p = { ...fresh(), freight: 2, engine, armor: engine };
        const port = fleet(new Scene(), blocks, geo, () => {});
        const b = port.boats[index];
        let t = 0;
        for (const i of [1, 2, 0, 2, 1, 0]) {
          port.board(b, p);
          port.route(docks[i]);
          const end = t + 40;
          for (; t < end; t += dt) {
            assert.ok(port.path.length, 'No course or collision toward ' + i + ' from ' + b.x + ', ' + b.z);
            port.tick(p, t, dt, { gas: 1, turn: 0, brake: false }, camera);
            if (port.path.length === 1 && Math.abs(b.speed) < 0.04 && port.landing()) break;
          }
          assert.ok(t < end, 'Stuck toward ' + i + ' at ' + b.x + ', ' + b.z);
          assert.equal(b.freight, 2);
          const y = b.y;
          port.leave(p);
          assert.equal(b.freight, 0);
          assert.equal(b.y, y);
          assert.ok(p.grounded && !p.driving && !p.swimming);
          assert.ok(Math.abs(p.x - docks[i].x + 5) < 2.5 && Math.abs(p.z - docks[i].z) < 6);
        }
      });

test('Freight increases draft, runout and inertia. The motor improves acceleration', () => {
  for (const scale of [1, 0.55]) {
    const empty = { ...start(), scale },
      cargo = { ...empty, freight: 2 },
      refit = { ...cargo, engine: true };
    for (const b of [empty, cargo, refit]) for (let i = 0; i < 120; i++) driveHull(b, 1, 0, 1 / 60, false);
    assert.ok(cargo.speed < empty.speed && refit.speed > cargo.speed);
    empty.speed = cargo.speed = 9;
    for (const b of [empty, cargo]) driveHull(b, 0, 0, 0.08, true);
    assert.ok(cargo.speed > empty.speed);
    for (const b of [empty, cargo]) {
      b.speed = b.accel = 0;
      b.sum = 0;
      for (let i = 0; i < 900; i++) {
        floatHull(b, i / 30, 1 / 30);
        if (i >= 300) b.sum += b.y / 600;
      }
    }
    assert.ok(Math.abs(empty.sum - cargo.sum - (scale === 1 ? 0.08 : 0.12)) < 0.002);
  }
});
test('Fenders halve the impact transmitted to the crew without penetrating the pier', () => {
  const bare = { ...start(), z: 4.35, speed: 14, freight: 2 },
    padded = { ...bare, armor: true };
  for (const b of [bare, padded]) {
    assert.ok(steer(b, 0, 0, 0.08, [{ x: 0, z: -0.5, w: 13, d: 1 }], false));
    assert.ok(b.z >= 4.3 && b.speed < 0);
  }
  assert.ok(Math.abs(padded.impulse / bare.impulse - 0.5) < 0.001);
  assert.ok(Math.abs(padded.speed) < Math.abs(bare.speed));
});
test('Open-water rescue, filter pickups, cargo swap and return to market in both starting boats', () => {
  const pickup = [
    { x: 14, z: 27 },
    { x: -14, z: 27 },
    { x: -37, z: 34 },
  ];
  const requests = [
    { x: -62, z: 33 },
    { x: 22, z: -18 },
    { x: -30, z: -33 },
    { x: 49, z: -20 },
    { x: 4, z: 20 },
  ];
  for (const index of [0, 1]) {
    const port = fleet(new Scene(), blocks, geo, () => {});
    const b = port.boats[index];
    const p = { ...fresh(), armor: true, engine: true, freight: 0 };
    let t = 0;
    const dt = 0.08;
    function go(target) {
      port.route(target);
      const end = t + 40;
      for (; t < end; t += dt) {
        assert.ok(port.path.length, 'No route to ' + JSON.stringify(target));
        port.tick(p, t, dt, { gas: 1, turn: 0, brake: false }, camera);
        const range = Math.hypot(b.x - target.x, b.z - target.z);
        if (
          port.path.length === 1 &&
          Math.abs(b.speed) < 0.04 &&
          (target === docks[0] ? port.landing() : range < (index === 0 ? 6.9 : 5))
        ) {
          if (target !== docks[0]) assert.ok(range >= (index === 0 ? 5.8 : 3.9));
          port.cancelRoute();
          return;
        }
      }
      assert.fail('Failed to reach ' + JSON.stringify(target));
    }
    port.board(b, p);
    port.route(pickup[0]);
    port.route(pickup[0]);
    assert.equal(port.path.length, 0);
    port.route(pickup[0]);
    port.tick(p, 0, dt, { gas: 0, turn: 1, brake: false }, camera);
    assert.equal(port.path.length, 0);
    for (let i = 0; i < pickup.length; i++) {
      go(pickup[i]);
      p.freight = i;
    }
    go(docks[0]);
    assert.ok(b.fenders.visible);
    const cases = b.mesh.getObjectByName('Freight');
    assert.equal(cases.count, cases.instanceMatrix.count);
    port.leave(p);
    assert.equal(cases.parent, null);
    assert.equal(b.fenders.visible, false);
    for (const point of requests) {
      p.freight = 0;
      port.board(b, p);
      go(point);
      p.freight = 1;
      go(docks[0]);
      assert.equal(cases.count, cases.instanceMatrix.count / 2);
      port.leave(p);
      assert.ok(p.grounded);
    }
  }
});
