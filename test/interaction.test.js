import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { advanceStone } from '../src/decoy.js';
import { edgeSpeed } from '../src/mouselook.js';
import { fresh } from '../src/expedition.js';
import { residentCare, recovery } from '../src/life.js';
import { space } from '../src/traverse.js';

const floor = { x: 0, z: 0, w: 30, d: 30, top: 1.25, bottom: 0 };
const stone = () => ({ pos: new Vector3(0, 2, 0), vel: new Vector3(0, 0, -14), life: 3, bounces: 0 });

test('Fallback camera pans at both edges and stays still near the crosshair', () => {
  assert.equal(edgeSpeed(0, 960), -1);
  assert.equal(edgeSpeed(480, 960), 0);
  assert.equal(edgeSpeed(960, 960), 1);
  assert.ok(edgeSpeed(957, 960) > edgeSpeed(945, 960));
});
test('A crouched approach is slower and sprint restores eye height', () => {
  const p = { ...fresh(), z: 0, crouch: true };
  const map = space([floor]);
  for (let i = 0; i < 120; i++) {
    map.walk(p, { f: 1, h: 0, run: i >= 60 }, 1 / 60, i / 60);
    if (i === 59) assert.ok(p.duck > 0.98 && p.z < -0.9 && p.z > -1.5);
  }
  assert.ok(!p.crouch && p.duck < 0.01 && p.z < -5);
});
test('Stone rebounds from wall and floor but sounds only once', () => {
  const map = space([floor, { x: 0, z: -1, w: 5, d: 0.08, top: 5, bottom: 0 }]);
  const a = stone();
  let noise = 0;
  const hit = () => noise++;
  advanceStone(a, map, 0.12, 0, hit);
  assert.ok(a.pos.z > -0.96 && a.vel.z > 0);
  advanceStone(a, map, 1, 0.12, hit);
  assert.equal(noise, 1);
  assert.equal(a.bounces, 3);
});
test('Thin pane intercepts a stone even in a long frame', () => {
  const pane = { x: 0, z: -1, y: 2, w: 2, h: 1, nz: 1 };
  const a = stone();
  advanceStone(a, space([floor], [pane]), 0.25, 0, (point, water, hit) => {
    assert.equal(water, false);
    assert.equal(hit.pane, pane);
    pane.broken = true;
  });
  assert.ok(pane.broken && a.life === 0 && a.pos.z > -1);
});
test('Engineer waits for aid and grants a key and marks only once', () => {
  const p = { ...fresh(), z: 0 };
  const npc = { id: 0, x: 0, y: 1.25, z: -1, hp: 0, stun: 0, recovery: 0, engineer: true };
  const care = residentCare([npc]);
  recovery(npc, 90);
  assert.equal(npc.hp, 0);
  const treat = () =>
    care.aid(
      p,
      () => true,
      () => {},
      () => {},
    )[1]();
  treat();
  assert.ok(p.rescued && npc.rescued && npc.hp === 80 && p.med === 0);
  assert.equal(p.marks, 95);
  npc.hp = 0;
  p.med = 1;
  treat();
  assert.equal(p.marks, 95);
});
