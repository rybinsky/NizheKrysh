import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene } from 'three';
import { islands } from '../src/islands.js';
import { flats } from '../src/flats.js';
import { fresh, plots, docks } from '../src/expedition.js';
import { space } from '../src/traverse.js';
import { fleet } from '../src/fleet.js';

const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  },
  { get: (o, k) => o[k] || (() => {}) },
);
global.document = { createElement: () => ({ getContext: () => ctx }) };

const scene = new Scene(),
  camera = new PerspectiveCamera(54, 1, 0.045, 1100);
const land = islands(scene),
  houses = flats(scene, plots);
const blocks = land.blocks.concat(houses.blocks.slice(6));
const geo = space(land.solids.concat(houses.solids), houses.windows);

for (const index of [0, 1])
  for (const dt of [1 / 60, 0.08]) {
    test(`${index === 0 ? 'Cutter' : 'Skiff'} can cruise, land, reboard and depart all three docks at dt=${dt}`, () => {
      const player = fresh();
      const boats = fleet(new Scene(), blocks, geo, () => {});
      const ship = boats.boats[index];
      const initial = { x: ship.x, z: ship.z, yaw: ship.yaw };
      for (const i of [1, 2, 0, 1]) {
        // Occupy the last free side of the starting pier on the return leg.
        if (i === 0 && dt === 0.08) Object.assign(boats.boats[4], initial);
        boats.board(ship, player);
        boats.route(docks[i]);
        let t = 0;
        for (; t < 40; t += dt) {
          assert.ok(boats.path.length, 'No route or unexpected collision');
          boats.tick(player, t, dt, { gas: 1, turn: 0, brake: false }, camera);
          if (boats.path.length === 1 && Math.abs(ship.speed) < 0.04 && boats.landing()) break;
        }
        assert.ok(t < 40, 'Did not arrive');
        boats.leave(player);
        assert.ok(player.grounded && !player.swimming && !player.driving);
        assert.equal(player.y, 0.7);
        assert.ok(Math.abs(player.x - docks[i].x + 5) < 2.5);
        assert.ok(Math.abs(player.z - docks[i].z) < 6);
        const dx = player.x - ship.x,
          dz = player.z - ship.z;
        const c = Math.cos(ship.yaw),
          s = Math.sin(ship.yaw);
        assert.ok(Math.hypot(dx, dz) < 4.8);
        assert.ok(Math.abs(dx * c + dz * s) < ship.scale * 1.8 + 2.5);
        assert.ok(Math.abs(-dx * s + dz * c) < ship.scale * 3.6 + 1.7);
      }
    });
  }
