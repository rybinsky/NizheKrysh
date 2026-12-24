import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { combat } from '../src/combat.js';
import { deer } from '../src/deer.js';
import { fresh, give } from '../src/expedition.js';
import { fishingSpot } from '../src/fishing.js';
import { landRects } from '../src/geography.js';
import { space } from '../src/traverse.js';
import { wildlife } from '../src/wildlife.js';

global.document = {
  createElement: () => ({
    getContext: () => ({
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {},
    }),
  }),
};
function setup(player = {}) {
  const shore = { x: 0, z: 50, w: 45, d: 30, bottom: -4, top: 1.25 };
  const geo = space([shore, ...landRects.map((s) => ({ ...s, top: 1.25, bottom: -4 }))]);
  const p = { ...fresh(), z: 36, third: false, food: { meat: 0, fish: 0 }, ...player };
  const scene = new Scene();
  const messages = [],
    saves = [];
  const wild = wildlife(scene, p, geo, {
    tell: (message) => messages.push(message),
    save: () => saves.push(JSON.stringify(p)),
  });
  let clock = 0;
  const tick = (dt) => wild.tick((clock += dt), dt);
  function advanceUntil(condition) {
    for (let i = 0; i < 350 && !condition(); i++) tick(1 / 20);
    assert.ok(condition());
  }
  return { p, scene, geo, wild, messages, saves, tick, advanceUntil };
}

test('The rig bends to forage and closes its forelegs without detaching hooves from the ground', () => {
  const art = deer(new Scene(), true);
  const deerState = { x: 0, y: 0, z: 0, yaw: 0, graze: 0, phase: 0, speed: 0, id: 0, fall: 0 };
  art.pose(deerState, 1, 0.01);
  const standing = art.sample().find((v) => v.head).center.y;
  deerState.graze = 1;
  art.pose(deerState, 1, 0.01);
  const head = art.sample().filter((v) => v.head);
  assert.ok(standing > 1.5 && head.at(-1).center.y < 0.24);
  const mesh = art.root.children.find((o) => o.isSkinnedMesh);
  const vertex = new Vector3();
  let min = Infinity;
  for (let k = 0; k < mesh.geometry.attributes.position.count; k++) {
    mesh.getVertexPosition(k, vertex);
    assert.ok(Number.isFinite(vertex.lengthSq()));
    min = Math.min(min, vertex.y);
  }
  assert.ok(Math.abs(min) < 0.04);
  deerState.speed = 8;
  deerState.graze = 0;
  art.pose(deerState, 2, 0.04);
  const nearHoof = () => Math.min(...art.hooves.map((hoof) => hoof.getWorldPosition(vertex).y));
  const before = nearHoof();
  art.pose(deerState, 2.18, 0.18);
  assert.notEqual(nearHoof(), before);
  // Check the tips of the antlers after rolling over, too.
  deerState.speed = 0;
  deerState.fall = 1;
  art.pose(deerState, 3, 0);
  art.root.updateMatrixWorld();
  for (let k = 0; k < mesh.geometry.attributes.position.count; k++) {
    mesh.getVertexPosition(k, vertex);
    assert.ok(vertex.y > -0.01 && vertex.y < 0.8);
  }
});

test('A quiet hunter can approach. Gunfire starts flight, and a barrier prevents crossing the bank', () => {
  const { p, geo, wild, tick } = setup({ x: 11, z: 142, crouch: true });
  const { actor } = wild.bodies[0];
  assert.equal(actor.hp, 68);
  assert.ok(wild.bodies.every(({ actor }) => actor.z > 120 && geo.clear(actor.x, actor.y, actor.z)));
  tick(0.1);
  assert.equal(actor.state.alarm, 0);
  const fence = { x: 11, z: 131, w: 19, d: 0.1, bottom: 1.25, top: 3.65 };
  geo.add(fence);
  wild.noise(p.x, p.z, 50);
  assert.ok(actor.state.alarm > 0);
  for (let i = 0; i < 72; i++) {
    tick(1 / 24);
    assert.ok(geo.clear(actor.x, actor.y, actor.z, 0.5));
    assert.equal(geo.floor(actor.x, actor.z, 1.26, 0), 1.25);
    if (Math.abs(actor.x - 11) < 9.5) assert.ok(actor.z > 131);
  }
  assert.ok(Math.hypot(actor.x - 11, actor.z - 135) > 1);
});

