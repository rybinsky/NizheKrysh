import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { space } from '../src/traverse.js';
import { drive, initialCar, exitSpot, hull } from '../src/road.js';
import { detects, report, approach } from '../src/watch.js';
import { fitLeg } from '../src/footing.js';
const road = { x: 0, z: 94, w: 220, d: 44, bottom: -3, top: 1.25 };
const wall = { x: 0, z: 95, w: 36, d: 0.06, bottom: 1.25, top: 4 };
test('full speed into a thin barrier or off the bank at 12.5 and 60 FPS', () => {
  for (const dt of [0.08, 1 / 60])
    for (const [geo, end] of [
      [space([road, wall]), 95],
      [space([road]), 116],
    ]) {
      const c = initialCar();
      c.speed = 16;
      let max = 0;
      for (let i = 0; i < 5 / dt; i++) max = Math.max(max, drive(c, dt, { gas: 1, turn: 0 }, geo));
      assert.ok(max > 7);
      assert.ok(c.z < end - 1.88 && c.z > end - 3);
    }
});
test('a pedestrian stops the bumper and the driver exits on the unblocked side', () => {
  const c = initialCar(),
    g = space([road]);
  const a = { x: 0, y: 1.25, z: 90, hp: 100 };
  for (let i = 0; i < 60; i++) drive(c, 0.06, { gas: 1, turn: 0 }, g, [a]);
  assert.ok(c.z <= 87.5);
  const q = exitSpot(c, g, []);
  g.add({ ...wall, x: q.x, z: q.z, w: 0.55, d: 1 });
  const safe = exitSpot(c, g, []);
  assert.ok(q.x * safe.x < 0);
  const parked = hull(c).map((b) => g.add(b));
  assert.ok(!g.clear(c.x, c.y, c.z));
  parked.forEach((b) => g.remove(b));
  assert.ok(g.clear(c.x, c.y, c.z));
});
test('wet roads lengthen the stopping distance and cornering tilts the body', () => {
  function stop(wet) {
    const c = initialCar();
    c.speed = 9;
    for (let i = 0; i < 120; i++) drive(c, 0.02, { turn: 0, brake: true, gas: 0, wet }, space([road]));
    assert.equal(c.speed, 0);
    return c.z;
  }
  assert.ok(stop(1) > stop(0) + 1);
  const c = initialCar();
  drive(c, 0.61, { turn: 1, gas: 1 }, space([road]));
  assert.ok(c.roll > 0.002 && c.steer > 0 && c.x < 0);
});
test('a guard has a blind side and sends a fixed report, not live player coordinates', () => {
  const b = { x: 0, z: 0, yaw: 0, gun: true },
    p = { x: 0, z: -15, duck: 0 };
  assert.ok(detects(b, p, 15));
  assert.ok(!detects(b, { x: 0, z: 15 }, 15));
  assert.ok(!detects(b, { ...p, duck: 1 }, 15, 1, 1));
  const a = { x: 4, z: 0, hp: 100, id: 1, guard: true },
    far = { ...a, x: 35 };
  report(b, [a, far], p, 1);
  p.z = -20;
  assert.equal(a.goal.z, -15);
  assert.equal(far.goal, undefined);
  assert.ok(approach(a, p, 20, () => 1.25).x * approach({ ...a, id: 2 }, p, 20, () => 1.25).x < 0);
});
test('boot correction raises the sole without stretching the shin or flipping the knee', () => {
  const hip = new Vector3(0, 0.9, 0),
    knee = new Vector3(0, 0.5, -0.1),
    foot = new Vector3(0, 0.08, 0);
  const [a, b] = fitLeg(hip, knee, foot, 0.19);
  assert.ok(a.z < 0);
  assert.ok(Math.abs(a.length() - hip.distanceTo(knee)) < 1e-5);
  assert.ok(Math.abs(b.length() - knee.distanceTo(foot)) < 1e-5);
  assert.ok(Math.abs(hip.clone().add(a).add(b).y - 0.27) < 1e-5);
});
