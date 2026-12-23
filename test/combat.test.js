import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readFileSync } from 'node:fs';
import { residentCare, recovery } from '../src/life.js';
import { combat } from '../src/combat.js';
import { fresh, give } from '../src/expedition.js';
import { space } from '../src/traverse.js';

global.document = {
  createElement: () => ({
    getContext: () => ({
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {},
    }),
  }),
};
const plaza = { x: 0, z: 0, w: 220, d: 220, bottom: -0.45, top: 0 };
const guard = (z, gun = false) => ({ x: 0, y: 0, z, gun });
function patrol(spawns, solids = [], panes = [], safe = () => false, people = []) {
  const p = Object.assign(fresh(), { x: 0, y: 0, z: 0, third: false }),
    scene = new Scene(),
    camera = new PerspectiveCamera(70, 1, 0.045, 100);
  scene.add(camera);
  camera.position.set(0, 1.62, 0);
  const loot = [],
    messages = [],
    world = space([plaza, ...solids], panes);
  const mode = combat(scene, camera, spawns, {
    safe,
    people,
    ground: world.ground,
    ray: world.ray,
    breakPane: (w) => {
      w.broken = true;
    },
    tell: (s) => messages.push(s),
    drop: (...args) => loot.push(args),
    hurt: (n) => {
      p.hp -= n;
    },
  });
  let clock = 0;
  function run(frames = 1, fire = false) {
    for (let i = 0; i < frames; i++) mode.tick(++clock / 60, 1 / 60, p, fire, false);
  }
  return { mode, run, loot, messages, p, camera, world };
}

test('Melee requires energy and cannot strike while steering', () => {
  const { mode, p, run, loot } = patrol([guard(-1.2)]);
  p.energy = 0;
  run(1, true);
  assert.equal(mode.bots[0].hp, 100);
  p.energy = 100;
  p.driving = true;
  run(1, true);
  assert.equal(mode.bots[0].hp, 100);
  p.driving = false;
  run(1, true);
  run(11);
  assert.equal(mode.bots[0].hp, 76);
  assert.ok(p.energy < 100);
  give(p, 'axe');
  run(100, true);
  assert.equal(mode.bots[0].hp, 0);
  assert.equal(loot.length, 1);
  mode.reset();
  assert.equal(mode.bots[0].hp, 100);
});

test('Glass intercepts a shot before a target; damage and loot apply once after it breaks', () => {
  const pane = { x: 0, y: 1.5, z: -1, nx: 0, nz: 1, w: 2, h: 2, broken: false };
  const { mode, p, run, loot } = patrol([guard(-8, true)], [], [pane]);
  give(p, 'pistol');
  run(1, true);
  assert.equal(pane.broken, true);
  assert.equal(p.ammo.pistol, 11);
  assert.equal(mode.bots[0].hp, 100);
  run(20, true);
  assert.equal(mode.bots[0].hp, 0);
  assert.equal(mode.kill, true);
  assert.ok(mode.hit > 0);
  run(120, true);
  assert.equal(loot.length, 1);
});

test('A solid wall prevents both blast damage and return fire', () => {
  const { mode, p, run } = patrol([guard(-6, true)], [{ x: 0, z: -2, w: 220, d: 0.46, bottom: 0, top: 3.4 }]);
  give(p, 'rifle');
  run(1, true);
  run(500);
  assert.equal(p.ammo.rifle, 29);
  assert.equal(mode.bots[0].hp, 100);
  assert.equal(p.hp, 100);
});

test('Switching weapon cancels a reload. A complete reload consumes only the missing cartridges', () => {
  const { mode, p, run } = patrol([]);
  give(p, 'pistol');
  run(1, true);
  run(2);
  assert.equal(mode.reload(p), true);
  run(27, true);
  assert.ok(mode.reloading > 0);
  assert.equal(p.ammo.pistol, 11);
  give(p, 'rifle');
  run(1);
  assert.equal(mode.reloading, 0);
  assert.equal(p.reserve.pistol, 24);
  p.weapon = 'pistol';
  run(1);
  assert.equal(mode.reload(p), true);
  run(90);
  assert.equal(p.ammo.pistol, 12);
  assert.equal(p.reserve.pistol, 23);
  p.weapon = 'rifle';
  p.ammo.rifle = 0;
  p.reserve.rifle = 4;
  run(1, true);
  run(120);
  assert.equal(p.ammo.rifle, 4);
  assert.equal(p.reserve.rifle, 0);
});

