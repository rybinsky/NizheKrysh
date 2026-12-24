import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene, Vector3 } from 'three';
import { loadActors, momentum, raiders } from '../src/actors.js';
import { survivor } from '../src/survivor.js';
import { fresh } from '../src/expedition.js';
import { cadence } from '../src/gait.js';

// Use the same GLBs, mixers and skinned clothing as the game. Only texture
// decoding and canvas painting need stand-ins in the headless Node process.
const noop = () => {};
globalThis.createImageBitmap = async () => ({});
globalThis.document = {
  getElementById(id) {
    if (id.endsWith('.jpg')) return { textContent: '' };
    if (!id.endsWith('.glb')) return null;
    return {
      textContent: readFileSync(new URL('../assets/people/' + id, import.meta.url)).toString('base64'),
    };
  },
  createElement: () => ({
    getContext: () => ({
      fillRect: noop,
      fillText: noop,
      setLineDash: noop,
      strokeRect: noop,
      drawImage: noop,
      getImageData: () => ({ data: [] }),
      putImageData: noop,
      createRadialGradient: () => ({ addColorStop: noop }),
    }),
  }),
};
await loadActors();
after(() => {
  delete globalThis.document;
  delete globalThis.createImageBitmap;
});

function rig(floor = () => 0) {
  const scene = new Scene(),
    update = survivor(scene, { floor });
  const root = scene.getObjectByName('Каскад 07');
  const bone = (name) => root.getObjectByName(name);
  const pos = (name) => bone(name).getWorldPosition(new Vector3());
  const p = { ...fresh(), z: 0, y: 0 };
  const fight = { aim: 0, kick: 0, pump: 0, swing: 0, loading: 0 };
  let t = 0;
  function tick(dt = 1 / 60) {
    t += dt;
    p.stepPhase += 2 * Math.PI * cadence(p.speed) * dt;
    p.z += p.vz * dt;
    p.x += p.vx * dt;
    update(p, t, dt, fight, {}, 3);
    root.updateMatrixWorld(true);
  }
  const jacket = bone('Jacket'),
    { skinIndex, position } = jacket.geometry.attributes;
  const soles = {};
  for (const side of ['l', 'r']) {
    const id = jacket.skeleton.bones.indexOf(bone(side + 'Foot'));
    const indices = [];
    for (let i = 0; i < skinIndex.count; i++)
      if (skinIndex.getX(i) === id && position.getY(i) < 0.034) indices.push(i);
    assert.ok(indices.length > 30);
    soles[side] = indices;
  }
  const vertex = new Vector3();
  function sole(side) {
    let height = Infinity;
    for (const i of soles[side]) {
      jacket.getVertexPosition(i, vertex).applyMatrix4(jacket.matrixWorld);
      height = Math.min(height, vertex.y);
    }
    return height;
  }
  return { p, tick, root, bone, pos, sole, fight };
}

test('Flat ground holds the loaded ankle and permits flight at a sprint across different frame rates', () => {
  for (const hz of [30, 60, 120]) {
    for (const speed of [1.78, 4.45, 7.6]) {
      const { p, tick, pos, sole } = rig();
      p.speed = speed;
      p.vz = -speed;
      let previous = null,
        planted = 0,
        air = 0;
      for (let i = 0; i < 3 * hz; i++) {
        tick(1 / hz);
        if (i < hz) continue;
        const right = sole('r'),
          left = sole('l');
        assert.ok(Math.min(right, left) > -0.003, 'boot sole penetrated floor');
        air = Math.max(air, Math.min(right, left));
        const phase = (p.stepPhase / (2 * Math.PI)) % 1;
        if (phase > 0.1) {
          previous = null;
          continue;
        }
        const ankle = pos('rFoot');
        assert.ok(Math.abs(right) < 0.003);
        if (previous) {
          planted++;
          assert.ok(Math.hypot(ankle.x - previous.x, ankle.z - previous.z) < 0.002);
        }
        previous = ankle;
      }
      assert.ok(planted > 0);
      if (speed === 7.6) assert.ok(air > 0.06);
      if (speed === 1.78) assert.ok(air < 0.01);
    }
  }
});

test('Split support and a disappearing ledge preserve measured thigh and shin lengths', () => {
  let right = 0.18;
  const { tick, pos, sole } = rig((x) => (x > 0 ? right : 0));
  const links = () => [pos('rThigh').distanceTo(pos('rShin')), pos('rShin').distanceTo(pos('rFoot'))];
  const initial = links();
  for (const level of [0.18, 0, -0.1, -Infinity]) {
    right = level;
    for (let i = 0; i < 35; i++) tick();
    assert.ok(Math.abs(sole('l')) < 0.003);
    if (Number.isFinite(level)) assert.ok(Math.abs(sole('r') - level) < 0.003);
    else assert.ok(Math.abs(sole('r')) < 0.04);
    links().forEach((len, i) => assert.ok(Math.abs(len - initial[i]) < 0.0001));
  }
});

