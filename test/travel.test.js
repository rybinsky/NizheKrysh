import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fresh } from '../src/expedition.js';
import { worldLimit } from '../src/bounds.js';
import { space } from '../src/traverse.js';
import { beginRoll } from '../src/parkour.js';
import { cadence } from '../src/gait.js';
import { motionLayer, poseClock } from '../src/motionLayer.js';
import { motions } from '../src/movement.js';

const road = { x: 0, z: 0, w: 24, d: 2 * worldLimit + 20, bottom: -1, top: 1.25 };
const track = space([road]);
const player = () => ({ ...fresh(), z: 0 });
const forward = { f: 1, h: 0 };
const sprint = { ...forward, run: true };
function advance(p, input, seconds, geo = track, hz = 60) {
  for (let i = 0; i < seconds * hz; i++) geo.walk(p, input, 1 / hz, i / hz);
}

test('Fast starts and sustained overland travel agree across frame rates without stamina surges', () => {
  const distances = [];
  for (const hz of [12, 30, 60, 120]) {
    const p = player();
    advance(p, sprint, 1, track, hz);
    assert.ok(p.speed > 7.5 && -p.z > 6.5 && -p.z < 7);
    let previous = p.speed;
    for (let i = 0; i < 29 * hz; i++) {
      track.walk(p, sprint, 1 / hz, i / hz);
      assert.ok(p.speed <= previous + 1e-5 && p.speed > 5.5);
      previous = p.speed;
    }
    distances.push(-p.z);
    assert.ok(-p.z > 199 && p.energy >= 22 && !p.tired);
    assert.equal(beginRoll(p, track), '');
  }
  assert.ok(Math.max(...distances) - Math.min(...distances) < 0.1);
});

test('A sprint reversal brakes before changing direction, especially on wet ground', () => {
  const p = player();
  advance(p, sprint, 1);
  const wet = { ...p };
  const backward = { ...sprint, f: -1 };
  advance(p, backward, 0.1);
  advance(wet, { ...backward, wet: 1 }, 0.1);
  assert.ok(p.vz < 0 && wet.vz < p.vz);
  advance(p, backward, 0.4);
  assert.ok(p.vz > 6);
});

test('Normal run, indoor control, combat and diagonal input have distinct speed limits', () => {
  const speed = (input) => {
    const p = player();
    advance(p, input, 1);
    return p.speed;
  };
  assert.ok(speed(forward) > 4.4);
  assert.ok(speed({ ...forward, indoor: true }) < 3.5);
  assert.ok(speed({ ...sprint, melee: true }) < 2.5);
  assert.ok(speed({ ...sprint, aim: true }) < 2);
  assert.ok(Math.abs(speed({ ...sprint, h: 1 }) - speed(sprint)) < 1e-6);
});

test('Thin walls stop the sprint even on a long frame and standing against them costs no stamina', () => {
  const wall = { x: 0, z: -5, w: 2, d: 0.01, bottom: 1.25, top: 4 };
  const p = player();
  const geo = space([road, wall]);
  advance(p, sprint, 1, geo, 12);
  assert.ok(p.z > -4.72 && p.z < -4.65);
  const phase = p.stepPhase, stamina = p.energy;
  advance(p, sprint, 2, geo, 12);
  assert.ok(p.energy >= stamina && p.speed === 0);
  assert.ok(Math.abs(p.stepPhase - phase) < 0.02);
});

test('A narrow edge accepts a late jump and an imminent landing buffers one tap, without double-jump', () => {
  const geo = space([{ ...road, z: 1.8, d: 4 }]);
  const p = player();
  p.vz = -4.45;
  advance(p, forward, 0.15, geo);
  assert.ok(!p.grounded && p.vy < 0);
  geo.walk(p, { ...forward, jump: true }, 1 / 60, 0);
  const v = p.vy;
  assert.ok(v > 3);
  geo.walk(p, { ...forward, jump: true }, 1 / 60, 0);
  assert.ok(p.vy < v);
  const q = { ...player(), y: 1.34, grounded: false, vy: -2 };
  track.walk(q, { ...forward, jump: true }, 1 / 60, 0);
  advance(q, forward, 0.08);
  assert.ok(q.vy > 3);
});

test('Travel, mantling, rolling, pathfinding and diagonal visibility work at the new map edges', () => {
  const p = { ...player(), z: -worldLimit + 0.8 };
  assert.equal(track.ground(0, p.z), road.top);
  assert.equal(track.ground(0, -worldLimit - 1), null);
  assert.ok(beginRoll(p, track));
  assert.ok(!track.climb(p, 0, road.top, -worldLimit - 0.2));
  advance(p, sprint, 1);
  assert.ok(-p.z <= worldLimit && -p.z > worldLimit - 0.1);
  const tower = { x: 600, z: 600, w: 0.05, d: 0.05, bottom: 0, top: 2 };
  const ray = space([tower]).ray({ x: -600, y: 1, z: -600 }, new Vector3(1, 0, 1).normalize(), 1800);
  assert.equal(ray?.solid, tower);
});

test('A swimmer finishes a mantle grounded on the new embankment without a stray crawl pose', () => {
  const shore = space([{ ...road, x: 370, z: 365, d: 10 }]);
  const p = { ...player(), x: 370, z: 370.4, y: -0.9, swimming: true, grounded: false };
  shore.walk(p, { ...forward, jump: true }, 1 / 60, 0);
  assert.ok(p.transition);
  shore.walk(p, forward, 0.44, 0.44);
  assert.ok(!p.transition && p.grounded && !p.swimming);
  assert.equal(p.y, road.top);
});

test('The playable rig plants each boot during stance and the sprint clip loops without a pose snap', async () => {
  const data = await readFile(new URL('../assets/people/man.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  );
  scene.rotation.y = Math.PI;
  const body = new Group();
  body.add(scene);
  const j = {};
  scene.traverse((o) => {
    if (o.isBone) j[o.name] = o;
  });
  j.Hips = j.hip;
  const local = (b) => b.getWorldPosition(new Vector3());
  const travel = motionLayer(j, body, local);
  const mixer = new AnimationMixer(body);
  const run = motions(0).find((a) => a.name === 'Run');
  const updatePose = poseClock(mixer, j);
  const clip = mixer.clipAction(run).play();
  clip.timeScale = 0;
  for (const speed of [4.45, 5.6, 7.6]) {
    function pose(phase, landing = {}) {
      body.position.y = 0;
      clip.time = phase * run.duration;
      updatePose(1 / 60);
      travel({ grounded: true, speed, ...landing }, phase, 1, true);
    }
    for (const [offset, bone] of [[0, j.rToes], [0.5, j.lToes]]) {
      const planted = [];
      for (let i = 0; i < 15; i++) {
        const u = i / 120;
        pose(offset + u);
        const toe = local(bone);
        assert.ok(toe.y > 0 && toe.y < 0.055);
        planted.push(toe.z - u * speed / cadence(speed));
      }
      assert.ok(Math.max(...planted) - Math.min(...planted) < 0.05);
    }
    pose(1 - 1e-6);
    const foot = local(j.lFoot);
    pose(0);
    assert.ok(foot.distanceTo(local(j.lFoot)) < 1e-4);
    pose(0.36, { landTime: 0.317, landPower: 1 });
    const settled = local(j.rFoot);
    pose(0.36);
    assert.ok(settled.distanceTo(local(j.rFoot)) < 0.001);
  }
});
