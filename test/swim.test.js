import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { armStroke, swimCycle, swimPose } from '../src/swim.js';
import { hands } from '../src/combatArt.js';
import { fresh } from '../src/expedition.js';

test('Stroke pulls rearward underwater and recovers forward above the shoulder', () => {
  for (const speed of [2.55, 4]) {
    const path = Array.from({ length: 32 }, (_, i) => armStroke((i * Math.PI) / 16, 1, speed).hand);
    assert.ok(path[0].z < -0.45 && path[15].z > 0.44);
    for (let i = 1; i < 15; i++) {
      assert.ok(path[i].z > path[i - 1].z);
      assert.ok(path[i].y < -0.06);
    }
    assert.ok(path[20].y > 0 && path[26].y > 0);
    assert.ok(path[20].z > 0.3 && path[26].z < -0.36);
  }
});
test('Left and right crawl are mirrored, offset by half a cycle, with no jump when wrapping', () => {
  for (let n = -80; n < 80; n++) {
    const phase = n * 0.253;
    const left = armStroke(phase, -1, 2.55).hand;
    const right = armStroke(phase + Math.PI, 1, 2.55).hand;
    right.x = -right.x;
    assert.ok(left.distanceTo(right) < 1e-9);
    assert.ok(left.distanceTo(armStroke(phase + 0.001, -1, 2.55).hand) < 0.004);
  }
  assert.ok(swimCycle(2, 5) > swimCycle(2, 0));
});
for (const name of ['man', 'woman'])
  test(
    name + ' rig keeps eyes above water and pulls from ahead to hip in the direction of travel',
    async () => {
      const bytes = await readFile(new URL('../assets/people/' + name + '.glb', import.meta.url));
      const { scene } = await new GLTFLoader().parseAsync(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        '',
      );
      const root = new T.Group(),
        body = new T.Group();
      root.add(body);
      body.add(scene);
      scene.rotation.y = Math.PI;
      root.position.set(3, -0.945, -6);
      root.rotation.y = 1.77;
      const j = {};
      scene.traverse((o) => {
        if (o.isBone) j[o.name] = o;
      });
      j.Head = j.head;
      j.Neck = j.neck;
      for (const [side, prefix] of [
        ['Left', 'l'],
        ['Right', 'r'],
      ]) {
        for (const [key, suffix] of Object.entries({
          Arm: 'Shldr',
          ForeArm: 'ForeArm',
          Hand: 'Hand',
          HandMiddle1: 'Mid1',
          UpLeg: 'Thigh',
          Leg: 'Shin',
          Foot: 'Foot',
        }))
          j[side + key] = j[prefix + suffix];
      }
      const at = (obj) => root.worldToLocal(obj.getWorldPosition(new T.Vector3()));
      const head = scene.getObjectByName('eye_r');
      const bind = Object.values(j).map((o) => [o, o.quaternion.clone()]);
      for (let i = 0; i < 32; i++) {
        for (const [bone, rest] of bind) bone.quaternion.copy(rest);
        body.position.set(0, 0, 0);
        swimPose(root, body, j, 2.55, (i * Math.PI) / 16);
        const wrist = at(j.RightHand),
          shoulder = at(j.RightArm);
        assert.ok(at(head).y > 1.03);
        assert.ok(at(j.RightFoot).z > 0.55);
        assert.ok(wrist.distanceTo(shoulder) < 0.55);
        if (i === 0) assert.ok(wrist.z < shoulder.z - 0.4);
        if (i === 8) assert.ok(wrist.y < 0.71);
        if (i === 16) assert.ok(wrist.z > shoulder.z + 0.4);
        if (i === 24) assert.ok(wrist.y > 1.0);
      }
    },
  );
test('First-person swimmer stows the firearm and opens the hands, then re-equips on shore', () => {
  global.document = {
    createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }),
  };
  const p = { ...fresh(), swimming: true, weapon: 'rifle', speed: 2.55 };
  const rig = hands(new T.PerspectiveCamera());
  const [weapon, arms] = rig.root.children;
  const update = (t) => rig.animate(p, t, 1 / 60, p.speed, 0, 0, 0, 0, 0);
  update(0);
  assert.ok(!weapon.visible && arms.visible);
  const first = arms.children[1].position.clone();
  update(0.4);
  assert.ok(arms.children[1].position.distanceTo(first) > 0.1);
  p.swimming = false;
  update(0.45);
  assert.ok(weapon.visible && !arms.visible);
});
