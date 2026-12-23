// Rebuild with node tools/bake-mocap.mjs <DeepMimic/data/motions>.
// Source clips and licence are identified in MOTION-LICENSE.txt.
import { Quaternion, Vector3, Group, MathUtils } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const Q = () => new Quaternion(),
  V = (...x) => new Vector3(...x);
const { scene } = await new GLTFLoader().parseAsync(readFileSync('assets/people/man.glb').buffer, '');
scene.rotation.y = Math.PI;
const group = new Group();
group.add(scene);
const bone = (name) => scene.getObjectByName(name);
const at = (name) => bone(name).getWorldPosition(V());
const pack = new Group();
group.add(pack);
pack.position.set(0, 1.247, 0.212);
bone('chest').attach(pack);
const names = ['hip', 'abdomen', 'abdomen2', 'chest', 'neck', 'head'];
const tip = {};
for (const s of ['r', 'l']) {
  for (const n of ['Collar', 'Shldr', 'ForeArm', 'Hand', 'Thigh', 'Shin', 'Foot']) names.push(s + n);
  for (const [a, b] of Object.entries({
    Shldr: 'ForeArm',
    ForeArm: 'Hand',
    Hand: 'Mid1',
    Thigh: 'Shin',
    Shin: 'Foot',
  }))
    tip[s + a] = s + b;
}
// Calibrate each limb in an upright pose. In the source skeleton the arms
// point straight down, while our character is authored in an A pose.
const basis = {};
for (const n of names) {
  const q = bone(n).getWorldQuaternion(Q());
  if (tip[n]) q.premultiply(Q().setFromUnitVectors(at(tip[n]).sub(at(n)).normalize(), V(0, -1, 0)));
  basis[n] = q;
}
const parent = bone('hip').parent.getWorldQuaternion(Q());
const curves = { names };
function sample(f, clip, idx) {
  // Source faces +X with +Z to the right. Scene faces -Z, +X to the right.
  const quat = (i) =>
    Q()
      .set(f[i + 3], f[i + 2], -f[i + 1], f[i])
      .normalize();
  const hinge = (i) => Q().setFromAxisAngle(V(1, 0, 0), f[i]);
  const pose = {
    hip: quat(4),
    abdomen: Q().slerp(quat(8), 0.23),
    abdomen2: Q().slerp(quat(8), 0.44),
    chest: Q().slerp(quat(8), 0.33),
    neck: Q().slerp(quat(12), 0.56),
    head: Q().slerp(quat(12), 0.44),
  };
  for (const [s, i] of [
    ['r', 16],
    ['l', 30],
  ]) {
    pose[s + 'Thigh'] = quat(i);
    pose[s + 'Shin'] = hinge(i + 4);
    pose[s + 'Foot'] = quat(i + 5);
    pose[s + 'Collar'] = Q();
    pose[s + 'Shldr'] = quat(i + 9);
    pose[s + 'ForeArm'] = hinge(i + 13);
    pose[s + 'Hand'] = Q();
  }
  const row = [0];
  for (const n of names) {
    const b = bone(n);
    const frame = basis[b.parent.name] || parent;
    const q = frame.clone().invert().multiply(pose[n]).multiply(basis[n]).normalize();
    b.quaternion.copy(q);
    row.push(...q.toArray());
  }
  group.updateMatrixWorld(true);
  let low = Infinity;
  for (const [n, r] of Object.entries({
    lToes: 0.021,
    rToes: 0.021,
    lFoot: 0.096,
    rFoot: 0.096,
    lShin: 0.063,
    rShin: 0.063,
    lHand: 0.051,
    rHand: 0.051,
    rMid1: 0.035,
    lMid1: 0.035,
    neck: 0.08,
    End_head: 0.032,
    head: 0.085,
    hip: 0.132,
    rShldr: 0.086,
    lShldr: 0.086,
    rForeArm: 0.06,
    lForeArm: 0.06,
  })) {
    low = Math.min(low, at(n).y - r);
  }
  for (const x of [-0.135, 0.135])
    for (const y of [-0.18, 0.18]) low = Math.min(low, pack.localToWorld(V(x, y, 0.065)).y - 0.066);
  row[0] = -low;
  if (clip === 'run') row[0] = Math.max(row[0], f[2] - 0.84);
  return row.map((n) => Math.round(1e5 * n) / 1e5);
}
for (const name of ['jump', 'roll', 'run']) {
  const frames = JSON.parse(
    readFileSync(join(process.argv[2], 'humanoid3d_' + name + '.txt'), 'utf8'),
  ).Frames;
  curves[name] = frames.map((f, i) => sample(f, name, i));
}
writeFileSync('src/mocap.json', JSON.stringify(curves));
