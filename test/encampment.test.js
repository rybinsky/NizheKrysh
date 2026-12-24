import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { encampment } from '../src/encampment.js';
import { space } from '../src/traverse.js';
import { placement } from '../src/placement.js';
import { fresh } from '../src/expedition.js';
import { initCamp } from '../src/camp.js';
import { initCampaign } from '../src/campaign.js';
import { initCommunity } from '../src/community.js';
import { breeze } from '../src/weather.js';

const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  },
  { get: (o, k) => o[k] || (() => {}) },
);
global.document = { createElement: () => ({ getContext: () => ctx }) };
const scene = new Scene();
const geo = space([{ x: 38, z: 147, w: 120, d: 120, bottom: -3, top: 1.25 }]);
const tick = encampment(scene, geo);
const p = { ...fresh(), x: 38, z: 149.75 };
initCamp(p);
initCampaign(p);
initCommunity(p);
tick(p, 1);

test('camp fixtures leave the radio aisle and the first building plot accessible', () => {
  assert.equal(placement(p, 'floor', 0, geo).error, '');
  assert.equal(geo.clear(38, 1.25, 136.4), true);
  assert.equal(geo.clear(37, 1.25, 135.46), false);
  assert.equal(geo.clear(34, 1.25, 140), false);
  const aim = { x: 0, y: 0, z: -1 };
  const origin = { x: 37.62, y: 2.4, z: 136.4 };
  assert.ok(Math.abs(geo.ray(origin, aim, 1).distance - 0.81) < 1e-6);
  assert.equal(geo.ray({ ...origin, y: 2.6 }, aim, 1), null);
});

test('station details are merged per material and loose canvas remains wind-driven', () => {
  const station = scene.getObjectByName('Полевая станция');
  assert.ok(station.children.length <= 14);
  const cloth = station.children.find((o) => o.geometry.attributes.flex);
  assert.ok(cloth.geometry.attributes.flex.array.some((v) => v > 0.85));
  assert.ok(cloth.geometry.attributes.flex.array.includes(0));
  for (const mesh of station.children) {
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    assert.equal(mesh.castShadow, !mesh.material.isMeshBasicMaterial);
  }
});

test('distant sparks are hidden while the lights remain stable on approach', () => {
  const fire = scene.getObjectByName('Пламя');
  const lights = () => scene.children.filter((o) => o.isPointLight && o.visible);
  const nearLights = lights();
  assert.equal(nearLights.length, 2);
  assert.ok(
    nearLights.some((o) => Math.abs(o.position.x - 36.65) < 1e-6 && Math.abs(o.position.y - 3.34) < 1e-6),
  );
  for (const x of [150, 310]) {
    tick({ ...p, x }, 1);
    assert.equal(fire.parent.visible, false);
    assert.deepEqual(lights(), nearLights);
  }
  tick(p, 1);
  assert.equal(fire.parent.visible, true);
});

test('squalls reduce both flame height and emitted light at the same simulation time', () => {
  const fire = scene.getObjectByName('Пламя');
  const light = scene.children.find((o) => o.isPointLight && o.position.x === 34);
  const height = () => {
    fire.geometry.computeBoundingBox();
    return fire.geometry.boundingBox.max.y;
  };
  const dry = height(),
    power = light.intensity;
  breeze.squall.value = 1;
  tick(p, 1);
  assert.ok(height() > 0 && height() < dry);
  assert.ok(light.intensity > 0 && light.intensity < power);
  breeze.squall.value = 0;
});

test('a walking route links the building plot, radio, hearth and sleeping quarters', () => {
  function path(x, z, u, v) {
    for (let i = 0; i <= 100; i++) {
      const px = x + ((u - x) * i) / 100,
        pz = z + ((v - z) * i) / 100;
      assert.ok(geo.clear(px, 1.25, pz, 0.35), 'blocked at ' + [px, pz]);
      assert.equal(geo.floor(px, pz, 1.25), 1.25);
    }
  }
  path(38, 149.75, 38, 139);
  path(38, 139, 37.1, 136.48);
  path(38, 139, 35.43, 140);
  path(38, 139, 45.7, 139.3);
  path(45.7, 139.3, 45.7, 136.2);
  for (const [x, z] of [
    [30.91, 138.77],
    [31.43, 140.2],
    [41.74, 132.41],
    [43.87, 137.95],
    [46.89, 136.63],
  ])
    assert.equal(geo.clear(x, 1.25, z, 0.285), false);
});

test('yard parts are batched, finite and culled with distance', () => {
  const yard = scene.getObjectByName('Двор общины');
  assert.ok(yard.children.length <= 14);
  assert.ok(yard.children.find((o) => o.geometry.attributes.flex?.array.some((v) => v > 4)));
  for (const mesh of yard.children) {
    for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  }
  tick({ ...p, x: 201 }, 1);
  assert.equal(yard.visible, false);
  tick(p, 1);
  assert.equal(yard.visible, true);
});

test('the plume and the hearth sample one moving 3D density field', () => {
  const fire = scene.getObjectByName('Пламя'),
    smoke = scene.getObjectByName('Дым');
  assert.ok(smoke.isInstancedMesh);
  assert.equal(fire.material.uniforms.field.value.isData3DTexture, true);
  assert.equal(smoke.material.uniforms.field.value, fire.material.uniforms.field.value);
  tick(p, 14);
  assert.equal(smoke.material.uniforms.clock.value, 14);
  assert.equal(fire.material.uniforms.wind, breeze.gust);
});