test('A nearby hunter hears the player, navigates around cover and telegraphs a melee hit', () => {
  const { mode, p, run, world } = patrol(
    [guard(-9), guard(-56)],
    [{ x: 0, z: -4, w: 4, d: 0.9, bottom: 0, top: 4 }],
  );
  mode.noise(0, 0, 12);
  const [near, far] = mode.bots;
  assert.ok(near.alert > 0);
  assert.equal(far.alert, 0);
  let detour = false,
    warning = false;
  for (let i = 0; i < 480; i++) {
    run();
    assert.notEqual(world.ground(near.x, near.z), null);
    if (Math.abs(near.x) > 2.25) detour = true;
    if (near.windup > 0 && p.hp === 100) warning = true;
  }
  assert.ok(detour);
  assert.ok(warning);
  assert.ok(p.hp < 100);
});

test('Safe area prevents attacks until the player opens fire', () => {
  const { mode, p, run } = patrol([guard(-1.4)], [], [], () => true);
  run(240);
  assert.equal(p.hp, 100);
  Object.assign(mode.bots[0], guard(-1.4));
  mode.bots[0].wait = 0;
  give(p, 'rifle');
  p.driving = false;
  run(1, true);
  assert.ok(mode.danger > 0);
});

function shotgunPatrol(z, panes = []) {
  const t = patrol([guard(z, true)], [], panes);
  t.p.weapon = 'shotgun';
  t.p.ammo.shotgun = 6;
  t.p.reserve.shotgun = 12;
  return t;
}
test('Shotgun groups its pellets per target, loses damage with range, and spends one shell', () => {
  const near = shotgunPatrol(-2),
    far = shotgunPatrol(-24);
  for (const { run, p, mode } of [near, far]) {
    run(1, true);
    assert.equal(p.ammo.shotgun, 5);
    assert.equal(mode.zoom, 11);
    assert.equal(mode.recoil, 1);
    run(21, true);
    assert.equal(p.ammo.shotgun, 5);
  }
  assert.equal(near.mode.bots[0].hp, 0);
  assert.equal(near.loot.length, 1);
  assert.ok(far.mode.bots[0].hp > 80 && far.mode.bots[0].hp < 100);
});
test('A shotgun blast cannot penetrate the glass it breaks', () => {
  const pane = { x: 0, y: 1.5, z: -1, nx: 0, nz: 1, w: 2, h: 2, broken: false };
  const { run, mode } = shotgunPatrol(-3, [pane]);
  run(1, true);
  assert.equal(pane.broken, true);
  assert.equal(mode.bots[0].hp, 100);
});
test('Shell-by-shell reload can be interrupted by firing after the first insertion', () => {
  const { run, p, mode } = shotgunPatrol(-32);
  p.ammo.shotgun = 0;
  assert.ok(mode.reload(p));
  run(36);
  assert.equal(p.ammo.shotgun, 1);
  assert.equal(p.reserve.shotgun, 11);
  assert.ok(mode.reloading > 0);
  run(1, true);
  assert.equal(mode.reloading, 0);
  assert.equal(p.ammo.shotgun, 0);
  run(58);
  assert.ok(mode.reload(p));
  run(225);
  assert.equal(p.ammo.shotgun, 6);
  assert.equal(p.reserve.shotgun, 5);
  assert.equal(mode.reloading, 0);
});

