import { Quaternion, MathUtils } from 'three';
import curves from './mocap.json' with { type: 'json' };
const { smoothstep, clamp, lerp } = MathUtils;
// The calibrated local rotations already account for the A pose and
// different bone axes. Only blend adjacent samples and pin the low point.
export function motionLayer(j, body, local) {
  const bones = curves.names.map((name) => j[name]),
    a = new Quaternion(),
    b = new Quaternion();
  const hips = local(j.Hips);
  function sample(clip, frame, weight, upper = true) {
    const i = Math.floor(frame),
      t = frame - i;
    const left = clip[i],
      right = clip[Math.min(i + 1, clip.length - 1)];
    const y = local(j.Hips).y;
    for (let k = 0; k < bones.length; k++) {
      if (!upper && ((k >= 6 && k < 10) || (k >= 13 && k < 17))) continue;
      const idx = 1 + 4 * k;
      a.fromArray(left, idx).slerp(b.fromArray(right, idx), t);
      bones[k].quaternion.slerp(a, weight);
    }
    body.position.y += weight * (hips.y + lerp(left[0], right[0], t) - y);
  }
  return function pose(p, phase, weight, arms) {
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
      sample(curves.jump, 75 + 31 * u, (1 - smoothstep(u, 0.48, 1)) * p.landPower, arms);
    } else if (p.speed > 2.25 && !p.crouch) {
      sample(curves.run, phase * 24, smoothstep(p.speed, 2.25, 4.7) * 0.94, arms);
    }
  };
}
