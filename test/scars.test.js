import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { scars } from '../src/scars.js';
import { space } from '../src/traverse.js';

test('No DOM needed for a bounded, serializable history. Oldest impacts expire first.', () => {
  const floor = { x: 0, z: 0, w: 80, d: 80, bottom: -0.25, top: 0 };
  const world = space([floor]);
  const scene = new Scene(),
    result = scars(scene, world.ray);
  const down = new Vector3(0, -1, 0);
  for (let i = 0; i < 109; i++) result.hit(new Vector3(i * 0.25, 0, 0), down, floor, 'rifle');
  result.tick(1 / 60);
  const records = result.save();
  assert.equal(records.length, 100);
  assert.equal(records[0][0], 2.25);
  assert.deepEqual(records[0].slice(3, 6), [0, 1, 0]);
  result.restore(records);
  assert.deepEqual(result.save(), records);
  result.restore([null, [1, 2, 3], ['x', 'y', 'z', 1, 0, 0, 2, 3, 4]]);
  assert.deepEqual(result.save(), []);
});