function overShoulder(t, x = 0, y = 1.35, z = -8) {
  t.p.third = true;
  t.camera.position.set(0.85, 2.31, 3.7);
  t.camera.lookAt(x, y, z);
  return t;
}
test('Shoulder shot converges on the reticle and uses the body for maximum range', () => {
  const target = { x: 1.18, y: 0, z: -3, gun: true };
  const t = overShoulder(patrol([target]), target.x, 1.35, target.z);
  give(t.p, 'pistol');
  t.run(1, true);
  assert.equal(t.mode.bots[0].hp, 57);
  assert.equal(t.mode.kick, 1);
  assert.equal(t.camera.children[0].visible, false);
  t.p.third = false;
  t.run(1);
  assert.equal(t.camera.children[0].visible, true);
  const far = overShoulder(patrol([guard(-66, true)]), 0, 1.35, -66);
  give(far.p, 'pistol');
  far.mode.aim = 1;
  far.run(1, true);
  assert.ok(far.mode.bots[0].hp < 100);
  const beyond = overShoulder(patrol([guard(-70, true)]), 0, 1.35, -70);
  give(beyond.p, 'pistol');
  beyond.run(1, true);
  assert.equal(beyond.mode.bots[0].hp, 100);
});

test('Looking over cover does not let the player fire through it or expose the camera to bots', () => {
  const t = overShoulder(patrol([guard(-8, true)], [{ x: 0, z: -1, w: 200, d: 0.15, bottom: 0, top: 1.69 }]));
  give(t.p, 'rifle');
  t.run(1, true);
  assert.equal(t.mode.bots[0].hp, 100);
  assert.equal(t.mode.bots[0].sees, false);
  assert.equal(t.p.ammo.rifle, 29);
});

test('Third person pellets break a nearby pane outside the camera line without penetrating it', () => {
  const pane = { x: 0, y: 1.3, z: -1, nx: 0, nz: 1, w: 2, h: 0.72, broken: false };
  const t = overShoulder(shotgunPatrol(-8, [pane]));
  t.run(1, true);
  assert.ok(pane.broken);
  assert.equal(t.mode.bots[0].hp, 100);
  assert.equal(t.mode.pump, 0.65);
  t.run(48);
  assert.equal(t.mode.pump, 0);
  assert.ok(t.mode.reload(t.p));
  t.run(17);
  assert.ok(t.mode.loading > 0.45 && t.mode.loading < 0.55);
  t.run(25);
  assert.equal(t.mode.loading, 0);
  assert.equal(t.p.ammo.shotgun, 6);
});

test('Third person fists hit from player position, not the camera behind the character', () => {
  const t = overShoulder(patrol([guard(-1.23)]));
  t.run(1, true);
  assert.equal(t.mode.swing, 1);
  t.run(11);
  assert.equal(t.mode.bots[0].hp, 76);
  const behind = overShoulder(patrol([guard(2.7)]));
  behind.run(1, true);
  behind.run(14);
  assert.equal(behind.mode.bots[0].hp, 100);
});