test('A rifle headshot hits the posed deer, respects cover, and never counts as a bandit kill', () => {
  const { scene, p, geo, wild } = setup({ x: 11, z: 154 });
  const camera = new PerspectiveCamera(70, 1, 0.045, 100);
  scene.add(camera);
  const first = wild.bodies[0];
  const wall = geo.add({ x: 11, z: 150, w: 10, d: 0.25, bottom: 1.25, top: 4 });
  const fight = combat(scene, camera, [], {
    ground: geo.ground,
    ray: geo.ray,
    wild,
    tell() {},
    drop: () => assert.fail('Deer cannot drop weapons'),
  });
  give(p, 'rifle');
  camera.position.set(p.x, p.y + 1.56, p.z);
  camera.lookAt(first.sample().find((v) => v.head).center);
  fight.tick(0, 1 / 60, p, true, true);
  assert.equal(first.actor.hp, 68);
  geo.remove(wall);
  for (let i = 1; i < 36; i++) fight.tick(i / 60, 1 / 60, p, false, true);
  assert.equal(fight.focus, first.actor);
  fight.tick(0.6, 1 / 60, p, true, true);
  assert.equal(first.actor.hp, 0);
  assert.equal(fight.kill, true);
  assert.equal(p.kills, 0);
  assert.equal(p.food.meat, 0);
});

test('The carcass survives reload and can be harvested once from the same side of a wall', () => {
  const { p, geo, wild, tick, saves } = setup({ x: 11, z: 136.9 });
  const animal = wild.bodies[0].actor;
  assert.equal(wild.hit(animal, 36), false);
  assert.equal(wild.hit(animal, 36), true);
  assert.equal(wild.hit(animal, 36), false);
  tick(0.68);
  p.wildlife = JSON.parse(JSON.stringify(p.wildlife));
  wild.reset();
  const fence = geo.add({ x: 11, z: 135.9, bottom: 1.25, top: 3.25, w: 3, d: 0.1 });
  assert.equal(wild.interact(), undefined);
  geo.remove(fence);
  const harvest = wild.interact()[1];
  harvest();
  harvest();
  assert.equal(p.food.meat, 3);
  assert.equal(saves.length, 1);
  const saved = JSON.parse(saves[0]);
  const restored = setup(saved);
  assert.equal(restored.wild.bodies[0].actor.art.root.visible, false);
  assert.equal(restored.wild.interact(), undefined);
  restored.p.z = -120;
  restored.tick(245);
  assert.equal(restored.wild.bodies[0].actor.hp, 68);
});

test('A visible stretch of open water is required, including on a pier', () => {
  const { geo, p } = setup();
  assert.ok(fishingSpot(p, geo));
  geo.add({ x: 12, z: 31, w: 2, d: 8, bottom: -3, top: 0.7 });
  assert.ok(fishingSpot({ ...p, x: 12, z: 28, y: 0.7 }, geo));
  assert.equal(fishingSpot({ ...p, yaw: Math.PI }, geo), undefined);
  assert.equal(fishingSpot({ ...p, swimming: true }, geo), undefined);
  assert.equal(fishingSpot({ ...p, driving: true }, geo), undefined);
  assert.equal(fishingSpot({ ...p, y: 4.5 }, geo), undefined);
  geo.add({ x: 0, z: 34, w: 5, d: 0.4, top: 4, bottom: -0.5 });
  assert.equal(fishingSpot(p, geo), undefined);
});

test('Early, late, overstrained and abandoned casts do not award fish', () => {
  const { wild, tick, p, messages } = setup();
  const press = () => wild.interact()[1]();
  press();
  press();
  assert.equal(wild.fishing, false);
  press();
  tick(9);
  assert.match(messages.at(-1), /ушла/);
  press();
  tick(p.wildlife.cast.bite);
  press();
  press();
  press();
  assert.match(messages.at(-1), /оборвалась/);
  press();
  p.x += 2;
  tick(0.05);
  assert.equal(wild.fishing, false);
  assert.equal(p.food.fish, 0);
});

test('A bite can be resumed and landed by winding during three slack intervals', () => {
  const { wild, p, tick, saves, advanceUntil } = setup();
  wild.interact()[1]();
  tick(p.wildlife.cast.bite);
  assert.match(wild.interact()[0], /Клюёт/);
  wild.interact()[1]();
  p.wildlife = JSON.parse(JSON.stringify(p.wildlife));
  wild.reset();
  assert.equal(wild.fishing, true);
  for (let i = 0; i < 3; i++) {
    advanceUntil(() => wild.interact()?.[0].includes('Подмотать'));
    wild.interact()[1]();
    assert.equal(p.wildlife.cast.reels, i + 1);
  }
  assert.equal(p.food.fish, 0);
  advanceUntil(() => !wild.fishing);
  assert.equal(p.food.fish, 1);
  assert.equal(saves.length, 1);
  assert.equal(JSON.parse(saves[0]).wildlife.cast, null);
});
