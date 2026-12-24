import { lowerBody } from './stance.js';
import { stroke, axeAngles } from './combatMotion.js';
import { cadence, gaitBlend } from './gait.js';
import { footing } from './footing.js';
import { poseClock } from './motionLayer.js';
import { swimPose } from './swim.js';
import * as T from 'three';

import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { delta } from './route.js';
import { group, box, rod, batch } from './model.js';
import { surface, halo } from './textures.js';
import { pistol, hatchet } from './combatArt.js';
import { residents, fabric } from './residents.js';
import { dress } from './outfits.js';
const Q = () => new T.Quaternion();
const { smoothstep, clamp } = T.MathUtils;
const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0),
  Z = new T.Vector3(0, 0, 1);
const parentFrame = Q(),
  shift = Q(),
  axis = new T.Vector3();
const toward = (a, b, dt, rate) => a + (b - a) * (1 - Math.exp(-dt * rate));
// The rigs use different local axes for spine, eyes and collar. Express
// posture corrections in the actor's frame instead of rotating local X or Z.
function adjust(root, bone, direction, angle) {
  if (Math.abs(angle) < 0.0001) return;
  bone.parent.getWorldQuaternion(parentFrame).invert();
  axis.copy(direction).applyQuaternion(root.quaternion).applyQuaternion(parentFrame).normalize();
  bone.quaternion.premultiply(shift.setFromAxisAngle(axis, angle));
}
// Exact critically damped response to a constant target over a frame.
// The torso follows the acceleration a little after the player pushes off.
function spring(rate) {
  let angle = 0,
    velocity = 0;
  return (target, dt) => {
    if (target === null) {
      angle = velocity = 0;
      return;
    }
    const error = angle - target;
    const impulse = (velocity + rate * error) * dt;
    const decay = Math.exp(-rate * dt);
    velocity = (velocity - rate * impulse) * decay;
    angle = target + (error + impulse) * decay;
    return angle;
  };
}

// Split the acceleration tilt over the lumbar and thoracic spine. Keep
// the gaze stable and avoid adding a second bank on free running turns.
export function momentum(root, j) {
  const pitch = spring(21),
    roll = spring(23);
  let vx = 0,
    vz = 0,
    ready = false;
  return (p, dt, running, aim) => {
    if (!p || !p.grounded || p.takeoff || p.roll || p.transition || p.swimming || dt > 0.15) {
      ready = false;
      pitch(null);
      roll(null);
      return;
    }
    const ax = ready && dt ? (p.vx - vx) / dt : 0;
    const az = ready && dt ? (p.vz - vz) / dt : 0;
    vx = p.vx;
    vz = p.vz;
    ready = true;
    const sin = Math.sin(root.rotation.y),
      cos = Math.cos(root.rotation.y);
    const gain = 1 - 0.58 * aim;
    const bend = pitch(0.15 * gain * Math.atan2(ax * sin + az * cos, 9.81), dt);
    const tilt = roll(running ? 0 : -0.11 * gain * Math.atan2(ax * cos - az * sin, 9.81), dt);
    adjust(root, j.Spine, X, bend * 0.62);
    adjust(root, j.Spine1, X, bend * 0.38);
    adjust(root, j.Spine1, Z, tilt);
    adjust(root, j.Neck, X, -0.76 * bend);
    adjust(root, j.Neck, Z, -0.68 * tilt);
  };
}