const testWall = { x: 0, z: -1.75, w: 6, d: 0.3, bottom: 0, top: 3.2 };
test('Axe swings in the air do not wear the blade; real impacts deepen a scar and break the axe', () => {
  const t = patrol([], [testWall]);
  give(t.p, 'axe');
  t.p.durability = 16;
  t.camera.rotation.y = Math.PI;
  t.run(1, true);
  t.run(25);
  assert.equal(t.p.durability, 16);
  assert.equal(t.mode.scars.save().length, 0);
  t.run(45);
  t.camera.rotation.y = 0;
  t.run(1, true);
  t.run(25);
  const first = t.mode.scars.save();
  assert.equal(first.length, 1);
  assert.equal(first[0][8], 1);
  assert.equal(t.p.durability, 8);
  t.run(45);
  t.run(1, true);
  t.run(25);
  assert.equal(t.p.durability, 0);
  assert.equal(t.p.weapon, 'fists');
  assert.ok(!t.p.owned.includes('axe'));
  assert.match(t.messages.at(-1), /сломался/);
  const saved = t.mode.scars.save();
  assert.equal(saved.length, 1);
  assert.equal(saved[0][8], 2);
  t.mode.reset();
  assert.deepEqual(t.mode.scars.save(), []);
  t.mode.scars.restore(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(t.mode.scars.save(), saved);
});
test('Glass and bot hits apply the correct wear without leaving a mark behind the target', () => {
  const pane = { x: 0, y: 1.5, z: -0.6, nx: 0, nz: 1, w: 2, h: 2, broken: false };
  const t = patrol([guard(-1.35)], [testWall], [pane]);
  give(t.p, 'axe');
  t.p.durability = 100;
  t.run(1, true);
  t.run(25);
  assert.equal(t.p.durability, 97);
  assert.ok(pane.broken);
  t.run(45);
  t.run(1, true);
  t.run(25);
  assert.equal(t.p.durability, 93);
  assert.deepEqual(t.mode.scars.save(), []);
});
test('Bullet dents persist on the correct face; stale marks cannot float in empty space', () => {
  const t = patrol([], [testWall]);
  give(t.p, 'pistol');
  t.run(1, true);
  t.run(150);
  const data = t.mode.scars.save();
  assert.equal(data.length, 1);
  assert.deepEqual(data[0].slice(3, 7), [0, 0, 1, 2]);
  assert.ok(Math.abs(data[0][2] + 1.6) < 0.00001);
  const other = patrol([]);
  other.mode.scars.restore(data);
  assert.deepEqual(other.mode.scars.save(), []);
});

test('Rifle burst damages its target and entering water interrupts a reload without losing rounds', () => {
  const { mode, run, p } = patrol([guard(-6)]);
  give(p, 'rifle');
  run(18, true);
  assert.ok(p.ammo.rifle < 29 && mode.bots[0].hp < 100);
  const left = p.ammo.rifle;
  assert.ok(mode.reload(p));
  run(10);
  p.swimming = true;
  run(130, true);
  assert.equal(mode.reloading, 0);
  assert.equal(p.ammo.rifle, left);
  assert.equal(p.reserve.rifle, 60);
  p.swimming = false;
  assert.ok(mode.reload(p));
  run(120);
  assert.equal(p.ammo.rifle, 30);
  assert.equal(p.reserve.rifle, 30 + left);
});

const civilian = (z = -1.23) => ({
  x: 0,
  y: 0,
  z,
  hp: 100,
  id: 0,
  alarm: 0,
  fall: 0,
  stun: 0,
  recovery: 0,
  civilian: true,
  name: 'Гриша',
});
test('Fists push a resident; a disabling hit is not scored as a bandit kill and a medkit revives once', () => {
  const person = civilian();
  const t = overShoulder(patrol([], [], [], undefined, [person]), 0, 1.38, person.z);
  t.run(1, true);
  assert.equal(t.mode.focus, person);
  t.run(11);
  assert.equal(person.hp, 76);
  assert.ok(person.stun > 0 && person.pushZ < 0 && person.alarm > 0);
  t.run(25);
  give(t.p, 'axe');
  t.run(74, true);
  assert.equal(person.hp, 0);
  assert.ok(person.recovery > 0);
  assert.equal(t.mode.kill, false);
  assert.equal(t.loot.length, 0);
  const care = residentCare([person]);
  assert.equal(
    care.aid(t.p, () => false),
    undefined,
  );
  let saves = 0;
  const help = care.aid(
    t.p,
    () => true,
    () => {},
    () => saves++,
  );
  help[1]();
  help[1]();
  assert.equal(saves, 1);
  assert.equal(person.hp, 80);
  assert.equal(t.p.med, 0);
  assert.equal(
    care.aid(t.p, () => true),
    undefined,
  );
});
test('Saved downed shopkeeper cannot be cured for free and recovers automatically', () => {
  const trader = { ...civilian(52.16), x: -6, trader: true, hp: 0, recovery: 22 };
  const care = residentCare([trader]);
  const saved = JSON.parse(JSON.stringify(care.saveResidents()));
  trader.hp = 100;
  care.restoreResidents(saved);
  assert.equal(trader.hp, 0);
  assert.equal(trader.fall, 1);
  const p = { ...fresh(), x: -6, z: 54.9, med: 0, y: 0 };
  const help = care.aid(
    p,
    () => true,
    () => {},
  );
  help[1]();
  assert.equal(trader.hp, 0);
  recovery(trader, 23);
  assert.ok(trader.hp > 0);
  assert.equal(trader.fall, 0);
});
test('Intact glass stops broad melee and the next close strike lands, in either view', () => {
  for (const third of [false, true]) {
    const person = civilian(-0.81);
    const pane = { x: 0, y: 1.4, z: -0.5, nx: 0, nz: 1, w: 2, h: 2, broken: false };
    const t = patrol([], [], [pane], undefined, [person]);
    if (third) overShoulder(t, 0, 1.43, person.z);
    t.run(1, true);
    t.run(11);
    assert.equal(person.hp, 100);
    assert.equal(t.mode.focus, null);
    assert.equal(pane.broken, true);
    t.run(27, true);
    assert.equal(person.hp, 76);
  }
});
test('Resident intercepts rounds aimed at a hunter behind them, including all close shotgun pellets', () => {
  for (const type of ['rifle', 'pistol', 'shotgun']) {
    const person = civilian(-1.3);
    const t = patrol([guard(-3)], [], [], undefined, [person]);
    give(t.p, type);
    t.run(1, true);
    assert.equal(t.mode.focus, person);
    assert.ok(person.hp < 100);
    assert.equal(t.mode.bots[0].hp, 100);
  }
});
test('A barricade blocks a shoulder shot even when the camera can see the resident', () => {
  const person = civilian(-6);
  const t = overShoulder(
    patrol([], [{ x: 0, z: -1, d: 0.2, w: 6, bottom: 0, top: 1.66 }], [], undefined, [person]),
    0,
    1.3,
    -6,
  );
  give(t.p, 'pistol');
  t.run(1, true);
  assert.equal(t.mode.focus, person);
  assert.ok(t.mode.blocked);
  assert.equal(person.hp, 100);
});
test('A resident between an attacking hunter and the player intercepts the attack', (tctx) => {
  tctx.mock.method(Math, 'random', () => 0.45);
  for (const gun of [false, true]) {
    const person = civilian(gun ? -2 : -0.7);
    const t = patrol([guard(gun ? -5 : -1.55, gun)], [], [], undefined, [person]);
    const b = t.mode.bots[0];
    b.wait = 8;
    b.alert = 8;
    b.windup = 0.01;
    b.art.muzzle = { getWorldPosition: (v) => v.set(0, 1.45, b.z + 0.3) };
    t.run(1);
    assert.equal(t.p.hp, 100);
    assert.ok(person.hp < 100);
  }
});
test('Both skinned resident rigs have hittable torsos and outstretched hands', async () => {
  for (const model of ['man', 'woman']) {
    const buf = readFileSync(new URL('../assets/people/' + model + '.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      '',
    );
    const a = civilian(-3);
    a.art = { root: scene };
    scene.position.z = a.z;
    const t = patrol([], [], [], undefined, [a]);
    give(t.p, 'pistol');
    t.camera.lookAt(0, 1.35, a.z);
    t.run(1, true);
    assert.equal(a.hp, 57);
    t.run(24);
    const hand = scene.getObjectByName('rHand').getWorldPosition(t.camera.position.clone());
    assert.ok(Math.abs(hand.x) > 0.3);
    t.camera.lookAt(hand);
    t.run(1, true);
    assert.equal(a.hp, 14);
  }
});
test('A hunter cannot shoot through a low obstacle even if the eye ray clears it', (ctx) => {
  ctx.mock.method(Math, 'random', () => 0.2);
  const t = patrol([guard(-6, true)], [{ x: 0, z: -5.55, w: 3, d: 0.1, bottom: 0, top: 1.49 }]);
  const b = t.mode.bots[0];
  b.wait = 8;
  b.alert = 8;
  b.windup = 0.01;
  b.art.muzzle = { getWorldPosition: (v) => v.set(0, 1.38, -5.3) };
  t.run(1);
  assert.equal(b.sees, true);
  assert.equal(t.p.hp, 100);
});
test('Punch timing, recovery, impact and alternating hands match the animation', () => {
  const a = civilian();
  const t = patrol([], [], [], undefined, [a]);
  t.run(1, true);
  assert.equal(t.mode.reachableActor, a);
  assert.equal(t.mode.inReach, true);
  assert.equal(t.mode.hand, 1);
  assert.equal(t.p.energy, 92);
  t.run(10);
  assert.equal(a.hp, 100);
  assert.equal(t.mode.impact, 0);
  t.run(1);
  assert.equal(a.hp, 76);
  assert.equal(t.mode.impact, 1);
  t.run(10);
  assert.equal(t.mode.impact, 0);
  assert.equal(t.mode.hit, 0);
  t.run(1, true);
  t.run(6);
  assert.equal(t.mode.hand, -1);
  assert.equal(a.hp, 76);
  t.run(12);
  assert.equal(a.hp, 52);
  assert.equal(t.p.energy, 84);
});
test('An axe swing can be dodged and a late arrival into the arc can be hit', () => {
  const a = civilian(-1.5);
  const t = patrol([], [], [], undefined, [a]);
  give(t.p, 'axe');
  t.run(1, true);
  t.run(24);
  assert.equal(a.hp, 100);
  assert.equal(t.mode.impact, 0);
  a.x = 1.8;
  t.run(23);
  assert.equal(a.hp, 100);
  assert.equal(t.p.durability, 100);
  assert.equal(t.mode.inReach, false);
  t.run(1, true);
  t.run(24);
  a.x = 0;
  t.run(1);
  assert.equal(a.hp, 38);
  assert.equal(t.p.durability, 96);
  t.run(22);
  assert.equal(t.p.durability, 96);
});
test('An off-centre sweep lands once, even at a low frame rate', () => {
  const a = { ...civilian(-1.4), x: -0.58 };
  const t = patrol([], [], [], undefined, [a]);
  give(t.p, 'axe');
  t.mode.tick(0, 0, t.p, true, false);
  assert.equal(t.mode.focus, null);
  assert.equal(t.mode.inReach, true);
  for (let i = 1; i <= 12; i++) t.mode.tick(i * 0.08, 0.08, t.p, false, false);
  assert.equal(a.hp, 38);
  assert.equal(t.p.durability, 96);
});
test('Rolling cancels a swing, holsters first-person weapons, interrupts reloading and blocks attacks', () => {
  const t = patrol([guard(-1.2)]);
  t.run(1, true);
  t.p.roll = { u: 0.5 };
  t.run(24, true);
  assert.equal(t.mode.swing, 0);
  assert.equal(t.mode.bots[0].hp, 100);
  assert.equal(t.camera.children[0].visible, false);
  give(t.p, 'rifle');
  t.p.ammo.rifle = 20;
  assert.equal(t.mode.reload(t.p), false);
  t.p.roll = null;
  t.run(3);
  assert.equal(t.mode.reload(t.p), true);
  t.p.roll = { u: 0.5 };
  t.mode.tick(0.7, 1 / 60, t.p, true, true);
  assert.equal(t.mode.reloading, 0);
  assert.equal(t.mode.aim, 0);
  assert.equal(t.p.ammo.rifle, 20);
});
test('The first quiet shipyard landing suppresses engine pursuit only until combat or grace expiry', () => {
  for (const end of ['fire', 'timeout', 'other stage', 'reboard']) {
    const t = patrol([{ x: -39, y: 0, z: 13, gun: true }]);
    Object.assign(t.p, { x: -39, z: 18, stage: 0, driving: true });
    t.camera.position.set(-39, 1.6, 18);
    t.mode.noise(-39, 18, 25);
    t.run(10);
    assert.equal(t.mode.bots[0].alert, 0);
    assert.equal(t.mode.danger, 0);
    t.p.driving = false;
    t.p.landingGrace = 4;
    t.run(18);
    assert.equal(t.mode.danger, 0);
    if (end === 'fire') give(t.p, 'rifle');
    if (end === 'timeout') t.p.landingGrace = 0;
    if (end === 'other stage') t.p.stage = 1;
    if (end === 'reboard') t.p.driving = true;
    t.run(1, end === 'fire');
    t.run(20);
    assert.equal(t.mode.danger, 1);
  }
});
test('Attackers commit to a direction, so a timed sidestep avoids an incoming strike or shot', (ctx) => {
  ctx.mock.method(Math, 'random', () => 0.01);
  for (const gun of [false, true])
    for (const step of [false, true]) {
      const t = patrol([guard(gun ? -8 : -1, gun)]);
      const b = t.mode.bots[0];
      b.alert = 9;
      b.windup = 0.16;
      b.wait = 2;
      if (gun) b.art.muzzle = { getWorldPosition: (v) => v.set(0, 1.4, -7.4) };
      t.run();
      if (step) {
        t.p.x = 0.94;
        t.camera.position.x = 0.94;
      }
      t.run(10);
      assert.equal(t.p.hp, step ? 100 : gun ? 93 : 90);
    }
});
