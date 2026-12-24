import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3, Matrix4 } from 'three';
import { space } from '../src/traverse.js';
import { drive, exitSpot, hull, initialCar, canDrive, axle, halfTrack } from '../src/road.js';
import { truckArt } from '../src/truckArt.js';
import { deer } from '../src/deer.js';
import { wildlife } from '../src/wildlife.js';
import { fresh } from '../src/expedition.js';
const roadHill = (x, z) => 5.4 + 0.13 * x + 0.17 * (z - 150);
function terrain(sample = roadHill) {
  const geo = space([{ x: 0, z: 150, w: 80, d: 54, bottom: -4, top: 1.25, terrain: true }]);
  geo.setRelief({ sample, ray: () => Infinity });
  return geo;
}
const car = () => ({ ...initialCar(), z: 150, y: 5.4 });
test('Tyres follow a grade and the driver exits onto the side slope, never through a wall', () => {
  const geo = terrain();
  const c = car();
  assert.ok(canDrive(c, geo));
  assert.equal(drive(c, 0.7, { turn: 0, gas: 1 }, geo), 0);
  assert.ok(c.z > 150 && c.y === geo.relief(c.x, c.z));
  const first = exitSpot(c, geo, []);
  assert.equal(first.y, geo.relief(first.x, first.z));
  assert.ok(Math.abs(first.y - c.y) > 0.12);
  geo.add({ ...first, w: 0.2, d: 1, bottom: first.y, top: first.y + 2 });
  const next = exitSpot(c, geo, []);
  assert.ok(next.x < 0);
  assert.equal(next.y, geo.relief(next.x, next.z));
  for (const o of hull(c, geo.relief)) assert.equal(o.bottom, geo.relief(o.x, o.z));
  assert.ok(!canDrive({ ...c, z: 176 }, geo));
  assert.ok(
    !canDrive(
      car(),
      terrain((x, z) => (z > 151 ? 6.4 : 5.4)),
    ),
  );
});
test('Coasting, acceleration, brake hold and stopping distance respond to gravity and tyre grip', () => {
  const run = (grade, gas, brake, wet = 0) => {
    const c = car(),
      geo = terrain((x, z) => 5.4 + grade * (z - 150));
    if (brake) c.speed = 7;
    for (let i = 0; i < (brake ? 180 : 60); i++)
      assert.equal(drive(c, 1 / 60, { gas, brake, turn: 0, wet }, geo), 0);
    if (brake) assert.equal(c.speed, 0);
    return c.z;
  };
  assert.ok(run(0.18, 1, false) < run(0, 1, false));
  assert.ok(run(0.18, 0, false) < 150);
  assert.ok(run(-0.18, 0, false) > 150);
  assert.ok(run(0.18, 0, true) < run(-0.18, 0, true));
  assert.ok(run(-0.18, 0, true, 1) > run(-0.18, 0, true));
});
function mockCanvas() {
  const gradient = () => ({ addColorStop() {} });
  const ctx = new Proxy(
    {
      createRadialGradient: gradient,
      createLinearGradient: gradient,
      getImageData: () => ({ data: new Uint8ClampedArray(0) }),
    },
    { get: (o, k) => o[k] || (() => {}) },
  );
  global.document = { createElement: () => ({ getContext: () => ctx }) };
}
test('All four rendered tyres and ground decals meet the same tilted plane after turning', () => {
  mockCanvas();
  try {
    const art = truckArt(new Scene(), {}, false, roadHill);
    const c = car();
    for (const yaw of [0, 0.59, Math.PI, -1.73]) {
      c.yaw = yaw;
      art(c, 0, 0.01, false, false, true);
      art.mesh.updateMatrixWorld();
      const wheels = art.mesh.children.filter(
        (o) => Math.abs(o.position.x) === halfTrack && Math.abs(o.position.z) === axle,
      );
      assert.equal(wheels.length, 4);
      for (const w of wheels) {
        const p = new Vector3(0, -0.415, 0).applyMatrix4(w.matrixWorld);
        assert.ok(Math.abs(p.y - roadHill(p.x, p.z)) < 1e-5);
      }
      for (const set of art.mesh.children.slice(-2)) {
        const decal = set.children[0];
        const pos = decal.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(decal.matrixWorld);
          assert.ok(Math.abs(p.y - roadHill(p.x, p.z)) < 0.025);
        }
      }
    }
  } finally {
    delete global.document;
  }
});
test('Independent hoof contact survives different slopes under the fore and hind legs', () => {
  const sample = (x, z) => 2 + 0.14 * x + 0.19 * Math.max(0, z);
  const a = { x: 0, z: 0, yaw: 0.41, graze: 0, phase: 0, speed: 0, id: 0, fall: 0 };
  const art = deer(new Scene(), true, 1, sample);
  const mesh = art.root.children.find((o) => o.isSkinnedMesh);
  const { skinIndex } = mesh.geometry.attributes;
  const vertex = new Vector3();
  for (let i = -10; i <= 10; i++) {
    a.z = i * 0.07;
    a.y = sample(a.x, a.z);
    art.pose(a, i * 0.01, 0);
    art.root.updateMatrixWorld();
    const contact = new Map(art.hooves.map((h) => [h.index, Infinity]));
    for (let j = 0; j < skinIndex.count; j++) {
      const id = skinIndex.getX(j);
      if (!contact.has(id)) continue;
      mesh.getVertexPosition(j, vertex).applyMatrix4(mesh.matrixWorld);
      contact.set(id, Math.min(contact.get(id), vertex.y - sample(vertex.x, vertex.z)));
    }
    for (const height of contact.values()) assert.ok(height > -0.003 && height < 0.012, String(height));
  }
});
test('Reloaded deer, hoof shadows and harvest interaction follow the local terrain', () => {
  mockCanvas();
  try {
    const surface = (x, z) => 5.8 + 0.12 * (x - 11) + 0.14 * (z - 135);
    const p = {
      ...fresh(),
      x: 11,
      y: surface(11, 136.9),
      z: 136.9,
      crouch: true,
      food: { meat: 0, fish: 0 },
    };
    const scene = new Scene();
    const w = wildlife(scene, p, terrain(surface), { tell() {}, save() {} });
    const d = w.bodies[0].actor;
    assert.equal(d.y, surface(d.x, d.z));
    d.state.y = 1.25;
    w.reset();
    assert.equal(d.y, surface(d.x, d.z));
    const patches = scene.children.find(
      (o) => o.isInstancedMesh && o.geometry.type === 'PlaneGeometry' && o.count >= 5,
    );
    assert.ok(patches);
    const m = new Matrix4();
    for (let j = 0; j < 5; j++) {
      patches.getMatrixAt(j, m);
      const q = new Vector3().setFromMatrixPosition(m);
      assert.ok(Math.abs(q.y - surface(q.x, q.z) - 0.013) < 1e-5);
    }
    w.hit(d, 100);
    w.tick(1, 0.7);
    assert.ok(w.interact());
  } finally {
    delete global.document;
  }
});
