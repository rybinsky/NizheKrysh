import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/expedition.js';
import { space } from '../src/traverse.js';
import { beginRoll, dip } from '../src/parkour.js';
import curves from '../src/mocap.json' with { type: 'json' };
import { cycle, wheelGesture } from '../src/loadout.js';
const land = { x: 0, z: 0, w: 22, d: 22, bottom: -1, top: 1.25 };
const player = () => ({ ...fresh(), z: 0 });
const scene = space([land]);
const idle = { f: 0, h: 0 };
test('A rolling player expends stamina once, moves with the initial input and recovers at the same point at 12, 30 and 120 fps', () => {
  for (const hz of [12, 30, 120]) {
    const p = player();
    assert.equal(beginRoll(p, scene, 0, 1), '');
    assert.equal(p.energy, 78);
    p.yaw = Math.PI;
    assert.ok(beginRoll(p, scene));
    while (p.roll) scene.walk(p, { f: 1, h: 0, jump: true }, 1 / hz, 0);
    assert.ok(Math.abs(p.x - 2.08) < 1e-6 && Math.abs(p.z) < 1e-6);
    assert.equal(p.energy, 78);
    assert.ok(p.grounded && !dip(p));
    assert.ok(beginRoll(p, scene));
  }
});
test('A wall, open edge, occupied path, deep water or exhaustion prevents the roll without consuming stamina', () => {
  const p = player();
  const wall = { x: 0, z: -1.22, w: 2, d: 0.08, bottom: 1, top: 4 };
  assert.ok(beginRoll(p, space([land, wall])));
  assert.ok(beginRoll(p, space([{ ...land, d: 2.7 }])));
  assert.ok(beginRoll(p, scene, 1, 0, [{ x: 0, y: p.y, z: -1.48, hp: 100 }]));
  for (const extra of [
    { swimming: true },
    { grounded: false },
    { transition: {} },
    { driving: true },
    { energy: 21 },
  ])
    assert.ok(beginRoll({ ...p, ...extra }, scene));
  assert.equal(p.energy, 100);
});
test('A door closing mid-roll stops progress, and the animation still resolves', () => {
  const door = { x: 0, z: -1.72, w: 3, d: 0.02, bottom: 1, top: 4, open: true };
  const g = space([land, door]),
    p = player();
  assert.equal(beginRoll(p, g), '');
  g.walk(p, idle, 0.18, 0);
  door.open = false;
  g.walk(p, idle, 0.63, 0);
  assert.ok(p.roll.stopped && p.z > -1.31 && p.z < -1);
  const z = p.z;
  g.walk(p, idle, 0.4, 0);
  assert.equal(p.z, z);
  assert.equal(p.roll, null);
});
test('A standing jump loads the knees, then lands with a finite settling time', () => {
  const p = player();
  scene.walk(p, { ...idle, jump: true }, 1 / 60, 0);
  assert.ok(p.takeoff > 0 && dip(p) > 0 && p.grounded);
  for (let i = 0; i < 12; i++) scene.walk(p, idle, 1 / 60, 0);
  assert.ok(p.vy > 0 && !p.grounded);
  for (let i = 0; i < 56; i++) scene.walk(p, idle, 1 / 60, 0);
  assert.ok(p.landPower > 0.9 && p.grounded && dip(p) > 0);
  for (let i = 0; i < 21; i++) scene.walk(p, idle, 1 / 60, 0);
  assert.equal(dip(p), 0);
});
test('Adapted poses have unit quaternions and a continuous ground offset', () => {
  for (const pose of [curves.run, curves.roll, curves.jump]) {
    let last = pose[0][0];
    for (const sample of pose) {
      assert.equal(sample.length, 1 + 4 * curves.names.length);
      assert.ok(Math.abs(sample[0] - last) < 0.1);
      last = sample[0];
      for (let i = 1; i < sample.length; i += 4)
        assert.ok(Math.abs(Math.hypot(...sample.slice(i, i + 4)) - 1) < 0.0001);
    }
  }
});
test('The wheel skips missing weapons in numeric order and suppresses an inertial scroll tail', () => {
  const p = { weapon: 'fists', owned: ['fists', 'shotgun', 'pistol', 'axe'] };
  assert.equal(cycle(p, 1), 'axe');
  assert.equal(cycle(p, -1), 'shotgun');
  p.weapon = 'pistol';
  assert.equal(cycle(p, 1), 'shotgun');
  const w = wheelGesture();
  assert.deepEqual(
    [w(2, 0), w(3, 18), w(29, 30), w(10, 60), w(4, 90), w(54, 240), w(-20, 270)],
    [0, 1, 0, 0, 0, 1, -1],
  );
});