test('Backing up, strafing and crouching keep both knees clear of the floor and each other', () => {
  for (const duck of [0, 1]) {
    for (const [x, z] of [
      [0, 1],
      [1, 0],
      [0, -1],
    ]) {
      const { p, tick, pos, sole, fight } = rig();
      p.duck = duck;
      p.weapon = 'pistol';
      fight.aim = 1;
      p.speed = duck ? 1.38 : 1.78;
      p.vx = x * p.speed;
      p.vz = z * p.speed;
      let maxLift = 0;
      for (let i = 0; i < 150; i++) {
        tick();
        if (i < 60) continue;
        const right = pos('rShin'),
          left = pos('lShin');
        assert.ok(right.distanceTo(left) > 0.16);
        assert.ok(Math.min(right.y, left.y) > 0.1);
        assert.ok(Math.abs(Math.min(sole('r'), sole('l'))) < 0.01);
        maxLift = Math.max(maxLift, sole('r'));
      }
      assert.ok(maxLift > 0.05);
    }
  }
});

test('Turning steps with one boot at a time and a camera cut clears the anchors', () => {
  const { p, tick, pos, sole, root } = rig();
  tick();
  p.yaw = 0.86;
  const raised = new Set();
  for (let i = 0; i < 55; i++) {
    tick();
    const right = sole('r'),
      left = sole('l');
    assert.ok(Math.abs(Math.min(right, left)) < 0.003);
    if (left > 0.035) raised.add('l');
    if (right > 0.035) raised.add('r');
  }
  assert.equal(raised.size, 2);
  // A fresh standing pose faces the camera yaw, while a foot planted
  // partway through the turn can still point a few degrees off axis.
  p.third = false;
  tick();
  p.third = true;
  tick();
  const before = pos('rFoot');
  p.third = false;
  tick();
  assert.equal(root.visible, false);
  p.x += 0.13;
  p.third = true;
  tick();
  assert.ok(Math.abs(pos('rFoot').x - before.x - 0.13) < 0.01);
  p.grounded = false;
  p.vy = 3;
  p.y = 0.6;
  for (let i = 0; i < 10; i++) tick();
  assert.ok(Math.min(sole('l'), sole('r')) > 0.45);
});

test('Acceleration and braking tilt the torso in opposite directions at 30 and 120 Hz', () => {
  const { root, bone, pos, p } = rig();
  const joints = { Spine: bone('abdomen'), Spine1: bone('abdomen2'), Neck: bone('neck') };
  const pose = Object.values(joints).map((joint) => [joint, joint.quaternion.clone()]);
  const reset = () => pose.forEach(([joint, q]) => joint.quaternion.copy(q));
  function sample(rate, acceleration) {
    reset();
    const apply = momentum(root, joints);
    const start = pos('chest').z;
    p.vz = -2;
    apply(p, 1 / rate, true, 0);
    for (let i = 0; i < rate / 5; i++) {
      reset();
      p.vz += acceleration / rate;
      apply(p, 1 / rate, true, 0);
    }
    return pos('chest').z - start;
  }
  const forward = sample(30, -10),
    brake = sample(30, 10);
  assert.ok(forward < -0.02 && brake > 0.02);
  assert.ok(Math.abs(sample(120, -10) - forward) < 0.0001);
  assert.ok(Math.abs(sample(120, 10) - brake) < 0.0001);
});

test('Expedition pack and armor follow the chest, including when armor breaks', () => {
  const { p, tick, bone, fight } = rig();
  tick();
  const bag = bone('Спасательный рюкзак'),
    vest = bone('Бронежилет');
  const cargo = bone('Походное снаряжение');
  assert.equal(vest.parent, bone('chest'));
  assert.equal(bag.parent, vest.parent);
  assert.ok(!vest.visible && !cargo.visible && bag.scale.y < 1);
  p.gear = { armor: 1, pack: true };
  tick();
  assert.ok(vest.visible && cargo.visible && bag.scale.y === 1);
  p.gear.armor = 0;
  fight.fishing = true;
  tick();
  assert.ok(!vest.visible && cargo.visible);
  for (const side of ['r', 'l']) {
    const hand = bone(side + 'Hand').getWorldPosition(new Vector3());
    assert.ok(hand.z < -0.25);
  }
});

