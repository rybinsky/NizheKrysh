import { MathUtils, Quaternion, Vector3 } from 'three';
import { delta } from './route.js';
import { cadence } from './gait.js';

const { clamp, smoothstep, lerp } = MathUtils;
const vec = () => new Vector3();
const axis = vec(),
  pole = vec(),
  forward = vec(),
  swing = new Quaternion();

// Solve on the plane of the captured knee. Project its bend onto the *new*
// axis so moving an ankle sideways cannot suddenly reverse the hinge.
function solve(hip, knee, ankle, target, facing, upper, lower, bend = 0) {
  const a = hip.distanceTo(knee),
    b = knee.distanceTo(ankle);
  axis.subVectors(ankle, hip).normalize();
  pole.subVectors(knee, hip);
  pole.addScaledVector(axis, -axis.dot(pole));
  forward
    .set(bend * 0.29, 0, -1)
    .applyQuaternion(facing)
    .normalize();
  const hint = 1 - smoothstep(pole.length(), 0.025, 0.12);
  pole.normalize().lerp(forward, Math.max(hint, Math.abs(bend)));
  axis.subVectors(target, hip);
  const reach = clamp(axis.length(), Math.abs(a - b) + 0.001, a + b - 0.001);
  if (!axis.lengthSq()) axis.set(0, -1, 0);
  axis.normalize();
  pole.addScaledVector(axis, -axis.dot(pole));
  if (pole.lengthSq() < 1e-6) {
    pole.set(0, 1, 0);
    if (Math.abs(axis.y) > 0.9) pole.copy(forward);
    pole.addScaledVector(axis, -axis.dot(pole));
  }
  const along = (a * a - b * b + reach * reach) / (2 * reach);
  upper
    .copy(axis)
    .multiplyScalar(along)
    .addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, a * a - along * along)));
  lower.copy(axis).multiplyScalar(reach).sub(upper);
}

export function fitLeg(hip, knee, ankle, lift) {
  const target = ankle.clone(),
    upper = vec(),
    lower = vec();
  target.y += lift;
  solve(hip, knee, ankle, target, new Quaternion(), upper, lower);
  return [upper, lower];
}

// Rotate in world space and transform back through the animated parent.
// The final ankle orientation is restored separately after the knee solve.
const frame = new Quaternion();
function point(bone, child, to) {
  bone.parent.getWorldQuaternion(frame).invert();
  axis.copy(child.position).applyQuaternion(bone.quaternion).normalize();
  to.applyQuaternion(frame).normalize();
  bone.quaternion.premultiply(swing.setFromUnitVectors(axis, to)).normalize();
}

function leg(j, side, sign) {
  const ankle = j[side + 'Foot'];
  const bind = ankle.getWorldQuaternion(new Quaternion()).normalize();
  const inverse = bind.clone().invert();
  const height = ankle.getWorldPosition(vec()).y;
  // Boot sole profile in the bind pose, matching the rings in residents.js.
  // All vertices of each shoe are weighted to its ankle, including the toe.
  const pads = [
    [0, 0.01, 0.085],
    [0, 0.003, 0.065],
    [0, 0.003, -0.155],
    [0, 0.01, -0.199],
    [-0.069, 0.01, -0.057],
    [0.069, 0.01, -0.057],
  ].map(([x, y, z]) => new Vector3(x + sign * 0.012, y - height, z).applyQuaternion(inverse));
  return {
    sign,
    bind,
    height,
    pads,
    ankle,
    hip: j[side + 'UpLeg'],
    knee: j[side + 'Leg'],
    h: vec(),
    k: vec(),
    a: vec(),
    target: vec(),
    anchor: vec(),
    orientation: new Quaternion(),
    pinned: false,
    lift: 0,
    yaw: 0,
    rest: new Quaternion(),
  };
}

