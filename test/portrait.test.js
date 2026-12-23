import test from 'node:test';
import assert from 'node:assert/strict';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readFile } from 'node:fs/promises';
import { refineHead } from '../src/portrait.js';
for (const rig of ['man', 'woman']) {
  test(rig + ' head subdivision retains bone weights, UVs and normals', async () => {
    const data = await readFile(new URL('../assets/people/' + rig + '.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      '',
    );
    const head = scene.getObjectByName('Head'),
      g = refineHead(head.geometry);
    assert.equal(g.index.count, head.geometry.index.count * 4);
    const a = g.attributes;
    for (const attr of Object.values(a)) {
      assert.equal(attr.count, a.position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(g.index.array.every((n) => n < a.position.count));
    assert.ok(a.skinIndex.array.every((k) => k < head.skeleton.bones.length));
    for (let i = 0; i < a.position.count; i++) {
      const total = [0, 1, 2, 3].reduce((n, c) => n + a.skinWeight.getComponent(i, c), 0);
      assert.ok(Math.abs(total - 1) < 0.001);
      assert.ok(Math.abs(Math.hypot(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)) - 1) < 0.01);
    }
  });
}
