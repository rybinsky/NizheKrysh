import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { upland } from '../src/upland.js';
import { mainland } from '../src/mainland.js';
import { landRects, roads, sites } from '../src/geography.js';
import { space } from '../src/traverse.js';
import { drive, initialCar, asphalt } from '../src/road.js';
import { delta } from '../src/route.js';

const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  },
  { get: (o, k) => o[k] || (() => {}) },
);
global.document = { createElement: () => ({ getContext: () => ctx }) };
const scene = new Scene();
const geo = space(upland(scene).solids);
const tick = mainland(scene, geo);

test('both lanes remain clear at every road bend, stream seam and market exit', () => {
  const routes = [[-110, 90, 110, 90], [0, 78, 0, 116], ...roads];
  for (const [a, b, c, d] of routes) {
    const length = Math.hypot(c - a, d - b);
    for (let s = 0; s <= length; s += 0.53)
      for (const off of [-4, -2, 0, 2, 4]) {
        const x = a + ((c - a) * s + (d - b) * off) / length,
          z = b + ((d - b) * s - (c - a) * off) / length;
        assert.ok(
          asphalt({ x, z }) && geo.floor(x, z, 1.34, 0.01) === 1.25 && geo.clear(x, 1.25, z, 0.43),
          'road ' + [x, z],
        );
      }
  }
});

test('campaign consoles have dry footing and clear approaches even when other groves are culled', () => {
  assert.ok(landRects.reduce((area, b) => area + b.w * b.d, 0) > 600000);
  for (const [x, z, name] of sites) {
    tick({ x, z }, 7);
    assert.ok(scene.getObjectByName(name).visible);
    for (let a = 0; a < 6.28; a += 0.24)
      for (let r = 0; r <= 4; r += 0.35) {
        const u = x + r * Math.sin(a),
          v = z + r * Math.cos(a);
        assert.ok(geo.clear(u, 1.25, v, 0.38) && geo.floor(u, v, 1.25) === 1.25, name);
      }
  }
});

test('the working truck can complete the entire beltway without hitting a collider', () => {
  const car = { ...initialCar(), x: -10, z: 90, yaw: -Math.PI / 2, pickup: true };
  const line = [[-10, 90, -110, 90]];
  for (const road of roads) {
    line.push(road);
    if (road[2] === 110 && road[3] === 90) break;
  }
  line.push([110, 90, 10, 90]);
  const points = [];
  for (const [x, z, u, v] of line) {
    const n = Math.ceil(Math.hypot(u - x, v - z) / 2);
    for (let i = 1; i <= n; i++) points.push([x + ((u - x) * i) / n, z + ((v - z) * i) / n]);
  }
  let i = 0;
  for (let step = 0; step < 5000; step++) {
    while (i < points.length && Math.hypot(points[i][0] - car.x, points[i][1] - car.z) < 9) i++;
    if (i === points.length) break;
    const [x, z] = points[i];
    const turn = Math.max(-1, Math.min(1, delta(Math.atan2(x - car.x, car.z - z) - car.yaw) * 1.3));
    const impact = drive(car, 0.08, { gas: car.speed < 11 ? 1 : 0, turn }, geo);
    assert.equal(impact, 0, 'collision ' + JSON.stringify(car));
    assert.ok(asphalt(car));
  }
  assert.equal(i, points.length);
});

test('the new highway allows cruising but momentum survives a verge crossing', () => {
  const car = { ...initialCar(), x: -30, z: 90, yaw: -Math.PI / 2 };
  for (let i = 0; i < 110; i++) drive(car, 0.08, { gas: 1, turn: 0 }, geo);
  assert.ok(car.speed > 23);
  const speed = car.speed;
  car.z = 95.2;
  drive(car, 0.02, { gas: 1, turn: 0 }, geo);
  assert.ok(car.speed < speed && car.speed > speed - 1);
});

test('dam gates follow the chosen channel and saved clock while sound falls off with distance', () => {
  const p = { x: 0, z: 630, campaign: { done: {}, damTime: 340 } };
  const top = scene.getObjectByName('Верхний канал');
  const low = scene.getObjectByName('Нижний канал');
  assert.equal(tick(p, 339), 0);
  assert.equal(top.position.y, 0);
  p.campaign.done.dam = 'people';
  tick(p, 342.5);
  assert.ok(top.position.y > 1 && top.position.y < 2);
  assert.equal(low.position.y, 0);
  const gain = tick(p, 346);
  assert.ok(gain > 0);
  const full = top.position.y;
  p.campaign.done.dam = 'works';
  tick(p, 346);
  assert.equal(low.position.y, full);
  assert.equal(top.position.y, 0);
  p.campaign.done.dam = 'joint';
  for (const elapsed of [6, 21, 22, 24, 26, 46, 48]) {
    tick(JSON.parse(JSON.stringify(p)), 340 + elapsed);
    assert.ok(Math.abs(top.position.y + low.position.y - full) < 1e-7);
    if (elapsed === 22) assert.equal(low.position.y, top.position.y);
    if (elapsed === 26) assert.equal(low.position.y, full);
  }
  assert.ok(tick({ ...p, z: 70 }, 400) < gain * 0.01);
});
