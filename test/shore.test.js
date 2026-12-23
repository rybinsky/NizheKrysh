import { breeze, environment } from '../src/weather.js';
import { height } from '../src/hydrodynamics.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { coastline, reflectionDue, shoreSpan } from '../src/shore.js';
import { wakes } from '../src/wake.js';

test('Shore map follows quay corners and merges overlapping wet edges', () => {
  const size = shoreSpan * 2;
  const map = coastline(
    [
      { x: 0, z: 0, w: 4, d: 4 },
      { x: 0, z: 2, w: 1, d: 2 },
    ],
    size,
  );
  const at = (x, z) =>
    (map[(Math.floor(z * 2) + size / 2) * size + Math.floor(x * 2) + size / 2] / 255) * 4 - 1;
  assert.ok(at(0, 0) < -0.99);
  assert.ok(at(0.25, 2.25) < 0);
  assert.ok(Math.abs(at(2.25, 0) - 0.25) < 0.01);
  assert.ok(Math.abs(at(-2.25, -2.25) - Math.hypot(0.25, 0.25)) < 0.01);
  assert.equal(at(20, 60), 3);
});

test('Stationary reflections are reused, but turns and teleports force immediate updates', () => {
  assert.equal(reflectionDue(1 / 30, 0, 1, 3), false);
  assert.equal(reflectionDue(1 / 15, 0, 1, 3), true);
  assert.equal(reflectionDue(1 / 30, 0, 1, 0.8), true);
  assert.equal(reflectionDue(1 / 60, 0, 0.995, 3), true);
  assert.equal(reflectionDue(1 / 60, 16, 1, 3), true);
  assert.equal(reflectionDue(-5, 0, 1, 3), true);
});

test('Foam only uploads live points, drains after disembarking and clears on restart', () => {
  global.document = { getElementById: () => ({ height: 768 }) };
  try {
    const scene = new T.Scene();
    const tick = wakes(scene);
    const spray = scene.children[0];
    const b = { x: 0, y: 0, z: 0, yaw: 0, speed: 7, hit: 0, scale: 0.55, load: 0.3 };
    tick(b, 1, 0.05);
    assert.ok(spray.visible);
    const { attributes, drawRange } = spray.geometry;
    assert.ok(drawRange.count > 0 && drawRange.count < attributes.position.count);
    assert.equal(attributes.position.updateRanges[0].count, drawRange.count * 3);
    const land = { ...b, speed: 0, onFoot: true };
    for (let i = 1; i < 100; i++) tick(land, 1 + i * 0.05, 0.05);
    assert.equal(spray.visible, false);
    tick(b, 8, 0.05);
    assert.ok(spray.visible);
    tick(land, 0, 0.01);
    assert.equal(spray.visible, false);
  } finally {
    delete global.document;
  }
});

test('Rain ripples begin on the current wave at a real drop crossing and stop in dry weather', () => {
  const scene = new T.Scene();
  const play = environment(scene, []);
  const rain = scene.children.find((item) => item.isLineSegments);
  const ripples = scene.children.find((item) => item.geometry?.type === 'RingGeometry');
  const dt = 1 / 30;
  const player = { x: 0, z: 0, speed: 0 };
  breeze.squall.value = 1;
  try {
    play(dt, dt, player);
    assert.ok(ripples.count > 0 && ripples.visible);
    const drops = rain.geometry.attributes.position;
    const point = new T.Vector3();
    for (let i = 0; i < ripples.count; i++) {
      point.fromArray(ripples.instanceMatrix.array, 16 * i + 12);
      assert.ok(Math.abs(point.y - height(point.x, point.z, dt) - 0.019) < 1e-6);
      let hit = false;
      for (let j = 0; j < drops.count; j += 2) {
        if (drops.getX(j) === point.x && drops.getZ(j) === point.z && drops.getY(j) > 21) hit = true;
      }
      assert.ok(hit);
    }
  } finally {
    breeze.squall.value = 0;
    play(dt * 2, dt, player);
  }
  assert.ok(!ripples.visible && !rain.visible);
});