test('Companions use civilian rigs independently of hostile spawn order', () => {
  const make = raiders(new Scene());
  const companions = [0, 1, 2].map((i) => make(true, i));
  assert.ok(companions[0].root.getObjectByName('hair_man'));
  assert.ok(companions[1].root.getObjectByName('hair_wom'));
  assert.ok(companions[2].root.getObjectByName('hair_man'));
  for (let i = 0; i < 6; i++) assert.ok(make(true).root.getObjectByName(i === 5 ? 'hair_wom' : 'hair_man'));
});

test('Gloved fingers close on impact, leave the trigger finger free and extend during swimming', () => {
  const { p, tick, bone, pos, fight } = rig();
  const jacket = bone('Jacket');
  const { skinIndex, skinWeight } = jacket.geometry.attributes;
  const relax = () => {
    for (let n = 0; n < 25; n++) tick();
  };
  relax();
  const middle = bone('rMid2');
  const index = bone('rIndex2');
  const open = middle.quaternion.clone();
  const straight = index.quaternion.clone();
  const reach = () => pos('rMid3').distanceTo(pos('rHand'));
  const rest = reach();
  const weights = new Set();
  for (let i = 0; i < skinIndex.count; i++) {
    if (skinWeight.getX(i)) weights.add(jacket.skeleton.bones[skinIndex.getX(i)].name);
    if (skinWeight.getY(i)) weights.add(jacket.skeleton.bones[skinIndex.getY(i)].name);
  }
  for (const side of ['l', 'r'])
    for (const finger of ['Thumb', 'Index', 'Mid', 'Ring', 'Pinky'])
      for (let i = 1; i <= 3; i++) assert.ok(weights.has(side + finger + i));
  fight.swing = 0.58;
  relax();
  assert.ok(reach() < rest - 0.055);
  assert.ok(middle.quaternion.angleTo(open) > 1);
  fight.swing = 0;
  p.weapon = 'pistol';
  fight.aim = 1;
  relax();
  assert.ok(index.quaternion.angleTo(straight) < 0.4);
  assert.ok(middle.quaternion.angleTo(open) > 0.9);
  p.swimming = true;
  p.grounded = false;
  relax();
  assert.ok(reach() > rest);
});

test('Pack responds to a landing, settles without drift and dries with the jacket', () => {
  const { p, tick, bone } = rig();
  p.gear = { pack: true };
  tick();
  const bag = bone('Спасательный рюкзак');
  const start = bag.position.clone();
  const material = bag.children.find((o) => o.material?.roughness === 0.74).material;
  const cloth = bone('Jacket').material;
  const shader = { vertexShader: '', fragmentShader: '', uniforms: {} };
  cloth.onBeforeCompile(shader);
  const water = shader.uniforms.fabricWater;
  assert.equal(water.value, 0);
  p.grounded = false;
  p.vy = -6;
  tick();
  p.grounded = true;
  p.vy = 0;
  tick();
  assert.ok(bag.position.distanceTo(start) > 0.005);
  for (let n = 0; n < 60; n++) tick();
  assert.ok(bag.position.distanceTo(start) < 0.00001);
  p.swimming = true;
  p.grounded = false;
  for (let n = 0; n < 60; n++) tick();
  assert.ok(water.value > 0.95);
  const wet = material.roughness;
  p.swimming = false;
  p.grounded = true;
  for (let n = 0; n < 120; n++) tick();
  assert.ok(water.value > 0.8 && water.value < 0.95);
  assert.ok(material.roughness > wet && material.roughness < 0.74);
});

test('A companion running to the player keeps the pistol lowered and looks up before engaging a foe', () => {
  const mate = raiders(new Scene())(true, 1);
  const p = { x: 0, y: 1.25, z: -1.74, duck: 0 };
  const b = { x: 0, y: 1.25, z: 0, yaw: 0, fall: 0, stun: 0, windup: 0, swing: 0, alert: 1 };
  let t = 0;
  function pose(enemy) {
    for (let i = 0; i < 36; i++) mate.pose(b, (t += 1 / 60), 1 / 60, false, false, p, enemy);
    return mate.muzzle.getWorldPosition(new Vector3()).y;
  }
  const low = pose(null);
  const face = mate.root.getObjectByName('Head');
  assert.ok(face.morphTargetInfluences[1] > 0.28);
  const upright = mate.root.getObjectByName('head').quaternion.clone();
  p.duck = 1;
  pose(null);
  assert.ok(upright.angleTo(mate.root.getObjectByName('head').quaternion) > 0.082);
  const high = pose({ x: 0, z: -7 });
  assert.ok(high > low + 0.44);
  assert.equal(face.morphTargetInfluences[1], 0);
});