export function footing(geo, root, body, j) {
  const legs = [leg(j, 'Left', -1), leg(j, 'Right', 1)];
  const pad = vec(),
    flat = new Quaternion(),
    step = vec(),
    upper = vec(),
    lower = vec();
  const shift = vec(),
    previous = vec();
  let across = 0,
    along = 0,
    sideways = 0;
  let offset = 0,
    drop = 0,
    still = false,
    pivot = 0,
    progress = 0;

  function reset() {
    offset = drop = pivot = progress = 0;
    still = false;
    across = along = sideways = 0;
    for (const foot of legs) {
      foot.pinned = false;
      foot.lift = 0;
    }
  }

  function place(p, dt, phase, direction, strafe) {
    if (!p.grounded || p.takeoff || (p.landPower && p.speed < 2.25)) return reset();
    if (previous.distanceToSquared(root.position) > 1 || dt > 0.15) reset();
    previous.copy(root.position);
    const duck = p.duck || 0;
    const run = smoothstep(p.speed, 1.85, 4.45);
    const moving = smoothstep(p.speed, 0.14, 0.85);
    const redirect = strafe * smoothstep(Math.abs(direction), 0.04, 0.74);
    const procedural = Math.max(duck, redirect);
    const stride = p.speed / Math.max(0.5, cadence(p.speed));
    // As speed increases the foot spends less time on the floor. The two
    // clips pass through mid-stance at slightly different cycle fractions.
    // Smooth the direction and distance together. A fast reversal crosses
    // zero before the next stride, even when atan2 wraps by half a turn.
    const response = 1 - Math.exp(-dt * 21);
    across = lerp(across, Math.sin(direction) * stride, response);
    along = lerp(along, Math.cos(direction) * stride, response);
    sideways = lerp(sideways, Math.abs(Math.sin(direction)) * moving, response);
    const shorten = Math.max(duck * 0.85, sideways * redirect);
    const half = lerp(lerp(0.205, 0.106, run), 0.122, shorten) * Math.min(1, 2.9 / Math.max(1, stride));
    const center = 0.051 * run;
    let support = 0;

    // A stationary turn is a sequence of short steps. Rotate the unloaded
    // boot first and leave the other one on its original patch of ground.
    const idle = p.speed < 0.14;
    if (idle && still && !pivot) {
      for (const foot of legs) {
        const angle = delta(root.rotation.y - foot.yaw);
        if (Math.abs(angle) > (angle * foot.sign < 0 ? 0.29 : 0.41)) {
          pivot = foot.sign;
          break;
        }
      }
    }
    progress = pivot && idle ? Math.min(1, progress + dt / 0.165) : 0;
    const stepUp = Math.sin(Math.PI * progress) ** 2;
    if (idle) support = -pivot * stepUp;

    for (const foot of legs) {
      const { sign, h, k, a, hip, knee, ankle, target, anchor, orientation } = foot;
      hip.getWorldPosition(h);
      knee.getWorldPosition(k);
      ankle.getWorldPosition(a);
      ankle.getWorldQuaternion(orientation);
      target.copy(a);
      const cycle = (phase + (sign < 0 ? 1.5 : 1) - center) % 1;
      const time = cycle > 0.5 ? cycle - 1 : cycle;
      const contact = 1 - smoothstep(Math.abs(time), half * 0.72, half * 1.16);
      const weight = lerp(1, contact, moving);
      support += sign * contact * moving;
      if (procedural > 0) {
        // Walk back through stance at ground speed. In swing, bring the boot
        // around in a smooth arc. Keep the knees forward when backing up.
        const sweep = cycle - smoothstep(cycle, half, 1 - half);
        const lift = Math.sin(Math.PI * clamp((cycle - 0.246) / 0.508, 0, 1)) ** 2;
        const width = lerp(0.125 + 0.045 * duck, 0.229, sideways);
        step
          .set(
            sign * width - across * sweep * 0.83,
            foot.height + lift * moving * 0.085,
            along * sweep - 0.114 * duck + 0.091 * sign * sideways,
          )
          .applyQuaternion(root.quaternion)
          .add(root.position);
        target.lerp(step, procedural);
      }

      // Anchor in world space, including across turns and small changes of
      // pace. Release gracefully for pivots, stops and sudden collisions.
      if (!foot.pinned || !weight) {
        anchor.copy(target);
        foot.pinned = weight > 0;
      }
      flat.copy(root.quaternion).multiply(foot.bind);
      if (!still) {
        foot.yaw = root.rotation.y;
        foot.rest.copy(flat);
      }
      const turning = idle && pivot === sign;
      const turn = turning ? smoothstep(progress, 0, 1) : 0;
      const drift = Math.hypot(target.x - anchor.x, target.z - anchor.z);
      const limit = idle ? 0.155 : 0.095;
      if (drift > limit) anchor.lerp(target, 1 - limit / drift);
      target.x = lerp(target.x, anchor.x, weight * (1 - turn));
      target.z = lerp(target.z, anchor.z, weight * (1 - turn));
      if (idle) orientation.copy(foot.rest).slerp(flat, turn).normalize();
      else orientation.slerp(flat, Math.max(procedural, weight * 0.86)).normalize();
      if (turn === 1) {
        anchor.copy(target);
        foot.yaw = root.rotation.y;
        foot.rest.copy(flat);
      }

      let needed = -Infinity;
      for (const point of foot.pads) {
        pad.copy(point).applyQuaternion(orientation).add(target);
        const y = geo ? geo.floor(pad.x, pad.z, p.y + 0.23, 0.012) : p.y;
        if (y >= p.y - 0.26) needed = Math.max(needed, y - pad.y);
      }
      // Do not pull a leg down a cliff when none of its pads has support.
      if (!Number.isFinite(needed)) {
        foot.pinned = false;
        needed = 0;
      }
      const height = clamp(needed, -0.22, 0.31);
      foot.lift = Math.max(height, foot.lift * Math.exp(-dt * 27));
      target.y += lerp(foot.lift, height, weight) + (turning ? stepUp * 0.063 : 0);
    }
    still = idle;
    if (!idle || progress === 1) pivot = progress = 0;

    // Transfer mass onto the supporting leg. Lower the pelvis only as far
    // as necessary for both measured link lengths to reach their targets.
    offset += (support * lerp(0.037, 0.018, run) - offset) * (1 - Math.exp(-dt * 17));
    shift.set(offset, 0, 0.044 * duck).applyQuaternion(root.quaternion);
    let needed = 0;
    for (const { h, k, a, target } of legs) {
      const len = h.distanceTo(k) + k.distanceTo(a) - 0.002;
      const dx = target.x - h.x - shift.x,
        dz = target.z - h.z - shift.z;
      needed = Math.max(needed, h.y - target.y - Math.sqrt(Math.max(0, len * len - dx * dx - dz * dz)));
    }
    drop = Math.max(Math.min(needed, 0.14), drop * Math.exp(-dt * 17));
    body.position.x += offset;
    body.position.y -= drop;
    body.position.z += 0.044 * duck;
    shift.y = -drop;
    for (const { sign, hip, knee, ankle, h, k, a, target, orientation } of legs) {
      solve(
        h.add(shift),
        k.add(shift),
        a.add(shift),
        target,
        root.quaternion,
        upper,
        lower,
        sign * procedural,
      );
      point(hip, knee, upper);
      point(knee, ankle, lower);
      ankle.quaternion.copy(knee.getWorldQuaternion(frame).invert()).multiply(orientation).normalize();
    }
  }
  return { place, reset };
}
