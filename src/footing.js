import { MathUtils, Quaternion, Vector3 } from 'three';
import { delta } from './route.js';
import { cadence } from './gait.js';

const { clamp, smoothstep, lerp } = MathUtils;
const vec = () => new Vector3();
const worldUp = new Vector3(0, 1, 0);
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

function leg(j, side, sign, body) {
  const scale = body.scale;
  const ankle = j[side + 'Foot'];
  const bind = ankle.getWorldQuaternion(new Quaternion()).normalize();
  const inverse = bind.clone().invert();
  const origin = ankle.getWorldPosition(vec());
  const height = origin.y;
  // The six floor probes locate the ground. Measure the actual lower
  // rings of the skinned boot once, including its toe flare and tread.
  const shoe = body.getObjectByName('Jacket');
  const sole = [];
  if (shoe) {
    const id = shoe.skeleton.bones.indexOf(ankle);
    const { position, skinIndex } = shoe.geometry.attributes;
    shoe.updateWorldMatrix(true, false);
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== id || position.getY(i) > 0.036) continue;
      sole.push(
        vec()
          .fromBufferAttribute(position, i)
          .applyMatrix4(shoe.matrixWorld)
          .sub(origin)
          .applyQuaternion(inverse),
      );
    }
  }
  // Boot sole profile in the bind pose, matching the rings in residents.js.
  // All vertices of each shoe are weighted to its ankle, including the toe.
  const pads = [
    [0, 0.01, 0.085],
    [0, 0.003, 0.065],
    [0, 0.003, -0.155],
    [0, 0.01, -0.199],
    [-0.069, 0.01, -0.057],
    [0.069, 0.01, -0.057],
  ].map(([x, y, z]) =>
    new Vector3((x + sign * 0.012) * scale.x, y * scale.y - height, z * scale.z).applyQuaternion(inverse),
  );
  return {
    sign,
    bind,
    height,
    pads,
    sole: sole.length ? sole : pads,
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
    surface: new Quaternion(),
    last: vec(),
    lastRotation: new Quaternion(),
    start: vec(),
    startRotation: new Quaternion(),
    planted: false,
  };
}

// Fit a plane to the heel, toe and both edges. Reuse those six floor
// queries for height as well as tilt. Reject mixed supports such as steps.
function supportPlane() {
  const samples = Array.from({ length: 6 }, vec);
  const pad = vec(),
    normal = vec(),
    tilt = new Quaternion();
  return (geo, foot, base, weight, dt) => {
    const { orientation, target, pads, surface } = foot;
    let needed = -Infinity,
      count = 0,
      cx = 0,
      cz = 0,
      cy = 0;
    for (let i = 0; i < pads.length; i++) {
      pad.copy(pads[i]).applyQuaternion(orientation);
      const x = target.x + pad.x,
        z = target.z + pad.z;
      const y = geo ? geo.floor(x, z, base + 0.23, 0.012) : base;
      if (!Number.isFinite(y) || y < base - 0.26) continue;
      needed = Math.max(needed, y - target.y - pad.y);
      samples[count++].set(pad.x, y, pad.z);
      cx += pad.x;
      cz += pad.z;
      cy += y;
    }
    if (count !== pads.length) {
      surface.identity();
      return needed;
    }
    cx /= count;
    cz /= count;
    cy /= count;
    let xx = 0,
      zz = 0,
      xz = 0,
      xy = 0,
      zy = 0;
    for (const sample of samples) {
      const x = sample.x - cx,
        z = sample.z - cz,
        y = sample.y - cy;
      xx += x * x;
      zz += z * z;
      xz += x * z;
      xy += x * y;
      zy += z * y;
    }
    const det = xx * zz - xz * xz;
    if (det < 1e-7) return needed;
    const dx = (xy * zz - zy * xz) / det,
      dz = (zy * xx - xy * xz) / det;
    const intercept = cy - cx * dx - cz * dz;
    for (const s of samples) {
      if (dx * dx + dz * dz > 0.28 || Math.abs(s.y - intercept - s.x * dx - s.z * dz) > 0.008) {
        surface.identity();
        return needed;
      }
    }
    tilt.setFromUnitVectors(worldUp, normal.set(-dx, 1, -dz).normalize());
    surface.slerp(tilt, 1 - Math.exp(-dt * 34));
    tilt.identity().slerp(surface, weight);
    orientation.premultiply(tilt).normalize();
    // Project in the boot's local frame. The extremes on a pitched or
    // rolled sole may fall between the six pressure pads.
    normal.set(dx, -1, dz).applyQuaternion(tilt.copy(orientation).invert());
    needed = -Infinity;
    for (const point of foot.sole) needed = Math.max(needed, normal.dot(point));
    return intercept - target.y + needed;
  };
}

