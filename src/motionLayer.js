import { Quaternion, MathUtils } from 'three';
import curves from './mocap.json' with { type: 'json' };
import { runPhase } from './gait.js';
const { smoothstep, clamp, lerp } = MathUtils;

// The retargeted run has an extra end sample and an abrupt shoulder change
// at the join between left and right steps. Smooth cyclically once and
// interpolate back to the very first pose instead of snapping at the wrap.
const run = curves.run.slice(0, -1).map((frame, i, clip) => {
  const prev = clip[(i + clip.length - 1) % clip.length],
    next = clip[(i + 1) % clip.length];
  const pose = [0.6 * frame[0] + 0.2 * (prev[0] + next[0])];
  const rotation = new Quaternion(),
    neighbor = new Quaternion();
  for (let j = 1; j < frame.length; j += 4) {
    neighbor.fromArray(prev, j).slerp(rotation.fromArray(next, j), 0.5);
    rotation.fromArray(frame, j).slerp(neighbor, 0.4).normalize().toArray(pose, j);
  }
  return pose;
});
run.push(run[0]);

// Three's mixer skips unchanged channels. When the stride freezes in the air,
// restore its base pose first so IK and jump corrections cannot accumulate
// from the previous render. Reuse all snapshots.
export function poseClock(mixer, j) {
  const rotations = [...curves.names, 'lToes', 'rToes'].map((name) => j[name].quaternion);
  const base = rotations.map((q) => q.clone());
  const pelvis = j.Hips.position.clone();
  return (dt) => {
    j.Hips.position.copy(pelvis);
    for (let i = 0; i < rotations.length; i++) rotations[i].copy(base[i]);
    mixer.update(dt);
    pelvis.copy(j.Hips.position);
    for (let i = 0; i < rotations.length; i++) base[i].copy(rotations[i]);
  };
}

// The calibrated local rotations already account for the A pose and
// different bone axes. Only blend adjacent samples and pin the low point.
export function motionLayer(j, body, local) {
  const bones = curves.names.map((name) => j[name]),
    a = new Quaternion(),
    b = new Quaternion();
  const hips = local(j.Hips);
  let armGain = 1;
  function sample(clip, frame, weight, upper = 1, armsAt = frame) {
    if (!weight) return;
    const i = Math.floor(frame),
      t = frame - i;
    const left = clip[i],
      right = clip[Math.min(i + 1, clip.length - 1)];
    const armIndex = Math.floor(armsAt);
    const before = clip[armIndex],
      after = clip[Math.min(armIndex + 1, clip.length - 1)];
    const y = local(j.Hips).y;
    for (let k = 0; k < bones.length; k++) {
      const arm = (k >= 6 && k < 10) || (k >= 13 && k < 17);
      const blend = arm ? weight * upper : weight;
      if (!blend) continue;
      const idx = 1 + 4 * k;
      if (arm) a.fromArray(before, idx).slerp(b.fromArray(after, idx), armsAt - armIndex);
      else a.fromArray(left, idx).slerp(b.fromArray(right, idx), t);
      bones[k].quaternion.slerp(a, blend);
    }
    body.position.y += weight * (hips.y + lerp(left[0], right[0], t) - y);
  }
  return function pose(p, phase, weight, arms) {
    // Preserve the moving base pose under takeoff and recovery. Fading a
    // landing into the slow clip and then switching to sprint pops the knee.
    const gait = body.userData.gait;
    const running = gait ? gait.run : smoothstep(p.speed, 2.25, 4.7);
    const speed = gait ? gait.speed : p.speed;
    armGain = lerp(armGain, arms ? 1 : 0, gait ? 1 - Math.exp(-gait.dt * 29) : 1);
    // Fade a running stride as the knees bend. The crouch button changes
    // immediately, while the capsule and the pelvis are still descending.
    // Compress ground contact for the legs only. A sprinting arm swings
    // through mid-stance without the sudden acceleration required by the boot.
    if (running && !p.roll)
      sample(
        run,
        runPhase(phase, speed) * (run.length - 1),
        running * 0.94 * (1 - (p.duck || 0)),
        armGain,
        phase * (run.length - 1),
      );
    if (p.roll) {
      const u = p.roll.u;
      sample(curves.roll, 120 * u, smoothstep(u, 0, 0.115) * (1 - smoothstep(u, 0.8, 1)));
    } else if (p.takeoff) {
      sample(curves.jump, 17 + 29 * p.takeoff, 0.72 * smoothstep(p.takeoff, 0, 0.34), arms);
    } else if (!p.grounded) {
      // Flight follows physical velocity, including an early ceiling hit.
      const frame = lerp(46, 75, clamp((4.08 - p.vy) / 8.16, 0, 1));
      sample(curves.jump, frame, weight, arms);
    } else if (p.landPower) {
      const u = p.landTime / 0.32;
      const recovery = 1 - smoothstep(u, 0.48 * (1 - running), 1 - 0.51 * running);
      sample(curves.jump, 75 + 31 * u, recovery * p.landPower, arms);
    }
  };
}
