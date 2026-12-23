import test from 'node:test';
import assert from 'node:assert/strict';
import {
  start,
  course,
  distance,
  sites,
  steer,
  goal,
  opened,
  diveStart,
  swim,
  canPickUp,
} from '../src/route.js';
import { district } from '../src/city.js';
import { Scene } from 'three';
// Only the procedural textures need a canvas. Avoid a DOM dependency in logic tests.
const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  },
  { get: (o, k) => o[k] || (() => {}) },
);
global.document = { createElement: () => ({ getContext: () => ctx }) };
const { rects } = district(new Scene());
function sail(b, id) {
  const s = sites[id];
  b.yaw = course(b, s);
  b.speed = 0;
  for (let i = 0; i < 2400 && distance(b, s) > 9; i++) {
    assert.equal(
      steer(b, 1, 0, 1 / 60, rects, false),
      false,
      'Route to ' + s.name + ' blocked at ' + b.x + ', ' + b.z,
    );
  }
  assert.ok(distance(b, s) <= 9);
}
test('Both call decisions lead to the exchange', () => {
  for (let key of [true, false]) {
    const b = start();
    sail(b, 0);
    b.key = key;
    assert.equal(opened(b), key);
    if (!key) {
      assert.equal(goal(b), 1);
      sail(b, 1);
      b.cutter = true;
    }
    assert.equal(goal(b), 2);
    sail(b, 2);
  }
});
test('Getting the cutter before the call does not skip the call', () => {
  const b = start();
  b.cutter = true;
  assert.equal(goal(b), 0);
  b.key = false;
  assert.equal(goal(b), 2);
});
test('The boom stops the boat until unlocked', () => {
  const b = start();
  b.z = 0;
  b.yaw = Math.PI / 2;
  for (let i = 0; i < 220; i++) steer(b, 1, 0, 0.025, rects, false);
  assert.ok(b.x < 30);
  b.cutter = true;
  sail(b, 2);
});
test('No travel through a wall, the open window leads to the phone', () => {
  const d = diveStart();
  for (let i = 0; i < 160; i++) swim(d, 0, 1, 0, 0.03);
  assert.ok(d.z >= 1.35);
  assert.ok(!canPickUp(d));
  for (let i = 0; i < 39; i++) swim(d, 0, 0, -1, 0.03);
  for (let i = 0; i < 36; i++) swim(d, 0, 1, 0, 0.03);
  assert.ok(canPickUp(d));
});

import { PerspectiveCamera, Vector3 } from 'three';
import { guidance, plotRoute } from '../src/navigation.js';
import { chaseState, follow } from '../src/camera.js';
import { stationStart } from '../src/route.js';
import { floatHull } from '../src/hydrodynamics.js';
import { moored, tether } from '../src/contact.js';
import { sunPosition } from '../src/sky.js';

test('037° at 91 m: the route rounds the building and stops within reach, even at full throttle', () => {
  for (const dt of [1 / 60, 1 / 30, 0.08]) {
    const b = stationStart(),
      path = plotRoute(b, rects),
      target = sites[2];
    assert.equal(Math.round(distance(b, target)), 91);
    assert.ok(path.length > 1);
    assert.equal(path.at(-1), target);
    for (let t = 0; t < 25; t += dt) {
      const g = guidance(b, path);
      assert.equal(steer(b, g.brake ? 0 : 1, g.turn, dt, rects, g.brake), false);
      floatHull(b, t, dt);
      assert.ok(Math.abs(b.roll) < 0.4 && Math.abs(b.pitch) < 0.2 && Math.abs(b.y) < 0.25);
    }
    assert.ok(distance(b, target) < 10.5);
    assert.ok(Math.abs(b.speed) < 0.01);
  }
});

test('Chase camera keeps the horizon for every heading, zoom, speed and tilt near the boundary', () => {
  const b = stationStart(),
    c = new PerspectiveCamera(54, 1200 / 876, 0.12, 1100);
  const look = new Vector3(),
    eye = new Vector3();
  for (const zoom of [0.72, 1, 1.65])
    for (const tilt of [-3.3, 0, 5]) {
      const state = chaseState();
      for (let i = 0; i < 720; i++) {
        b.yaw = ((i + 37) * Math.PI) / 180;
        b.speed = i < 360 ? 0 : 12;
        b.y = 0.17 * Math.sin(i);
        follow(c, state, b, 1 / 30, { zoom, tilt });
        const pitch = Math.asin(c.getWorldDirection(look).y);
        assert.ok(Math.abs(pitch) < 0.29);
        assert.ok(Math.hypot(c.position.x - b.x, c.position.z - b.z) > 10);
        assert.ok(c.position.y >= 1.35);
        if (tilt === 0) {
          eye.set(b.x, 1.7, b.z).project(c);
          assert.ok(Math.abs(eye.x) < 0.01 && Math.abs(eye.y) < 0.65);
        }
      }
    }
});

test('Head-on impact arrests forward motion and imparts pitch', () => {
  const b = { ...start(), z: 4.35, speed: 10 };
  const touched = steer(b, 0, 0, 0.08, [{ x: 0, z: -0.5, w: 13, d: 1 }], false);
  assert.ok(touched && b.speed < 0 && b.z >= 4.3 && b.vpitch < 0);
});
test('Buoy receives an impulse then returns to its tether', () => {
  const b = { ...start(), z: 5.15, speed: 7 };
  const o = moored(0, 0);
  steer(b, 0, 0, 0.06, [o], false);
  assert.ok(o.vz < 0 && b.speed > 0);
  for (let i = 0; i < 180; i++) tether(o, 0.08);
  assert.ok(Math.abs(o.dz) < 0.001 && Math.abs(o.vz) < 0.001);
});
test('The sun crosses midnight without a jump in direction', () => {
  assert.ok(sunPosition(0).distanceTo(sunPosition(560)) < 1e-6);
});
