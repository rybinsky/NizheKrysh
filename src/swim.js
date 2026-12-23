import * as T from 'three';

const tau = Math.PI * 2;
const { smoothstep, lerp } = T.MathUtils;

// Advance through a single continuous cycle in both cameras and in the wake.
// stepPhase integrates displacement so accelerating never jumps the animation.
export const swimCycle = (t, stepPhase = 0) => t * 2.1 + stepPhase * 0.78;
export const drive = (speed) => smoothstep(speed, 0.12, 1.96);

// Directions from shoulder to elbow, elbow to wrist, wrist to knuckles,
// in the swimmer's frame (+X outward for right arm, +Y up, -Z forward).
// The palm catches in front, draws back below the surface, trails the elbow
// at the hip and finally travels forward in the air. The elbow leads recovery.
const controls = [
  [0.25, 0.08, -0.97, -0.12, -0.29, -0.97, -0.2, -0.41, -0.9],
  [0.54, -0.24, -0.81, -0.33, -0.84, -0.43, -0.22, -0.98, -0.06],
  [0.79, -0.61, -0.1, -0.41, -0.86, 0.06, -0.27, -0.88, 0.41],
  [0.47, -0.52, 0.77, -0.18, -0.57, 0.81, -0.01, -0.45, 0.9],
  [0.36, 0.23, 0.92, -0.21, -0.41, 0.9, -0.06, -0.52, 0.85],
  [0.66, 0.65, 0.38, -0.13, -0.39, 0.82, -0.35, -0.93, 0.14],
  [0.84, 0.52, -0.23, 0.28, -0.1, -0.93, -0.36, -0.67, -0.65],
  [0.58, 0.33, -0.74, -0.19, -0.07, -0.98, -0.42, -0.53, -0.74],
];
function curve(u, index) {
  const q = Math.floor(u),
    f = u - q;
  const a = controls[(q + 7) % 8][index],
    b = controls[q % 8][index];
  const c = controls[(q + 1) % 8][index],
    d = controls[(q + 2) % 8][index];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}
export function armStroke(cycle, sign, speed) {
  const u = ((((cycle / tau + (sign < 0 ? 0.5 : 0)) % 1) + 1) % 1) * 8;
  const k = drive(speed),
    sweep = Math.sin(cycle),
    beat = Math.sin(cycle * 2);
  function direction(index, x, y, z) {
    return new T.Vector3(
      sign * lerp(x, curve(u, index), k),
      lerp(y, curve(u, index + 1), k),
      lerp(z, curve(u, index + 2), k),
    ).normalize();
  }
  const upper = direction(0, 0.83 + 0.14 * sweep, -0.48 - 0.12 * beat, 0.2 - 0.31 * sweep);
  const lower = direction(3, 0.18 + 0.67 * sweep, 0.17 - 0.16 * beat, -0.83);
  const palm = direction(6, -0.13 + 0.71 * sweep, -0.26, -0.79);
  const hand = upper.clone().multiplyScalar(0.262).addScaledVector(lower, 0.278);
  return { upper, lower, palm, hand };
}

// Work in the root frame so pitching the torso does not reverse either arm.
// Apply a rotation in parent space without changing limb lengths or skinning.
const invRoot = new T.Quaternion(),
  basis = new T.Quaternion(),
  delta = new T.Quaternion();
const tmp = new T.Vector3(),
  dir = new T.Vector3();
function aim(bone, child, target, weight) {
  if (!child) return;
  const line = dir.copy(child.position).normalize().applyQuaternion(bone.quaternion);
  bone.parent.getWorldQuaternion(basis).premultiply(invRoot).invert();
  delta.setFromUnitVectors(line, target.applyQuaternion(basis)).multiply(bone.quaternion);
  bone.quaternion.slerp(delta, weight);
}
function pitch(bone, angle) {
  bone.parent.getWorldQuaternion(basis).premultiply(invRoot).invert();
  delta.setFromAxisAngle(tmp.set(1, 0, 0).applyQuaternion(basis), angle);
  bone.quaternion.premultiply(delta);
}

export function swimPose(root, body, j, speed, cycle, blend = 1) {
  const k = drive(speed),
    lean = (0.19 + 0.72 * k) * blend;
  const roll = -0.27 * k * Math.sin(cycle) * blend;
  body.rotation.set(-lean, 0, roll, 'ZXY');
  root.getWorldQuaternion(invRoot).invert();
  // Keep the midpoint between shoulders at the waterline, including shorter
  // rigs and the offset of the current animation clip.
  const center = j.LeftArm.getWorldPosition(new T.Vector3()).lerp(j.RightArm.getWorldPosition(tmp), 0.5);
  root.worldToLocal(center);
  const surface = 0.945 + 0.035 + 0.022 * Math.sin(2 * cycle - 0.8) + 0.02 * (1 - k);
  body.position.set(-center.x, surface - center.y, -0.13 * k - center.z).multiplyScalar(blend);
  pitch(j.Neck, lean * 0.36);
  pitch(j.Head, lean * 0.51);
  for (const s of [1, -1]) {
    const side = s > 0 ? 'Right' : 'Left';
    const { upper, lower, palm } = armStroke(cycle, s, speed);
    aim(j[side + 'Arm'], j[side + 'ForeArm'], upper, blend);
    aim(j[side + 'ForeArm'], j[side + 'Hand'], lower, blend);
    aim(j[side + 'Hand'], j[side + 'HandMiddle1'], palm, blend);
    const kick = cycle * 3 + (s < 0 ? Math.PI : 0);
    const thigh = lean + 0.23 * k + 0.16 * Math.sin(kick);
    const shin = thigh + 0.22 + 0.13 * Math.cos(kick);
    aim(j[side + 'UpLeg'], j[side + 'Leg'], tmp.set(0.07 * s, -Math.cos(thigh), Math.sin(thigh)), blend);
    aim(j[side + 'Leg'], j[side + 'Foot'], tmp.set(0.04 * s, -Math.cos(shin), Math.sin(shin)), blend);
    aim(
      j[side + 'Foot'],
      j[s > 0 ? 'rToes' : 'lToes'],
      tmp.set(0.08 * s, -Math.cos(shin - 0.56), Math.sin(shin - 0.56)),
      blend,
    );
  }
}
