import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, Vector3 } from 'three';
import { treeModel, forest, grassTuft, fernModel, shrubModel } from '../src/woodland.js';
import { sequence, woodlandMaterials, groundCover } from '../src/botany.js';
import { landRects } from '../src/geography.js';
import { shoreEdges, embankments } from '../src/banks.js';
import { environment, breeze } from '../src/weather.js';

globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };

function validate(g) {
  const n = g.attributes.position.count;
  for (const attr of Object.values(g.attributes)) {
    assert.equal(attr.count, n);
    assert.ok(attr.array.every(Number.isFinite));
  }
  assert.ok(g.index.array.every((v) => v < n));
  g.computeBoundingBox();
  const span = g.boundingBox.getSize(new Vector3());
  assert.ok(Math.min(...span) > 0.02);
  return g.index.count / 3;
}

test('Both conifers and both hardwoods retain volume at all three distances', () => {
  for (let variant = 0; variant < 4; variant++) {
    let previous = Infinity;
    for (let level = 0; level < 3; level++) {
      const [wood, crown] = treeModel(variant, level);
      const triangles = validate(wood) + validate(crown);
      assert.ok(triangles < previous);
      assert.ok(wood.boundingBox.min.y <= 0 && wood.boundingBox.max.y > 0.91);
      assert.ok(crown.attributes.flex.array.includes(0) && crown.attributes.flex.array.includes(1));
      if (!level) {
        assert.ok(wood.boundingBox.min.y < -0.012);
        assert.ok(triangles > 3000);
      }
      previous = triangles;
    }
  }
});

test('A trunk and crown have one shared stable transform through approach, hysteresis and culling', () => {
  const parent = new Group(),
    matrix = new Matrix4();
  const tick = forest(parent, [[5, 10, 8, 1, 0.34]], 2, { x: 54, z: 6 });
  for (const [distance, level] of [
    [0, 0],
    [37, 0],
    [41, 1],
    [37, 1],
    [32, 0],
    [88, 1],
    [96, 1],
    [102, 2],
    [92, 2],
    [84, 1],
    [365, null],
    [0, 0],
  ]) {
    tick({ x: 59 + distance, z: 16 });
    const visible = parent.children.filter((b) => b.visible);
    assert.equal(visible.length, level === null ? 0 : 2);
    for (const m of visible) {
      assert.equal(m.count, 1);
      assert.ok(m.name.endsWith('· ' + level));
      m.getMatrixAt(0, matrix);
      assert.deepEqual(new Vector3().setFromMatrixPosition(matrix).toArray(), [5, 2, 10]);
      assert.equal(m.castShadow, level !== 2);
    }
  }
});

test('Grass, bracken and shrubs flex above anchored bases, with identical wind in the shadow pass', () => {
  const random = sequence(52892),
    ref = sequence(52892);
  const grass = grassTuft(random);
  for (let i = 0; i < 90; i++) ref();
  assert.equal(random(), ref(), 'changing grass must not move the roadside colliders');
  for (const g of [grass, fernModel(252), shrubModel()]) {
    validate(g);
    assert.ok(g.attributes.flex.array.some((v) => v > 0));
    assert.ok(g.attributes.flex.array.includes(0));
    assert.ok(g.boundingBox.min.y < 0);
  }
  const mats = woodlandMaterials();
  for (const { mat, depth } of [
    mats.bush,
    groundCover(),
    groundCover('fern_02'),
    { mat: mats.leaves, depth: mats.depth[1] },
    { mat: mats.wood, depth: mats.depth[0] },
  ]) {
    const shader = (m) => {
      const sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '' };
      m.onBeforeCompile(sh);
      assert.equal(sh.uniforms.windTime, breeze.time);
      return sh.vertexShader;
    };
    assert.equal(shader(mat), shader(depth));
    assert.equal(mat.map === mats.wood.map ? null : mat.map, depth.map);
    assert.equal(mat.alphaTest, depth.alphaTest);
  }
});

test('Only exposed banks get a stone face, including at the harbour join', () => {
  const slabs = [...landRects, { x: 0, z: 94, w: 220, d: 44 }];
  const land = (x, z) => slabs.some((b) => Math.abs(b.x - x) < b.w / 2 && Math.abs(b.z - z) < b.d / 2);
  for (const [x, z, dx, dz, nx, nz, len] of shoreEdges()) {
    for (let s = 0.5; s < len; s++) {
      const a = x + s * dx,
        b = z + s * dz;
      assert.ok(land(a - 0.05 * nx, b - 0.05 * nz));
      assert.ok(!land(a + 0.05 * nx, b + 0.05 * nz), [a, b].join(','));
    }
  }
  const scene = new Group();
  const tick = embankments(scene, 1.25);
  tick({ x: -155, z: 185 });
  const g = scene.getObjectByName('Каменистый берег').geometry;
  validate(g);
  assert.equal(g.boundingBox.max.y, 1.25);
  const cells = scene.children.filter((o) => o.isInstancedMesh);
  assert.ok(cells.some((c) => c.visible) && cells.some((c) => !c.visible));
});

test('Leaves settle at the terrain surface and raindrops strike land above the wave plane', () => {
  const scene = new Group();
  const tick = environment(scene, [{ x: 157, y: 6, z: 171 }], [], { floor: () => 1.25 });
  const leaves = scene.children.find((o) => o.geometry?.type === 'ShapeGeometry');
  const rings = scene.children.find((o) => o.geometry?.type === 'RingGeometry');
  const p = { x: 157, z: 171, speed: 0 };
  try {
    breeze.squall.value = 1;
    for (let i = 1; i <= 30; i++) tick(i / 30, 1 / 30, p);
    assert.ok(leaves.count && rings.count);
    for (const obj of [leaves, rings])
      for (let i = 0; i < obj.count; i++) assert.ok(obj.instanceMatrix.array[i * 16 + 13] >= 1.25);
    tick(2, 1 / 30, { ...p, z: 300 });
    assert.equal(leaves.count, 0);
  } finally {
    breeze.squall.value = 0;
  }
});