function envelope(t, wait, up, hold, down) {
  return smoothstep(t, wait, wait + up) * (1 - smoothstep(t, wait + up + hold, wait + up + hold + down));
}
// Let the collar travel with each strike while the neck stabilises the gaze.
// Splitting the twist leaves the feet planted even on a hard miss.
export function transfer(root, j, m) {
  if (!m.guard && !m.turn) return;
  const { turn, lean, side, drive, cock, follow } = m;
  adjust(root, j.Spine, Y, 0.37 * turn);
  adjust(root, j.Spine1, Y, 0.39 * turn);
  adjust(root, j.Spine2, Y, 0.24 * turn);
  adjust(root, j.Spine, X, 0.64 * lean);
  adjust(root, j.Spine1, X, 0.36 * lean);
  adjust(root, j.Spine1, Z, side * (0.065 * drive - 0.057 * cock + 0.087 * follow));
  const collar = side > 0 ? j.rCollar : j.lCollar;
  if (collar) adjust(root, collar, Y, side * (0.22 * drive - 0.14 * cock));
  adjust(root, j.Neck, Y, -0.36 * turn);
  adjust(root, j.Head, Y, -0.51 * turn);
  adjust(root, j.Head, X, -0.65 * lean);
}
function flinch(root, j, weight, s) {
  if (weight < 0.003) return;
  adjust(root, j.Spine, X, 0.17 * weight);
  adjust(root, j.Spine1, Y, -0.24 * s * weight);
  adjust(root, j.Spine2, Z, 0.13 * s * weight);
  adjust(root, j.Neck, X, 0.115 * weight);
  adjust(root, j.Head, Y, -0.17 * s * weight);
}
let people;
function bones(root) {
  const keys = {};
  root.traverse((o) => {
    if (o.isBone) keys[o.name] = o;
  });
  const names = {
    Hips: 'hip',
    Spine: 'abdomen',
    Spine1: 'abdomen2',
    Spine2: 'chest',
    Head: 'head',
    Neck: 'neck',
  };
  for (const [side, k] of [
    ['Left', 'l'],
    ['Right', 'r'],
  ])
    for (const [name, key] of Object.entries({
      Arm: 'Shldr',
      ForeArm: 'ForeArm',
      Hand: 'Hand',
      UpLeg: 'Thigh',
      Leg: 'Shin',
      Foot: 'Foot',
      HandMiddle1: 'Mid1',
    }))
      names[side + name] = k + key;
  for (const [key, name] of Object.entries(names)) keys[key] = keys[name];
  return keys;
}
// Cache the open and closed poses in each phalanx's own frame. Neither
// avatar needs a specific bone convention and the idle clips stay untouched.
function fingers(joints, side) {
  const s = side === 'l' ? 1 : -1;
  const get = (name) => joints[side + name].getWorldPosition(new T.Vector3());
  const across = get('Index1').sub(get('Pinky1')).normalize();
  const along = get('Mid1').sub(get('Hand')).normalize();
  const inward = new T.Vector3().crossVectors(along, across).multiplyScalar(s).normalize();
  const hinge = new T.Vector3().crossVectors(along, inward).normalize();
  const pose = [];
  for (const digit of ['Thumb', 'Index', 'Mid', 'Ring', 'Pinky']) {
    const thumb = digit === 'Thumb';
    const spread = digit === 'Pinky' ? 1.07 : digit === 'Index' ? 0.92 : 1;
    const cross = thumb
      ? get('Thumb2')
          .sub(get('Thumb1'))
          .cross(inward.clone().addScaledVector(along, 0.6).addScaledVector(across, -0.48))
          .normalize()
      : hinge;
    const angles = thumb ? [0.63, 0.52, 0.43] : [1.28, 1.57, 0.96];
    for (let n = 0; n < 3; n++) {
      const bone = joints[side + digit + (n + 1)];
      const axis = cross.clone().applyQuaternion(bone.parent.getWorldQuaternion(Q()).invert());
      const open = bone.quaternion.clone();
      const closed = Q()
        .setFromAxisAngle(axis, angles[n] * spread)
        .multiply(open);
      pose.push({ bone, open, closed, trigger: digit === 'Index' });
    }
  }
  let curl = 0.17,
    index = curl;
  return (dt, target, trigger = target) => {
    curl = toward(curl, target, dt, 23);
    index = toward(index, trigger, dt, 24);
    for (const { bone, open, closed, trigger } of pose)
      bone.quaternion.slerpQuaternions(open, closed, trigger ? index : curl);
  };
}
export async function loadActors() {
  const data = (id) => {
    const raw = atob(document.getElementById(id).textContent.trim());
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
  };
  people = await residents(data);
}
export function actor(scene, female = false, i = 0, hostile = false, hero = true) {
  const model = people[Number(female)];
  const root = group(scene),
    body = clone(model.root),
    joints = bones(body);
  root.add(body);
  dress(body, joints, i, female, hostile, hero);
  const coat = fabric(body.getObjectByName('Jacket'));
  // Keep the skeleton's frame orthogonal for the leg and arm solves.
  // Shoulder width and coat cuts are already varied on the garment mesh.
  if (!hero) body.scale.setScalar(0.956 + (i % 5) * 0.016);
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = !o.material.transparent;
    o.receiveShadow = true;
  });
  const rest = [];
  for (const name of [
    'Hips',
    'Spine',
    'Spine1',
    'Spine2',
    'LeftUpLeg',
    'LeftLeg',
    'RightUpLeg',
    'RightLeg',
    'LeftFoot',
    'RightFoot',
  ]) {
    rest.push([joints[name], joints[name].quaternion.clone()]);
  }
  const pelvis = joints.Hips.position.clone(),
    mixer = new T.AnimationMixer(body);
  const updatePose = poseClock(mixer, joints);
  if (hero) body.userData.gait = gaitBlend();
  const actions = {};
  for (const a of model.clips) {
    const act = mixer.clipAction(a).play();
    act.time = (i * 0.367) % a.duration;
    act.weight = a.name === 'Idle' ? 1 : 0;
    actions[a.name] = act;
  }
  const lids = ['Head', 'eyelash'].map((name) => body.getObjectByName(name));
  const eyes = ['eye_l', 'eye_r'].map((name) => {
    const eye = body.getObjectByName(name);
    return { eye, base: eye.quaternion.clone(), center: eye.position.clone() };
  });
  const left = fingers(joints, 'l'),
    right = fingers(joints, 'r');
  const grip = (dt, l, r, index = r) => {
    left(dt, l);
    right(dt, r, index);
  };
  const civil = !hero && !hostile;
  const breathRate = 1.42 + (i % 7) * 0.078;
  const feet = new T.Vector3(),
    swing = [0, 0];
  let breath = i * 1.637 * breathRate,
    effort = 0;
  let previousSpeed = 0,
    inertialLean = 0;
  // Bind-pose forward in the head frame, independent of the inherited idle
  // rotation. A moving character can turn its eyes before its shoulders.
  const straight = new T.Vector3(0, 0, -1).applyQuaternion(joints.Head.getWorldQuaternion(Q()).invert());
  function lookAt(yaw, pitch, focus) {
    const front = axis
      .copy(straight)
      .applyQuaternion(joints.Head.getWorldQuaternion(parentFrame))
      .applyQuaternion(shift.copy(root.quaternion).invert());
    const h = delta(yaw - Math.atan2(-front.x, -front.z));
    const v = pitch - Math.asin(clamp(front.y, -1, 1));
    const yawPart = clamp(h, -0.92, 0.92) * focus,
      pitchPart = clamp(v, -0.54, 0.42) * focus;
    adjust(root, joints.Neck, Y, yawPart * 0.33);
    adjust(root, joints.Neck, X, pitchPart * 0.28);
    adjust(root, joints.Head, Y, yawPart * 0.67);
    adjust(root, joints.Head, X, pitchPart * 0.72);
  }
  function move(dt, speed, closed = 0, gaitPhase) {
    const turn = 1 - Math.exp(-dt * 10),
      running = T.MathUtils.smoothstep(speed, 1.85, 3.72);
    const walk = Math.min(1, speed / 0.65) * (1 - running);
    actions.Walk.weight += (walk - actions.Walk.weight) * turn;
    actions.Run.weight += (running - actions.Run.weight) * turn;
    actions.Idle.weight = 1 - actions.Walk.weight - actions.Run.weight;
    // Both source clips start as the right foot passes underneath. Align
    // cycles while they cross-fade to avoid opposing footfalls cancelling.
    const wt = actions.Walk.getClip().duration,
      rt = actions.Run.getClip().duration;
    // The hero's clock advances with actual movement, including short
    // frames that end in a collision. NPCs supply speed rather than phase.
    const rate = gaitPhase === undefined ? cadence(speed) : 0;
    if (gaitPhase !== undefined) actions.Walk.time = ((gaitPhase / (2 * Math.PI)) % 1) * wt;
    actions.Walk.timeScale = rate * wt;
    actions.Run.timeScale = rate * rt;
    actions.Run.time = (actions.Walk.time / wt) * rt;

    updatePose(dt);
    if (hero) body.userData.gait.update(speed, dt);
    const t = mixer.time + i * 1.637;
    const beat = t % (3.1 + (i % 6) * 0.39);
    const shut = Math.max(
      closed,
      T.MathUtils.smoothstep(beat, 0, 0.072) * (1 - T.MathUtils.smoothstep(beat, 0.086, 0.207)),
    );
    for (const lid of lids) lid.morphTargetInfluences[0] = 0.147 + 0.853 * shut;
    // Hold a fixation, glance briefly elsewhere and settle. Vary timing
    // between actors rather than cycling both eyes continuously.
    const glance = envelope(t % (2.4 + (i % 5) * 0.23), 0.43, 0.053, 0.31, 0.088);
    for (const { eye, base, center } of eyes) {
      eye.quaternion.copy(base);
      adjust(root, eye, Y, 0.056 * glance * Math.cos(i * 6.85 + t * 0.8) * (1 - shut));
      adjust(root, eye, X, -0.025 * glance * (1 - shut));
      eye.position.copy(center);
      eye.translateZ(0.003 * shut);
    }
    // Blend the crouched combat idle into an upright stance. Posture and
    // breathing remain independent from heading and planted feet.
    const relax = actions.Idle.weight * (hostile ? 0.37 : hero ? 0.61 : 0.87);
    for (const [bone, rotation] of rest) bone.quaternion.slerp(rotation, relax);
    joints.Hips.position.lerp(pelvis, relax);
    const still = relax * (1 - closed);
    // Keep the breathing phase continuous through a sprint and its
    // recovery. The chest expands first, then the collarbones lift.
    const work = smoothstep(speed, 1.8, 5.1);
    effort = toward(effort, work, dt, work > effort ? 0.96 : 0.31);
    breath += dt * breathRate * (1 + 0.89 * effort);
    const inhale = Math.sin(breath + 0.18 * Math.sin(0.84 * t));
    const recover = effort * still;
    const shrug = (0.011 * still + 0.035 * recover) * Math.sin(breath - 0.39);
    adjust(root, joints.lCollar, Z, -shrug);
    adjust(root, joints.rCollar, Z, shrug);
    adjust(root, joints.Neck, X, 0.018 * recover * inhale);
    const weight = Math.tanh(2.6 * Math.sin(t * 0.82 + 0.26 * Math.sin(t * 0.69))) * still;
    const stride = actions.Walk.weight + actions.Run.weight;
    const runningWeight = actions.Run.weight;
    if (!hero) {
      const impulse = clamp((speed - previousSpeed) / Math.max(0.01, dt), -7, 7);
      previousSpeed = speed;
      inertialLean = toward(inertialLean, impulse * 0.015, dt, 6);
    }
    adjust(root, joints.Spine, X, (-inertialLean - 0.038 * runningWeight) * (1 - closed));
    adjust(root, joints.Spine2, X, inhale * (0.015 * still + 0.028 * recover));
    adjust(root, joints.Spine1, Z, -0.048 * weight);
    adjust(root, joints.Spine, Y, 0.052 * weight);
    // Small transfer of weight with each pause. Re-aim the thighs to
    // compensate at the ankles so boots do not slide sideways.
    if (civil && Math.abs(weight) > 0.001) {
      const lateral = 0.026 * weight;
      joints.Hips.position.x -= lateral;
      for (const side of ['Left', 'Right']) {
        const thigh = joints[side + 'UpLeg'],
          shin = joints[side + 'Leg'];
        const leg = shin
          .getWorldPosition(feet)
          .sub(thigh.getWorldPosition(axis))
          .applyQuaternion(shift.copy(root.quaternion).invert());
        leg.x -= lateral;
        direct(root, thigh, shin, leg, 0.52);
      }
    }
    if (!civil) joints.Head.rotateX(0.044 * relax);
    for (const side of ['Left', 'Right']) {
      const sign = side === 'Left' ? -1 : 1,
        index = sign === 1 ? 1 : 0;
      const upper = joints[side + 'Arm'],
        lower = joints[side + 'ForeArm'],
        hand = joints[side + 'Hand'];
      // The opposite leg drives the arm; measuring each foot instead of
      // using a second clock keeps stride, start and stop in phase.
      const back = root.worldToLocal(joints[side + 'Foot'].getWorldPosition(feet)).z;
      swing[index] = toward(swing[index], -clamp((back - 0.025) / 0.34, -1, 1) * stride, dt, 17);
      const reach = swing[index] * (0.43 + 0.23 * runningWeight);
      const loosen = still * (0.033 * Math.sin(t * 1.91 + sign) + 0.024 * sign * inhale);
      // Leave the captured runner's elbow path mostly intact at speed.
      const weightArm = (civil ? 0.87 : hostile ? 0.5 : 0.73) * (1 - 0.68 * runningWeight);
      const strength = clamp(relax * 1.09 + stride * weightArm, 0, 1);
      const width = (civil ? 0.315 : 0.31) + loosen + 0.066 * runningWeight;
      const bias = still * sign * ((i % 3) - 1) * 0.089;
      direct(root, upper, lower, new T.Vector3(sign * width, -1, 0.11 + reach + loosen + bias), strength);
      direct(
        root,
        lower,
        hand,
        new T.Vector3(
          -sign * (0.05 + 0.12 * runningWeight),
          -0.96 + 0.55 * runningWeight,
          -0.32 + reach - 0.61 * runningWeight + 0.069 * weight * sign + loosen + bias,
        ),
        strength,
      );
      direct(
        root,
        hand,
        joints[side + 'HandMiddle1'],
        new T.Vector3(-sign * 0.16, -1 + 0.59 * runningWeight, -0.21 + reach - 0.71 * runningWeight + bias),
        strength,
      );
    }
    return actions.Run.time / rt;
  }
  return { root, body, joints, move, lookAt, grip, coat };
}
function direct(root, bone, child, to, opacity) {
  if (!child || opacity < 0.003) return;
  const line = axis.copy(child.position).normalize().applyQuaternion(bone.quaternion);
  bone.parent.getWorldQuaternion(parentFrame).invert();
  to.normalize().applyQuaternion(root.quaternion).applyQuaternion(parentFrame).normalize();
  shift.setFromUnitVectors(line, to).multiply(bone.quaternion);
  bone.quaternion.slerp(shift, opacity);
}
// The navigation controller may slide along a wall, back away or hold
// still while aiming. Drive both stride and foot locks from measured travel.
function npcStride(scene, root, body, joints, move) {
  const previous = new T.Vector3();
  const contact = { grounded: true, y: 0, speed: 0 };
  const feet = footing(
    {
      floor(x, z, high, r) {
        const terrain = scene.userData.footing;
        return terrain ? terrain.floor(x, z, high, r) : contact.y;
      },
    },
    root,
    body,
    joints,
  );
  let ready = false,
    redirect = 0;
  return (dt, nominal, closed, offGround, player) => {
    body.position.set(0, 0, 0);
    const dx = root.position.x - previous.x,
      dz = root.position.z - previous.z;
    const distance = Math.hypot(dx, dz);
    const tracked = ready && distance < 0.8 && dt > 0 && dt <= 0.15;
    const speed = tracked ? Math.min(6, distance / dt) : nominal;
    previous.copy(root.position);
    ready = !offGround;
    const phase = move(dt, offGround ? 0 : speed, closed);
    if (offGround || (player && Math.hypot(player.x - previous.x, player.z - previous.z) > 26)) {
      redirect = 0;
      feet.reset();
      return;
    }
    if (!tracked) feet.reset();
    const direction = tracked && speed > 0.04 ? delta(Math.atan2(dx, -dz) + root.rotation.y) : 0;
    redirect = toward(redirect, Math.min(1, speed / 0.74), dt, 18);
    contact.y = root.position.y;
    contact.speed = speed;
    feet.place(contact, dt, phase, direction, redirect);
  };
}
export function inhabitant(scene, i, worker = false) {
  const { root, body, joints, move, lookAt, grip, coat } = actor(scene, !worker, i, false, false);
  const stride = npcStride(scene, root, body, joints, move);
  let last = 0,
    guard = 0,
    attention = 0,
    yaw = 0,
    pitch = 0,
    contact = 0,
    since = 0;
  const expression = body.getObjectByName('Head').morphTargetInfluences;
  const glancePeriod = 5.1 + 0.42 * (i % 6),
    dominant = i % 3 === 1 ? -1 : 1;
  return {
    root,
    animate(t, speed, alarm, player, fallen = 0, stun = 0, hitSide = 1) {
      const dt = Math.min(0.08, Math.max(0, t - last));
      last = t;
      coat(dt);
      const hurt = clamp(stun / 0.34, 0, 1);
      // A passenger uses the moving boat's own seated or standing pose.
      const afloat =
        root.position.y < 0.4 &&
        !Number.isFinite(
          scene.userData.footing?.floor(root.position.x, root.position.z, root.position.y + 0.02, 0.012),
        );
      stride(
        dt,
        speed,
        Math.max(fallen, smoothstep(hurt, 0.55, 0.86)),
        fallen > 0 || !player || afloat,
        player,
      );
      guard = toward(guard, alarm ? 1 : 0, dt, alarm ? 12 : 5);
      const dx = player ? root.position.x - player.x : 0,
        dz = player ? root.position.z - player.z : 0;
      const d = Math.hypot(dx, dz);
      const relative = delta(Math.atan2(dx, dz) - root.rotation.y);
      const near =
        player &&
        Math.abs(root.position.y - player.y) < 1.65 &&
        d < 4.1 &&
        Math.abs(relative) < 1.49 &&
        !alarm;
      attention = toward(attention, near ? 1 : 0, dt, near ? 10 : 3.8);
      since += dt;
      if (near) contact += dt;
      else if (attention < 0.12) contact = 0;
      const calm = (1 - guard) * (1 - fallen);
      const phase = (since + i * 2.43) % glancePeriod;
      const glance = envelope(phase, 0.42, 0.38, 0.99, 0.57) * (1 - attention);
      const nod = envelope(contact, 0.18, 0.18, 0.045, 0.29);
      const tilt = near
        ? Math.atan2(
            player.y + 1.61 - lowerBody(player) - root.position.y - 1.68 * body.scale.y,
            Math.max(0.35, d),
          )
        : 0;
      yaw = toward(yaw, near ? clamp(relative, -0.96, 0.96) : 0.37 * dominant * glance, dt, near ? 12 : 5);
      pitch = toward(pitch, tilt - 0.098 * nod - 0.082 * glance, dt, 8);
      adjust(root, joints.Spine1, X, -0.21 * guard);
      adjust(root, joints.Spine2, Y, yaw * 0.23 * calm);
      adjust(root, joints.Head, Z, 0.038 * Math.sin(t * 1.12 + i) * calm);
      lookAt(yaw, pitch, calm * 0.94);
      adjust(root, joints.Head, X, -0.23 * guard - 0.22 * fallen);
      flinch(root, joints, hurt, hitSide || 1);
      // A single greeting on approach. Rest between gestures and alternate
      // the presenting hand while keeping the other elbow loose.
      const still = 1 - smoothstep(speed, 0.09, 1.12);
      const greet = envelope(contact, 0.39 + 0.08 * (i % 3), 0.39, 0.26, 0.58);
      expression[1] = calm * attention * (0.13 + 0.67 * greet + 0.12 * Math.sin(0.94 * t + i));
      expression[2] = guard * (1 - fallen);
      const wave = i % 3 === 0,
        invite = i % 3 === 1;
      const explain = envelope(contact % (6.1 + (i % 4) * 0.76), 3.68, 0.48, 0.49, 0.72);
      const idle = (0.16 + 0.19 * smoothstep(speed, 0.5, 3)) * (1 - fallen);
      grip(
        dt,
        idle * (1 - attention * (dominant === -1 ? greet : explain)),
        idle * (1 - attention * (dominant === 1 ? greet : explain)),
      );
      const settle = envelope(phase, 2.8, 0.45, 0.52, 0.58) * (1 - attention) * still;
      for (const side of ['Left', 'Right']) {
        const sign = side === 'Left' ? -1 : 1;
        const upper = joints[side + 'Arm'],
          lower = joints[side + 'ForeArm'],
          hand = joints[side + 'Hand'];
        const gesture = sign === dominant ? greet : explain;
        const reach = calm * still * attention * gesture;
        const tuck = calm * settle * (sign === dominant ? 0.71 : 0);
        const lift = guard * (1 - fallen);
        const amount = clamp(lift + reach + tuck, 0, 1);
        if (amount < 0.004) continue;
        const open = sign === dominant && invite ? 0.45 : 0;
        const raise = sign === dominant && wave ? 0.63 : 0;
        direct(
          root,
          upper,
          lower,
          new T.Vector3(
            sign * (0.36 + 0.23 * lift + open),
            -0.94 + 0.22 * lift,
            -0.52 - 0.66 * lift + 0.51 * tuck,
          ),
          amount,
        );
        direct(
          root,
          lower,
          hand,
          new T.Vector3(
            -sign * (0.49 + 0.4 * tuck - open),
            0.34 + lift + 0.55 * tuck + raise,
            -0.92 + 0.86 * lift + 0.37 * tuck + 0.58 * raise,
          ),
          amount,
        );
        direct(
          root,
          hand,
          joints[side + 'HandMiddle1'],
          new T.Vector3(-sign * 0.39, 0.09 + lift + raise, -1 + lift + 0.43 * raise),
          amount,
        );
      }
    },
  };
}
export function raiders(scene) {
  let id = 0;
  return (gun, mate) => {
    const { root, joints, move, body, grip, coat, lookAt } =
      mate != null
        ? actor(scene, mate === 1, [6, 3, 15][mate], false, false)
        : actor(scene, id === 5, id++, true, false);
    const stride = npcStride(scene, root, body, joints, move);
    const gear = group(root);
    const metal = surface(2, 0x828785),
      wood = surface(3),
      dark = surface(2, 0x484849);
    if (gun) pistol(gear, metal, wood, dark, metal);
    else hatchet(gear, metal, wood, dark, metal);
    batch(gear);
    const muzzle = group(gear, 0, 0.083, -0.26),
      flash = halo(muzzle, 0, 0, 0, 1.1, 0xff8637, 0.94);
    const hand = new T.Vector3(),
      dir = new T.Vector3(),
      cur = new T.Vector3();
    function aimAt(bone, child, v, weight) {
      if (!weight) return;
      bone.getWorldPosition(cur);
      child.getWorldPosition(dir).sub(cur).normalize();
      const parent = bone.parent.getWorldQuaternion(Q());
      const align = Q().setFromUnitVectors(dir, v.normalize().applyQuaternion(root.quaternion));
      bone.quaternion.slerp(
        parent.clone().invert().multiply(align).multiply(parent).multiply(bone.quaternion),
        weight,
      );
    }
    let lift = 0,
      flinchWeight = 0;
    let eyeContact = 0,
      turnHead = 0,
      pitchHead = 0,
      restTime = 0;
    const expression = body.getObjectByName('Head').morphTargetInfluences;
    function pose(b, t, dt, moving, swim, player, enemy) {
      const fall = Math.min(1, b.fall * 1.67);
      root.position.set(b.x, b.y + 0.08 * fall, b.z);
      root.rotation.y += delta(b.yaw - root.rotation.y) * (dt ? 1 - Math.exp(-dt * 12) : 1);
      root.rotation.x = fall * 1.48;
      coat(dt, swim);
      if (!root.visible) return;
      body.rotation.set(0, 0, 0);
      flinchWeight = toward(flinchWeight, b.stun > 0 ? Math.min(1, b.stun * 9) : 0, dt, b.stun ? 34 : 13);
      stride(
        dt,
        moving ? (b.alert ? 3.28 : 1.04) : 0,
        Math.max(fall, flinchWeight * 0.83),
        swim || fall > 0,
        player,
      );
      const attack = b.swing / 0.39;
      // A companion can hurry to catch the player without drawing a bead on them.
      const ready = mate == null ? b.alert : enemy;
      lift += ((b.windup || attack ? 1 : ready && gun ? 0.77 : 0) - lift) * (1 - Math.exp(-dt * 11));
      expression[1] = 0;
      expression[2] = (1 - fall) * Math.max(flinchWeight, 0.71 * lift);
      if (mate != null && player && !swim) {
        const dx = b.x - player.x,
          dz = b.z - player.z;
        const dist = Math.hypot(dx, dz);
        const relative = delta(Math.atan2(dx, dz) - root.rotation.y);
        const near = !enemy && !fall && !b.stun && dist < 4.7 && Math.abs(relative) < 1.47;
        const tilt = Math.atan2(
          player.y + 1.61 - lowerBody(player) - b.y - 1.68 * body.scale.y,
          Math.max(0.4, dist),
        );
        eyeContact = near ? eyeContact + dt : 0;
        // A companion on watch breaks eye contact to check the trail,
        // but never scans during combat, a greeting, or while moving.
        restTime = enemy || moving || fall || b.stun ? 0 : restTime + dt;
        const watch = envelope(restTime % (7.8 + mate * 0.67), 3.68 + 0.42 * mate, 0.46, 0.85, 0.58);
        const direction = mate === 1 ? -1 : 1;
        const glance = watch * (near ? smoothstep(eyeContact, 2.3, 3.4) : 1);
        const nod = envelope(eyeContact, 0.21, 0.18, 0.036, 0.26);
        const contactYaw = near ? clamp(relative, -0.83, 0.83) : 0;
        turnHead = toward(turnHead, contactYaw * (1 - glance) + direction * 0.52 * glance, dt, 10);
        pitchHead = toward(pitchHead, near ? tilt * (1 - glance) - 0.091 * nod : -0.045, dt, 9);
        const weight = (1 - fall) * (1 - flinchWeight) * (1 - lift);
        adjust(root, joints.Spine2, Y, 0.18 * weight * turnHead);
        lookAt(turnHead, pitchHead, weight * 0.95);
        expression[1] = weight * envelope(eyeContact, 0.14, 0.42, 0.61, 0.81) * 0.51;
      }
      const phase = b.windup > 0 ? 0.53 * (1 - b.windup / 0.54) : 1 - 0.47 * attack;
      const m = stroke(true, 1 - phase);
      const hold = swim ? 0 : 1 - fall;
      grip(
        dt,
        hold * (0.22 + (gun ? 0.5 * lift : 0.2 * m.guard)),
        hold * 0.87,
        hold * (gun ? 0.35 + 0.15 * attack : 0.86),
      );
      if (swim) swimPose(root, body, joints, moving ? 1.94 : 0, t * 5.2 + b.id);
      else {
        if (!gun) transfer(root, joints, m);
        flinch(root, joints, flinchWeight, b.hitSide || 1);
        if (gun) {
          aimAt(
            joints.RightArm,
            joints.RightForeArm,
            new T.Vector3(0.23, -0.91 + lift * 0.82, -0.17 - lift),
            0.93,
          );
          aimAt(
            joints.RightForeArm,
            joints.RightHand,
            new T.Vector3(-0.31, -0.77 + lift * 1.09, -0.54),
            0.98,
          );
          aimAt(joints.LeftArm, joints.LeftForeArm, new T.Vector3(-0.21, -0.7, -0.78), lift);
          aimAt(joints.LeftForeArm, joints.LeftHand, new T.Vector3(0.84, 0.37, -0.61), lift);
        } else {
          const { reach: r, cock: c, follow: f } = m;
          aimAt(
            joints.RightArm,
            joints.RightForeArm,
            new T.Vector3(
              0.41 + 0.57 * c - 0.64 * r - 0.95 * f,
              -0.94 + 0.84 * c + 0.95 * r + 0.42 * f,
              -0.15 - 0.58 * c - 0.93 * r - 0.43 * f,
            ),
            0.96,
          );
          aimAt(
            joints.RightForeArm,
            joints.RightHand,
            new T.Vector3(
              0.03 - 0.21 * c - 0.24 * r - 0.65 * f,
              -0.68 + 1.77 * c + 0.7 * r + 0.23 * f,
              -0.45 + 0.58 * c - 0.73 * r - 0.41 * f,
            ),
            0.99,
          );
          aimAt(joints.LeftArm, joints.LeftForeArm, new T.Vector3(-0.6, -0.73, -0.55), m.guard);
          aimAt(joints.LeftForeArm, joints.LeftHand, new T.Vector3(0.53, 0.39, -0.67), m.guard);
        }
      }
      joints.RightHand.getWorldPosition(hand);
      gear.position.copy(root.worldToLocal(hand)).add(new T.Vector3(0, -0.012, -0.062));
      if (gun) gear.rotation.set(-1.1 + lift * 1.14 + 0.16 * attack ** 3, 0, -0.15);
      else gear.rotation.set(...axeAngles(m), 'YXZ');
      gear.visible = !swim;
      flash.visible = gun && attack > 0.77;
    }
    return { root, muzzle, pose };
  };
}
