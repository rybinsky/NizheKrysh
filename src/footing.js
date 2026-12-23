import { Vector3 } from 'three';
import { clamp } from './route.js';

// Solve in root space. Only raise a boot when the sole would penetrate
// the support plane. Preserve the captured swing, toe pitch and leg length.
export function fitLeg(hip, knee, ankle, lift) {
  const thigh = hip.distanceTo(knee),
    shin = knee.distanceTo(ankle);
  const axis = ankle.clone().sub(hip);
  axis.y += lift;
  const reach = clamp(axis.length(), Math.abs(thigh - shin) + 0.0001, thigh + shin - 0.0001);
  axis.normalize();
  const pole = knee.clone().sub(hip);
  pole.addScaledVector(axis, -axis.dot(pole));
  if (pole.lengthSq() < 0.001 || pole.z > 0) {
    pole.set(0, 0, -1);
    pole.addScaledVector(axis, -axis.dot(pole));
  }
  const along = (thigh * thigh - shin * shin + reach * reach) / (2 * reach);
  const thighDir = axis
    .clone()
    .multiplyScalar(along)
    .addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, thigh * thigh - along * along)));
  return [thighDir, axis.multiplyScalar(reach).sub(thighDir)];
}
export function footing(geo, j, local, point) {
  const probe = new Vector3(),
    legs = ['Left', 'Right'].map((side, i) => ({
      hip: j[side + 'UpLeg'],
      knee: j[side + 'Leg'],
      ankle: j[side + 'Foot'],
      toe: j[i ? 'rToes' : 'lToes'],
      lift: 0,
    }));
  function needed(p, joint, pad) {
    joint.getWorldPosition(probe);
    const support = geo.floor(probe.x, probe.z, p.y + 0.22, 0.015);
    return support + pad - probe.y;
  }
  return (p, dt) => {
    for (const leg of legs) {
      if (!p.grounded || (p.landPower && p.speed < 2.25) || p.takeoff) {
        leg.lift = 0;
        continue;
      }
      const { hip, knee, ankle, toe } = leg;
      const target = clamp(Math.max(needed(p, ankle, 0.073), needed(p, toe, 0.028)), 0, 0.24);
      leg.lift = Math.max(target, leg.lift * Math.exp(-26 * dt));
      if (leg.lift < 0.007) continue;
      const foot = local(ankle),
        pitch = local(toe).sub(foot);
      const [upper, lower] = fitLeg(local(hip), local(knee), foot, leg.lift);
      point(hip, knee, upper);
      point(knee, ankle, lower);
      point(ankle, toe, pitch);
    }
  };
}