export function footing(geo, root, body, j) {
  const legs = [leg(j, 'Left', -1, body), leg(j, 'Right', 1, body)];
  const ground = supportPlane(),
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
    progress = 0,
    walking = false,
    settle = 0;

  function reset() {
    offset = drop = pivot = progress = 0;
    still = walking = false;
    settle = 0;
    across = along = sideways = 0;
    for (const foot of legs) {
      foot.pinned = false;
      foot.lift = 0;
      foot.surface.identity();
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
    // When a wall or a released input cuts the speed to zero, let the
    // unloaded leg finish its swing. Never drag a planted foot to standing.
    if (idle && walking) {
      settle = 1;
      for (const foot of legs) {
        foot.start.copy(foot.last);
        foot.startRotation.copy(foot.lastRotation);
        foot.planted = foot.pinned && foot.last.y <= p.y + foot.height + 0.028;
      }
    }
    if (!idle) settle = 0;
    walking = !idle;
    const stopping = settle > 0;
    settle = Math.max(0, settle - dt / 0.19);
    const finish = smoothstep(1 - settle, 0, 1);
    if (idle && still && !pivot && !stopping) {
      for (const foot of legs) {
        const angle = delta(root.rotation.y - foot.yaw);
        step
          .set(foot.sign * (0.136 + 0.032 * duck), 0, 0.023 * foot.sign - 0.1 * duck)
          .applyQuaternion(root.quaternion)
          .add(root.position);
        const outOfStance = Math.hypot(foot.anchor.x - step.x, foot.anchor.z - step.z) > 0.23;
        if (outOfStance || Math.abs(angle) > (angle * foot.sign < 0 ? 0.29 : 0.41)) {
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
      const newContact = !foot.pinned || !weight;
      if (newContact) {
        anchor.copy(target);
        foot.pinned = weight > 0;
      }
      flat.setFromAxisAngle(worldUp, root.rotation.y).multiply(foot.bind);
      if (newContact || (Math.abs(delta(root.rotation.y - foot.yaw)) > 0.89 && !idle)) {
        foot.yaw = root.rotation.y;
        foot.rest.copy(flat);
      }
      const turning = idle && pivot === sign;
      const turn = turning ? smoothstep(progress, 0, 1) : 0;
      const drift = Math.hypot(target.x - anchor.x, target.z - anchor.z);
      const limit = 0.095;
      if (!idle && drift > limit) anchor.lerp(target, 1 - limit / drift);
      target.x = lerp(target.x, anchor.x, weight * (1 - turn));
      target.z = lerp(target.z, anchor.z, weight * (1 - turn));
      if (idle) orientation.copy(foot.rest).slerp(flat, turn).normalize();
      else orientation.slerp(flat, procedural).slerp(foot.rest, weight).normalize();
      if (turn === 1) {
        anchor.copy(target);
        foot.yaw = root.rotation.y;
        foot.rest.copy(flat);
      }

      if (stopping) {
        step
          .set(sign * (0.136 + 0.032 * duck), 0, 0.023 * sign - 0.1 * duck)
          .applyQuaternion(root.quaternion)
          .add(root.position);
        const blend = foot.planted ? 0 : finish;
        target.x = lerp(foot.start.x, step.x, blend);
        target.z = lerp(foot.start.z, step.z, blend);
        anchor.copy(target);
        foot.pinned = true;
      }
      const recovering = stopping && !foot.planted;
      if (recovering) orientation.slerp(foot.startRotation, 1 - finish);
      let needed = ground(geo, foot, p.y, recovering ? finish : weight, dt);
      // Do not pull a leg down a cliff when none of its pads has support.
      if (!Number.isFinite(needed)) {
        foot.pinned = false;
        needed = 0;
      }
      const height = clamp(needed, -0.22, 0.31);
      foot.lift = Math.max(height, foot.lift * Math.exp(-dt * 27));
      target.y += lerp(foot.lift, height, weight) + (turning ? stepUp * 0.063 : 0);
      if (stopping && !foot.planted) {
        const lift = foot.start.y - p.y - foot.height;
        const arc = Math.min(1, Math.max(0, 1 - lift / 0.14)) * 0.045 * Math.sin(Math.PI * finish);
        target.y = Math.max(target.y, lerp(foot.start.y, target.y, finish)) + arc;
      }
      foot.last.copy(target);
      foot.lastRotation.copy(orientation);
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
