import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { birds } from '../src/birds.js';
import { breeze, environment } from '../src/weather.js';
import { space } from '../src/traverse.js';
import { landRects, onRoad } from '../src/geography.js';

function field() {
  const scene = new T.Scene();
  const geo = space(landRects.map((q) => ({ ...q, top: 1.25, bottom: -4 })));
  const flock = birds(scene, geo);
  const mesh = scene.getObjectByName('Серые вороны');
  const p = { x: 38, z: 149.75, speed: 0 };
  let t = 0;
  function step(n = 1, dt = 1 / 60) {
    for (let j = 0; j < n; j++) flock.tick((t += dt), dt, p);
    return new T.Vector3().setFromMatrixPosition(mesh.skeleton.bones[0].matrixWorld);
  }
  return { scene, geo, flock, mesh, p, step };
}

test('A crouched observer can watch a crow peck. Standing up or arriving by car flushes it', () => {
  const { p, mesh, step } = field();
  const start = step();
  p.x = start.x;
  p.z = start.z + 3.45;
  p.crouch = true;
  const head = mesh.skeleton.bones[1];
  const bill = () => new T.Vector3(0, 0.025, -0.159).applyMatrix4(head.matrixWorld);
  const high = bill().y;
  let low = high;
  for (let j = 0; j < 60; j++) {
    assert.ok(step().y < 1.5);
    low = Math.min(low, bill().y);
  }
  assert.ok(low < high - 0.12);
  p.crouch = false;
  assert.ok(step(40).y > 2);
  const car = field();
  car.p.inCar = true;
  assert.ok(car.step(40).y > 2);
});

test('The camp flock clears the ground and lands away from the road after a shot at 30, 60 and 120 Hz', () => {
  for (const hz of [30, 60, 120]) {
    const { p, mesh, step, flock } = field();
    const start = step(1, 1 / hz);
    flock.noise(p.x + 200, p.z, 52);
    assert.ok(step(1, 1 / hz).y < 1.5);
    flock.noise(p.x, p.z, 52);
    const attrs = mesh.geometry.attributes;
    const point = new T.Vector3();
    let top = -Infinity,
      landing;
    for (let j = 0; j < hz * 4; j++) {
      landing = step(1, 1 / hz);
      top = Math.max(top, landing.y);
      if (landing.y < 1.85) {
        for (let i = 0; i < attrs.position.count && attrs.skinIndex.getX(i) < 9; i++)
          assert.ok(mesh.getVertexPosition(i, point).y >= 1.25);
      }
    }
    assert.ok(top > 4 && landing.y < 1.6);
    assert.ok(landing.distanceTo(start) > 10);
    assert.ok(!onRoad(landing.x, landing.z, 7));
  }
});

test('Occupied ground, shelter roofs and open water cannot host a foraging bird', () => {
  const scene = new T.Scene();
  const geo = space([{ x: 38, z: 143, w: 16, d: 15, top: 1.25, bottom: -4 }]);
  const tick = environment(scene, [], [{ x: 38, z: 143, w: 16, d: 15, base: 1.25, floors: 1 }], geo);
  const p = { x: 38, z: 149, speed: 0 };
  tick(0, 0, p);
  assert.equal(scene.getObjectByName('Серые вороны').visible, false);
  const f = field();
  const start = f.step();
  f.geo.add({ x: start.x, z: start.z, w: 1, d: 1, top: 4, bottom: 1.25 });
  const moved = f.step(2);
  assert.ok(start.distanceTo(moved) > 1);
});

test('Species are batched, react to the shared noise hook and are culled outside their habitat', () => {
  const scene = new T.Scene(),
    tick = environment(scene, []);
  const gull = scene.getObjectByName('Чайки');
  const p = { x: 1, z: 3, speed: 0 };
  tick(0, 0, p);
  const y = gull.skeleton.bones[0].matrixWorld.elements[13];
  tick.noise(1, 3, 70);
  for (let j = 1; j <= 40; j++) tick(j / 60, 1 / 60, p);
  assert.ok(gull.skeleton.bones[0].matrixWorld.elements[13] > y + 1);
  assert.ok(gull.isSkinnedMesh && gull.visible);
  tick(2, 0.01, { x: 450, z: 380, speed: 0 });
  assert.equal(gull.visible, false);
  const f = field();
  f.step();
  assert.ok(f.mesh.visible && f.mesh.geometry.drawRange.count < f.mesh.geometry.index.count);
  f.p.x = 1000;
  f.step();
  assert.equal(f.mesh.visible, false);
});

test('Birds land on the raised forest floor and leaf litter and rain stop at the same surface', () => {
  const scene = new T.Scene();
  const y = 8.4;
  const geo = space([{ x: 38, z: 143, w: 170, d: 170, top: y, bottom: -4 }]);
  geo.relief = () => y;
  const tick = environment(scene, [{ x: 38, z: 143, y: y + 4 }], [], geo);
  const p = { x: 38, z: 149.75, speed: 0 };
  const crows = scene.getObjectByName('Серые вороны');
  const leaves = scene.children.find((o) => o.name === 'Листопад');
  const circles = scene.children.find((o) => o.geometry?.type === 'RingGeometry');
  const previous = breeze.squall.value;
  try {
    breeze.squall.value = 1;
    for (let i = 0; i < 20; i++) tick(i / 30, 1 / 30, p);
    assert.ok(crows.visible && leaves.count && circles.count);
    const pos = new T.Vector3().setFromMatrixPosition(crows.skeleton.bones[0].matrixWorld);
    assert.ok(pos.y > y && pos.y < y + 0.3);
    for (const mesh of [circles, leaves])
      for (let i = 0; i < mesh.count; i++) assert.ok(mesh.instanceMatrix.array[16 * i + 13] >= y);
  } finally {
    breeze.squall.value = previous;
  }
});
