import assert from 'node:assert/strict';
import test from 'node:test';
import { space } from '../src/traverse.js';
import { fresh } from '../src/expedition.js';
import { changeStance, lowerBody } from '../src/stance.js';
import { detects } from '../src/watch.js';

const ground = { x: 0, z: 0, w: 20, d: 20, bottom: 0, top: 1.25 };
const wall = { x: 0, z: -2, w: 3, d: 0.1, bottom: 1.25, top: 5 };
const body = () => ({ ...fresh(), z: 0 });
function advance(p, g, input = {}, frames = 60, hz = 60) {
  for (let i = 0; i < frames; i++) g.walk(p, { f: 0, h: 0, ...input }, 1 / hz, i / hz);
}
test('Crawling lowers sight, reduces detection, and recovers through a squat', () => {
  for (const hz of [12, 60, 120]) {
    const g = space([ground, wall]),
      p = body();
    const guard = { x: 0, z: 10, yaw: 0 };
    assert.ok(detects(guard, p, 10));
    assert.equal(changeStance(p, g), '');
    advance(p, g, {}, hz, hz);
    assert.equal(p.low, 1);
    assert.ok(lowerBody(p) > 1.1);
    assert.ok(!detects(guard, p, 10));
    advance(p, g, { f: 1 }, 3 * hz, hz);
    assert.ok(p.z > -0.78 && p.z < -0.7 && p.speed < 0.01);
    assert.equal(changeStance(p, g, [], true), '');
    advance(p, g, {}, hz, hz);
    assert.equal(p.low, 0);
    assert.ok(p.crouch);
    advance(p, g, { f: -1, run: true }, hz, hz);
    assert.ok(!p.crouch && p.speed > 6.5);
  }
});
test('No prone pose through a wall, over a drop, from a jump or into another actor', () => {
  const g = space([ground, wall]);
  for (const p of [
    { ...body(), z: -1 },
    { ...body(), z: 9.6 },
    { ...body(), grounded: false },
    { ...body(), driving: true },
  ]) {
    assert.ok(changeStance(p, g));
    assert.ok(!p.prone);
  }
  assert.ok(changeStance(body(), g, [{ ...body(), z: -0.94 }]));
});
test('A low passage allows crawling and prevents standing up inside the ceiling', () => {
  const g = space([ground, { ...wall, z: -3, d: 2, bottom: 2.11 }]),
    p = body();
  changeStance(p, g);
  advance(p, g, { f: 1 }, 295);
  assert.ok(p.z < -2.5 && p.z > -3.5);
  assert.match(changeStance(p, g), /низко/);
  advance(p, g, { f: 1, run: true }, 15);
  assert.ok(p.prone);
  advance(p, g, { f: 1 }, 160);
  assert.equal(changeStance(p, g), '');
  advance(p, g);
  assert.ok(!p.prone && !p.low && p.grounded);
});
test('Prone body sweeps the wall as it turns and resumes rotating after moving away', () => {
  const g = space([ground, { ...wall, w: 0.1, d: 4, x: 1, z: 0 }]);
  const p = body();
  changeStance(p, g);
  advance(p, g);
  p.yaw = Math.PI / 2;
  advance(p, g);
  assert.ok(p.crawlYaw > 0.6 && p.crawlYaw < 1);
  advance(p, g, { f: -1 }, 120);
  assert.ok(Math.abs(p.crawlYaw - p.yaw) < 1e-5 && p.x < -0.7);
});
test('Companions check their line of fire against both ends of a prone body', async () => {
  const { crossesPlayer } = await import('../src/patrols.js');
  const p = { ...body(), low: 1, duck: 1, crawlYaw: 0 };
  const dir = { x: 1, z: 0, y: 0 };
  for (const z of [-0.82, 0.82]) {
    assert.ok(crossesPlayer(p, { x: -2, y: p.y + 0.2, z }, dir, 4));
    assert.ok(!crossesPlayer(p, { x: -2, y: p.y + 1.05, z }, dir, 4));
  }
});
