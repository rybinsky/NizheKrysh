import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { hands } from '../src/combatArt.js';
import { stroke, axeAngles, equipMotion } from '../src/combatMotion.js';
import { fresh } from '../src/expedition.js';

test('The wrist reaches the target on the contact frame and meets resistance only after impact', () => {
  for (const [axe, ready, hit, through] of [
    [false, 0.21, 0.42, 0.56],
    [true, 0.34, 0.53, 0.67],
  ]) {
    assert.equal(stroke(axe, 1 - ready).cock, 1);
    assert.equal(stroke(axe, 1 - hit).reach, 1);
    assert.equal(stroke(axe, 1 - hit).follow, 0);
    const miss = stroke(axe, 1 - through);
    const block = stroke(axe, 1 - through, 1, 0.75);
    assert.ok(block.follow < 0.4 * miss.follow);
    if (axe) {
      assert.ok(axeAngles(miss)[0] < axeAngles(block)[0]);
      assert.equal(stroke(true, 1 - hit, -1).side, 1);
    }
    for (const swing of [1, 0]) {
      const m = stroke(axe, swing);
      for (const key of ['reach', 'cock', 'follow', 'drive', 'guard', 'turn', 'lean'])
        assert.ok(Math.abs(m[key]) < 1e-9);
    }
  }
});

test('Punches mirror the shoulder turn, keeping the same reach', () => {
  for (let i = 0; i <= 60; i++) {
    const right = stroke(false, i / 60, 1);
    const left = stroke(false, i / 60, -1);
    assert.equal(right.turn, -left.turn);
    assert.equal(right.reach, left.reach);
  }
});

test('Switch lowers old item before raising new one and an attack interrupts the transition', () => {
  const swap = equipMotion();
  assert.deepEqual(swap('axe', 0), { held: 'axe', lower: 0 });
  const partial = swap('pistol', 0.0475);
  assert.deepEqual(partial, { held: 'axe', lower: 0.5 });
  assert.deepEqual(swap('pistol', 0.0475), { held: 'pistol', lower: 1 });
  assert.deepEqual(swap('pistol', 0.157), { held: 'pistol', lower: 0 });
  swap('fists', 0.04);
  assert.deepEqual(swap('fists', 0.01, true), { held: 'fists', lower: 0 });
});

test('The first-person rig keeps a guarding hand, grips the axe and can aim immediately', () => {
  global.document = {
    createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }),
  };
  const p = { ...fresh(), weapon: 'fists' };
  const rig = hands(new T.PerspectiveCamera());
  const update = (swing, hand, ads = 0) => rig.animate(p, 0, 1 / 60, 0, 0, swing, ads, 0, 0, hand, 0);
  const fists = rig.root.getObjectByName('fists');
  for (const side of [1, -1]) {
    update(1 - 0.42, side);
    const punch = fists.getObjectByName(side === 1 ? 'rightGrip' : 'leftGrip');
    const guard = fists.getObjectByName(side === 1 ? 'leftGrip' : 'rightGrip');
    assert.ok(punch.position.z < guard.position.z - 0.3);
    assert.ok(Math.abs(punch.position.x) < 0.04);
    assert.ok(Math.abs(guard.position.x) > 0.16);
  }
  p.weapon = 'axe';
  const axe = rig.root.getObjectByName('axe');
  const grip = axe.getObjectByName('rightGrip');
  const tool = axe.getObjectByName('hatchet');
  for (let frame = 0; frame <= 48; frame++) {
    update(1 - frame / 48, 1);
    assert.ok(axe.visible && !fists.visible);
    assert.ok(tool.position.distanceTo(grip.position) < 1e-6);
  }
  p.weapon = 'rifle';
  update(0, 1, 1);
  assert.ok(!axe.visible && rig.root.getObjectByName('rifle').visible);
});
