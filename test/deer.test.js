import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { deer } from '../src/deer.js';

const pose = () => ({ x: 0, y: 0, z: 0, yaw: 0, graze: 0, phase: 0, speed: 0, id: 0, fall: 0 });
const meshOf = (art) => art.root.children.find((o) => o.isSkinnedMesh);

test('One skin per animal, shared materials and independent head tracking', () => {
  const scene = new Scene();
  const stag = deer(scene, true),
    male = deer(scene, true),
    doe = deer(scene, false);
  assert.equal(meshOf(stag).geometry, meshOf(male).geometry);
  assert.equal(meshOf(stag).material, meshOf(doe).material);
  assert.notEqual(meshOf(stag).skeleton, meshOf(male).skeleton);
  const a = pose();
  const muzzle = () =>
    stag
      .sample()
      .filter((q) => q.head)
      .at(-1)
      .center.clone();
  stag.pose(a, 0, 0);
  const rest = muzzle();
  for (const side of [-1, 1]) {
    stag.pose({ ...a, listen: 1, gaze: side }, 0, 0);
    const alert = muzzle();
    assert.ok(alert.y > rest.y && alert.x * side > 0.25);
  }
});

test('Planted hooves stay fixed during walking and galloping at different frame rates', () => {
  const art = deer(new Scene(), true);
  for (const speed of [0.96, 8.8])
    for (const hz of [30, 60, 120]) {
      const a = { ...pose(), speed };
      const dt = 1 / hz;
      let prev,
        flight = false,
        contact = false;
      const grounded = (point) => Math.abs(point.y - 0.001) < 1e-6;
      for (let j = 0; j < hz * 1.25; j++) {
        a.z -= speed * dt;
        art.pose(a, j * dt, dt);
        art.root.updateMatrixWorld();
        const soles = art.hooves.map((o) => new Vector3(0, -0.083, -0.031).applyMatrix4(o.matrixWorld));
        const supports = soles.filter(grounded).length;
        if (speed < 1) assert.ok(supports >= 2);
        if (!supports) flight = true;
        if (prev)
          soles.forEach((p, i) => {
            if (grounded(p) && grounded(prev[i])) {
              contact = true;
              assert.ok(Math.abs(p.z - prev[i].z) < 1e-4);
            }
          });
        prev = soles;
      }
      assert.ok(contact);
      assert.equal(flight, speed > 1);
    }
});

test('Cloven hoof mesh clears the ground through acceleration and braking', () => {
  const art = deer(new Scene(), false);
  const a = pose(),
    mesh = meshOf(art);
  const vertex = new Vector3();
  const hooves = art.hooves.map((o) => o.index);
  const indices = mesh.geometry.attributes.skinIndex;
  const toes = [];
  for (let i = 0; i < indices.count; i++) if (hooves.includes(indices.getX(i))) toes.push(i);
  assert.ok(toes.length);
  for (let j = 0; j <= 120; j++) {
    a.speed = Math.min(8.8, (j * 13) / 60, ((120 - j) * 8) / 60);
    art.pose(a, j / 60, 1 / 60);
    art.root.updateMatrixWorld();
    for (const i of toes) assert.ok(mesh.getVertexPosition(i, vertex).y >= 0);
  }
});
