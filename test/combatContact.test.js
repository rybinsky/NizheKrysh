import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene, PerspectiveCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { stroke } from '../src/combatMotion.js';
import { combat } from '../src/combat.js';
import { space } from '../src/traverse.js';
import { fresh, give } from '../src/expedition.js';

global.document = {
  createElement: () => ({
    getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
  }),
};
const plaza = { x: 0, z: 0, w: 32, d: 32, bottom: -1, top: 0 };
const civilian = (z) => ({ x: 0, y: 0, z, civilian: true, name: 'Мира', hp: 100, fall: 0 });
function arena({ people = [], solids = [], panes = [], bots = [] } = {}) {
  const scene = new Scene(),
    camera = new PerspectiveCamera(70, 1, 0.045, 100);
  const p = { ...fresh(), x: 0, y: 0, z: 0, third: false };
  camera.position.set(0, 1.62, 0);
  scene.add(camera);
  const world = space([plaza, ...solids], panes);
  const fight = combat(scene, camera, bots, {
    people,
    ground: world.ground,
    ray: world.ray,
    hurt(amount) {
      p.hp -= amount;
    },
    breakPane(a) {
      a.broken = true;
    },
    tell() {},
    drop() {},
  });
  let t = 0;
  const frame = (fire = false, dt = 1 / 60) => fight.tick((t += dt), dt, p, fire, true);
  function swing(dt) {
    frame(true, dt);
    for (let i = 0; i < Math.ceil(0.59 / dt); i++) frame(false, dt);
  }
  return { p, camera, world, frame, fight, swing };
}

test('A first person sight above a barricade cannot shoot through it with any firearm', () => {
  for (const weapon of ['pistol', 'shotgun', 'rifle']) {
    const a = civilian(-3);
    const { p, frame, world, fight } = arena({ people: [a] });
    const barrier = world.add({ x: 0, z: -0.24, w: 2, d: 0.08, bottom: 0, top: 1.52 });
    give(p, weapon);
    frame(true);
    assert.equal(fight.focus, a);
    assert.ok(fight.blocked);
    assert.equal(a.hp, 100);
    const marks = fight.scars.save();
    assert.ok(marks.length);
    assert.ok(marks.every((m) => Math.abs(m[2] + 0.2) < 0.001));
    world.remove(barrier);
    for (let i = 0; i < 58; i++) frame();
    frame(true);
    assert.ok(!fight.blocked && a.hp < 100);
  }
});

test('A glancing strike stops on the near jamb once, even through broken glass and at low FPS', () => {
  for (const weapon of ['axe', 'fists'])
    for (const dt of [1 / 60, 0.08]) {
      const a = civilian(-1.33);
      const solid = { x: 0.125, z: -0.55, w: 0.14, d: 0.1, bottom: 0, top: 2.2 };
      const pane = { x: 0, y: 1.45, z: -0.27, nx: 0, nz: 1, w: 2, h: 2, broken: true };
      const { p, fight, swing, frame } = arena({ people: [a], solids: [solid], panes: [pane] });
      if (weapon === 'axe') give(p, weapon);
      swing(dt);
      assert.equal(a.hp, 100);
      assert.equal(fight.reachableActor, null);
      const marks = fight.scars.save();
      assert.equal(marks.length, 1);
      assert.ok(marks[0][0] >= 0.055 && Math.abs(marks[0][2] + 0.5) < 0.001);
      if (weapon === 'axe') assert.equal(p.durability, 92);
      solid.open = true;
      for (let i = 0; i < 25; i++) frame();
      swing(dt);
      assert.equal(a.hp, weapon === 'axe' ? 38 : 76);
    }
});

test('An arm animated through a solid partition is only hittable after the partition opens', async () => {
  const buf = readFileSync(new URL('../assets/people/woman.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    '',
  );
  const a = civilian(-3);
  a.art = { root: scene };
  scene.position.z = a.z;
  const hand = scene.getObjectByName('rHand').getWorldPosition(new Vector3());
  const panel = { x: hand.x * 0.5, z: a.z, w: 0.05, d: 1.08, bottom: 0, top: 2.3 };
  const { camera, p, frame } = arena({ people: [a], solids: [panel] });
  camera.lookAt(hand);
  give(p, 'pistol');
  frame(true);
  assert.equal(a.hp, 100);
  panel.open = true;
  for (let i = 0; i < 20; i++) frame();
  frame(true);
  assert.equal(a.hp, 57);
});

test('A shot committed before the player retreats must traverse the full new distance', (ctx) => {
  ctx.mock.method(Math, 'random', () => 0.1);
  for (const blocked of [true, false]) {
    const obstacle = { x: 0, z: 0.43, w: 2, d: 0.06, bottom: 0, top: 1.422 };
    const { p, camera, fight, frame } = arena({
      bots: [{ x: 0, y: 0, z: -5, gun: true }],
      solids: blocked ? [obstacle] : [],
    });
    const b = fight.bots[0];
    b.wait = 4;
    b.alert = 9;
    b.windup = 0.011;
    b.committed = new Vector3(0, 1.39, 0);
    b.art.muzzle = { getWorldPosition: (v) => v.set(0, 1.3, -4.55) };
    p.z = camera.position.z = 1;
    frame();
    assert.ok(b.sees && b.swing > 0);
    assert.equal(p.hp, blocked ? 100 : 93);
  }
});

test('Knockback slides down a low wall without lifting the opponent on top of it', () => {
  const obstacle = { x: 0.56, z: 0, w: 0.2, d: 8, bottom: 0, top: 1.14 };
  const { fight, frame } = arena({ bots: [{ x: 0, y: 0, z: -2 }], solids: [obstacle] });
  const b = fight.bots[0];
  b.stun = 1;
  b.pushX = 3.25;
  b.pushZ = -1.5;
  for (let i = 0; i < 8; i++) frame(false, 0.08);
  assert.ok(b.x <= 0.13 && b.x > 0);
  assert.equal(b.pushX, 0);
  assert.ok(b.z < -2.15);
  assert.equal(b.y, 0);
});

test('The striking arm reaches contact then recoils before recovery in both rigs', () => {
  for (const axe of [true, false]) {
    const contact = axe ? 0.53 : 0.42;
    const struck = stroke(axe, 1 - contact, 1, 1);
    assert.equal(struck.reach, 1);
    const later = 1 - contact - 0.09;
    const blocked = stroke(axe, later, 1, 0.5),
      free = stroke(axe, later, 1, 0);
    assert.ok(blocked.reach < free.reach && blocked.drive < free.drive);
  }
});
