import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { plots } from '../src/expedition.js';
import { space } from '../src/traverse.js';
import { flats } from '../src/flats.js';
global.document = { getElementById: () => null };
const buildings = flats(new Scene(), plots);
const world = space(buildings.solids, buildings.windows);
test('Every residential window is individually breakable and has a clear vault landing', () => {
  for (const a of buildings.windows) {
    const origin = { x: a.x + 0.89 * a.nx, y: a.y, z: a.z + 0.89 * a.nz };
    const aim = { x: -a.nx, y: 0, z: -a.nz };
    assert.equal(world.ray(origin, aim, 1.7)?.pane, a);
    assert.ok(buildings.breakPane(a));
    assert.ok(!buildings.breakPane(a));
    assert.equal(world.ray(origin, aim, 1.7), null);
    for (const k of [-1, 1]) {
      const p = { x: a.x + k * 0.89 * a.nx, y: a.floor, z: a.z + k * 0.89 * a.nz, energy: 100 };
      assert.ok(world.clear(p.x, p.y, p.z));
      assert.ok(world.vault(p, a));
    }
  }
  buildings.tick(0, 0.02, { x: 0, z: 0 });
});
test('Each partition has a sliding door, with line of sight blocked only when closed', () => {
  assert.equal(
    buildings.doors.length,
    plots.reduce((n, o) => n + o.floors, 0),
  );
  for (const door of buildings.doors) {
    const origin = { x: door.x, y: door.y + 1.4, z: door.z - 0.76 },
      dir = { x: 0, y: 0, z: 1 };
    assert.ok(door.locked);
    assert.equal(world.ray(origin, dir, 1.5)?.solid, door);
    door.locked = false;
    buildings.toggle(door);
    assert.ok(door.open && world.clear(door.x, door.y, door.z));
    assert.equal(world.ray(origin, dir, 1.5), null);
    buildings.toggle(door);
    assert.ok(!world.clear(door.x, door.y, door.z));
  }
});
test('Ladder endpoints, residents and loot agree with room geometry', () => {
  for (const a of buildings.ladders)
    for (const y of [a.high, a.low]) {
      assert.ok(world.clear(a.x, y, a.z));
      assert.ok(Math.abs(world.floor(a.x, a.z, y) - y) < 0.001);
    }
  for (const a of buildings.residents) {
    assert.ok(buildings.windows.some((w) => w.occupied && w.level === a.level && w.building === a.building));
    for (let i = 0; i <= 10; i++) assert.ok(world.clear(a.x + ((a.toX - a.x) * i) / 10, a.y, a.z));
  }
  for (const a of buildings.loot) assert.ok(Math.abs(world.floor(a.x, a.z, a.y) - a.y) < 0.001);
});
