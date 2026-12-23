import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { fresh, buy } from '../src/expedition.js';
import { space } from '../src/traverse.js';
import { shoulders } from '../src/camera.js';

const floor = { x: 0, z: 0, bottom: -0.3, top: 1.25, w: 60, d: 60 };
const ground = space([floor]);
const person = () => ({ ...fresh(), z: 0, pitch: 0 });
function step(p, frames, input = {}, scene = ground) {
  for (let i = 0; i < frames; i++)
    scene.walk(p, { f: 0, h: 0, ...input }, 1 / 60, i / 60, (n) => (p.hp -= n));
}
test('Shoulder camera retracts immediately and eases out once the obstruction opens', () => {
  const p = person(),
    cam = new PerspectiveCamera(),
    view = shoulders();
  const barrier = { x: 0, z: 1.4, bottom: 1.25, top: 4, w: 6, d: 0.3 };
  const scene = space([floor, barrier]);
  const update = () => view(cam, p, scene, { aim: 0, recoil: 0 }, 1 / 60, false);
  const limit = update();
  assert.ok(cam.position.z < 1.12 && limit > 0);
  barrier.open = true;
  const next = update();
  assert.ok(next > limit && next < 2);
  for (let i = 0; i < 50; i++) update();
  assert.ok(cam.position.z > 3.2);
});
test('Shattered window passes a projectile but still constrains the camera', () => {
  const pane = { x: 0, z: 1.3, y: 2.66, nz: 1, nx: 0, h: 2, w: 2, broken: true };
  const geo = space([floor], [pane]);
  assert.equal(geo.ray(new Vector3(0, 2.66, 0), new Vector3(0, 0, 1), 4), null);
  const cam = new PerspectiveCamera();
  shoulders()(cam, person(), geo, { aim: 0, recoil: 0 }, 1 / 60, false);
  assert.ok(cam.position.z < 1.2);
});
test('Sprint costs stamina and wet boards increase stopping distance', () => {
  const walk = person(),
    dry = person();
  step(walk, 60, { f: 1 });
  step(dry, 60, { f: 1, run: true });
  assert.ok(dry.z < walk.z - 1 && dry.energy < walk.energy);
  const wet = { ...dry };
  step(dry, 22);
  step(wet, 22, { wet: 1 });
  assert.ok(wet.z < dry.z - 0.08);
});
test('A jump preserves takeoff speed, then settles on the floor', () => {
  const p = person();
  step(p, 40, { f: 1 });
  step(p, 1, { jump: true });
  const takeoff = p.z;
  step(p, 15);
  assert.ok(!p.grounded && p.y > 1.6 && p.z < takeoff - 0.55);
  step(p, 60);
  assert.ok(p.grounded && p.y === 1.25 && p.hp === 100);
});
test('Falling into water produces a splash while the equivalent landing on concrete hurts', () => {
  const p = { ...person(), y: 8, grounded: false },
    swimmer = { ...p };
  step(p, 120);
  step(swimmer, 120, {}, space([]));
  assert.ok(p.hp < 100 && p.grounded);
  assert.ok(swimmer.swimming && swimmer.splash > 0 && swimmer.hp === 100);
});
test('A replacement axe has full durability, duplicate purchases cost nothing', () => {
  const p = { ...person(), durability: 0 };
  assert.equal(buy(p, 'axe'), true);
  assert.equal(p.durability, 100);
  assert.equal(buy(p, 'axe'), false);
  assert.equal(buy(p, 'rifle'), false);
  assert.equal(p.marks, 40);
});
