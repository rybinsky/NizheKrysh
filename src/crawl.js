import { Quaternion, Vector3, MathUtils } from 'three';
import { delta } from './route.js';
const { lerp, clamp, smoothstep } = MathUtils;
const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1);

// Solve the vertical coordinate of a joint first. Its remaining travel
// lies on a circle around its parent, with radius set by bone length.
// Three terrain probes converge even on a slope, without stretching a limb.
function supportJoint(start, length, angle, clearance, ground, out) {
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  out.copy(start);
  for (let i = 0; i < 3; i++) {
    const offset = ground(out.x, out.z) + clearance - start.y;
    // Smooth the singular pose straight under the shoulder. Full extension
    // would give the hand infinite horizontal speed at first contact.
    const dy =
      offset < -0.86 * length
        ? length * (-0.86 - 0.135 * Math.tanh((-offset / length - 0.86) / 0.135))
        : Math.min(length - 0.0001, offset);
    const reach = Math.sqrt(length * length - dy * dy);
    out.set(start.x + dx * reach, start.y + dy, start.z + dz * reach);
  }
  return out;
}

export function crawlPose(root, body, j, geo, local, point) {
  const bind = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'rCollar', 'lCollar'].map((k) => [
    j[k],
    j[k].quaternion.clone(),
  ]);
  const sides = ['Left', 'Right'].map((side, i) => {
    const [thigh, knee, ankle, upper, elbow, wrist, fingers] = [
      'UpLeg',
      'Leg',
      'Foot',
      'Arm',
      'ForeArm',
      'Hand',
      'HandMiddle1',
    ].map((k) => j[side + k]);
    const segment = (a, b) => local(a).distanceTo(local(b));
    return {
      s: i ? 1 : -1,
      thigh,
      knee,
      ankle,
      upper,
      elbow,
      wrist,
      fingers,
      boot: ankle.getWorldQuaternion(new Quaternion()),
      femur: segment(thigh, knee),
      shin: segment(knee, ankle),
      humerus: segment(upper, elbow),
      forearm: segment(elbow, wrist),
    };
  });
  const q = new Quaternion(),
    inv = new Quaternion(),
    axis = new Vector3(),
    a = new Vector3(),
    b = new Vector3(),
    limb = new Vector3();
  const ground = (x, z) => {
    a.set(x, 0, z).applyQuaternion(root.quaternion).add(root.position);
    const y = geo.floor(a.x, a.z, root.position.y + 0.38, 0) - root.position.y;
    return Math.abs(y) < 0.4 ? y : 0;
  };
  function rotate(bone, direction, angle) {
    bone.parent.getWorldQuaternion(inv).invert();
    axis.copy(direction).applyQuaternion(root.quaternion).applyQuaternion(inv);
    bone.quaternion.premultiply(q.setFromAxisAngle(axis, angle));
  }
  function land(bone, end, len, angle, height, weight) {
    const start = local(bone);
    supportJoint(start, len, angle, height, ground, b);
    point(bone, end, limb.subVectors(b, start), weight);
  }
  let drive = 0,
    sideways = 0;
  return (p, t, dt, gun, aim) => {
    const w = p.low;
    const pitch = Math.atan2(ground(0, -0.63) - ground(0, 0.63), 1.26);
    const roll = Math.atan2(ground(0.34, 0) - ground(-0.34, 0), 0.68);
    const direction = delta(Math.atan2(p.vx, -p.vz) - p.crawlYaw);
    const ease = 1 - Math.exp(-dt * 13);
    const moving = Math.min(1, Math.hypot(p.vx, p.vz) / 0.62);
    drive += ease * (Math.cos(direction) * moving - drive);
    sideways += ease * (Math.sin(direction) * moving - sideways);
    const cycle = p.stepPhase;
    const wave = Math.cos(cycle) * drive + 0.41 * Math.sin(cycle) * sideways;
    const breath = 0.008 * Math.sin(2.2 * t);
    const load = gun ? 0.012 * aim : 0;
    const push = Math.sin(w * Math.PI);
    const hip = local(j.Hips);
    if (w < 0.45)
      for (const leg of sides) {
        leg.k = local(leg.knee);
        leg.a = local(leg.ankle);
        leg.base = leg.ankle.getWorldQuaternion(new Quaternion());
      }
    for (const [bone, rotation] of bind) bone.quaternion.slerp(rotation, w);
    body.rotation.set(w * (pitch - 1.5), w * 0.107 * wave, w * roll, 'ZXY');
    // Hips drop after the palms reach out, and rock towards the loaded elbow.
    const z = lerp(hip.z, 0.076, w);
    b.set(
      hip.x * (1 - w) + 0.034 * wave * w,
      lerp(hip.y, ground(0, z) + 0.225 + breath, w) + push * 0.055,
      z,
    );
    body.position.add(b.sub(local(j.Hips)));
    rotate(j.Spine1, X, w * (0.087 + load));
    rotate(j.Spine2, Z, w * (0.074 * wave + 0.019 * Math.sin(2.2 * t)));
    rotate(j.Spine2, Y, -0.15 * w * wave);
    const yaw = clamp(delta(p.crawlYaw - p.yaw), -0.81, 0.81);
    const look = 1.04 + clamp(p.pitch - pitch, -0.39, 0.26);
    rotate(j.Neck, X, w * 0.44 * look);
    rotate(j.Head, X, w * 0.56 * look);
    rotate(j.Head, Y, w * yaw);
    for (const leg of sides) {
      const { s, thigh, knee, ankle, upper, elbow, wrist, fingers } = leg;
      // Opposite arm and knee recover together. A bent knee swings around
      // the hip, while the other leg extends to push off with the toe.
      const bend =
        0.13 + 0.33 * Math.hypot(drive, sideways) + 0.43 * Math.tanh(1.9 * (s * wave + 0.3 * sideways));
      const lift = Math.max(0, -Math.sin(cycle) * s) * Math.hypot(drive, sideways);
      const reach = clamp(w + s * 0.133 * push, 0, 1);
      const weight = smoothstep(w, 0, 0.36);
      const step = smoothstep(w, 0, 0.45);
      const start = local(thigh);
      const angleK = s * lerp(2.86, 0.12 + 1.05 * bend, reach);
      supportJoint(start, leg.femur, angleK, 0.1 + 0.052 * lift + 0.15 * (1 - w), ground, b);
      if (step < 1) b.lerp(leg.k, 1 - step);
      point(thigh, knee, limb.subVectors(b, start));
      const angleA = s * (-0.11 - 0.37 * bend + 0.17 * sideways);
      // Tilt the toe with the actual support plane. The low point rolls
      // from the heel towards the tip as the ankle plantarflexes.
      const flex = 1.24 * w;
      const height = 0.111 * Math.cos(flex) + 0.199 * Math.sin(flex) + 0.006 + 0.032 * lift;
      const heading =
        step < 1 ? lerp(Math.atan2(leg.a.x - leg.k.x, leg.a.z - leg.k.z), angleA, step) : angleA;
      land(knee, ankle, leg.shin, heading, height, 1);
      q.setFromAxisAngle(Z, roll)
        .multiply(inv.setFromAxisAngle(X, pitch - flex))
        .multiply(leg.boot);
      q.premultiply(root.quaternion);
      if (step < 1) q.slerp(leg.base, 1 - smoothstep(w, 0, 0.1));
      ankle.quaternion.copy(q.premultiply(knee.getWorldQuaternion(inv).invert()));
      const sweep = -s * wave;
      const recover = Math.max(0, s * Math.sin(cycle)) * Math.hypot(drive, sideways);
      const angle = s * (1.69 + 1.05 * sweep + 0.43 * sideways * s);
      land(upper, elbow, leg.humerus, angle, 0.076 + 0.063 * recover + 0.275 * (1 - w) + load, weight);
      land(
        elbow,
        wrist,
        leg.forearm,
        -s * (2.49 + 0.35 * sweep),
        0.096 + 0.073 * recover + 0.045 * gun,
        weight,
      );
      point(wrist, fingers, limb.set(-0.41 * s, -0.105 + pitch - 0.41 * s * roll, -1), weight);
    }
  };
}
