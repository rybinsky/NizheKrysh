import test from 'node:test';
import assert from 'node:assert/strict';
import { relief, datum } from '../src/relief.js';
import { sites, roads, landRects } from '../src/geography.js';
import { space } from '../src/traverse.js';
import { fresh } from '../src/expedition.js';
import { beginRoll } from '../src/parkour.js';
import { placement } from '../src/placement.js';

const h = relief();
const geo = space(landRects.map((o) => ({ ...o, bottom: -3, top: datum, terrain: true })));
geo.setRelief(h);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, [a, b].join(' / '));
test('Shore, forest camp, crossroads, sites and historic house pads are level', () => {
  for (const [x, z] of [...roads, ...sites, [38, 147], [32, 138], [-375, 686], [170, 454]])
    near(h.sample(x, z), datum);
  const saved = relief([{ x: -316, z: 546 }]);
  assert.ok(h.sample(-316, 546) > 9);
  for (const x of [-320, -312]) for (const z of [542, 550]) near(saved.sample(x, z), datum);
});
test('Terrain ray matches interpolation at vertical, oblique and grazing contacts, with camera radius', () => {
  const x = -55.25,
    z = 250.22,
    y = h.sample(x, z);
  assert.ok(y > 3);
  for (const r of [0, 0.14]) {
    near(geo.ray({ x, y: y + 4, z }, { x: 0, y: -1, z: 0 }, 12, r).distance, 4 - r);
    const d = { x: 0.6, y: -0.8, z: 0 };
    near(geo.ray({ x: x - 6, y: y + 8 + r, z }, d, 14, r).distance, 10);
  }
  const hit = geo.ray({ x: 0, y: 3, z: 250 }, { x: -1, y: 0, z: 0 }, 90);
  assert.ok(hit?.solid.terrain);
  near(h.sample(-hit.distance, 250), 3);
  assert.equal(geo.ray({ x: -93, z: 1, y: 4 }, { x: 0, y: -1, z: 0 }, 8), null);
});
test('Feet and shoulder roll follow the mesh through uphill and downhill travel', () => {
  for (const sign of [-1, 1]) {
    const p = { ...fresh(), x: -55, z: 250, y: h.sample(-55, 250), yaw: (sign * Math.PI) / 2 };
    const start = p.y;
    for (let n = 0; n < 80; n++) {
      geo.walk(p, { f: 1, h: 0, run: true }, 1 / 48, n / 48);
      near(p.y, h.sample(p.x, p.z));
      assert.ok(p.grounded);
    }
    assert.ok(Math.abs(p.y - start) > 0.4);
    assert.equal(beginRoll(p, geo), '');
    for (let n = 0; n < 70 && p.roll; n++) {
      geo.walk(p, { f: 0, h: 0 }, 1 / 60, n / 60);
      near(p.y, h.sample(p.x, p.z));
    }
    assert.equal(p.roll, null);
  }
});
test('Construction rejects an unsupported pad before resources are spent', () => {
  const p = { ...fresh(), x: -55, z: 250, y: h.sample(-55, 250), builds: [] };
  assert.match(placement(p, 'floor', 0, geo).error, /ровн/);
});
