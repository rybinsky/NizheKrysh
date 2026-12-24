import { supportPlane } from './slope.js';
import { crawlPose } from './crawl.js';
import { footing } from './footing.js';
import { motionLayer } from './motionLayer.js';
import * as T from 'three';
import { swimPose, swimCycle } from './swim.js';
import { stroke, axeAngles, equipMotion } from './combatMotion.js';
import { actor, momentum, transfer } from './actors.js';
import { pack } from './pack.js';
import { group, v, batch } from './model.js';
import { surface, halo } from './textures.js';
import { pistol, rifle, shotgun, hatchet } from './combatArt.js';
import { clamp, delta } from './route.js';

const Q = () => new T.Quaternion();
export function survivor(scene, geo) {
  const { root, body, joints: j, move, lookAt, grip: curl, coat } = actor(scene);
  root.name = 'Каскад 07';
  const wear = pack(root, j.Spine2);
  const equip = equipMotion();
  let guard = 0;
  const gear = group(root),
    weapons = {};
  const metal = surface(2, 0xa0a7aa, 0.38, 0.6, 0.002),
    wood = surface(3, 0xdb975d, 0.6, 0.05, 0.002),
    dark = surface(2, 0x505052, 0.57, 0.1, 0.001),
    steel = surface(2, 0xc0c6c7, 0.31, 0.69, 0.002);
  for (const [name, build] of Object.entries({ pistol, rifle, shotgun, axe: hatchet })) {
    const obj = (weapons[name] = group(gear));
    build(obj, metal, wood, dark, steel);
    batch(obj);
  }
  const flash = halo(gear, 0, 0.09, -0.25, 0.68, 0xffb556, 1);
  const ink = document.createElement('canvas');
  ink.width = ink.height = 128;
  const ctx = ink.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#000e');
  g.addColorStop(0.45, '#0007');
  g.addColorStop(1, '#0000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.1, 0.83),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      color: 0x0a0806,
      map: new T.CanvasTexture(ink),
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const local = (b) => root.worldToLocal(b.getWorldPosition(v()));
  const point = (bone, end, dir, blend = 1) => {
    const orig = local(end).sub(local(bone)).normalize();
    const align = Q().setFromUnitVectors(orig, dir.normalize());
    const q = root.getWorldQuaternion(Q()).invert().multiply(bone.parent.getWorldQuaternion(Q()));
    const dst = q.clone().invert().multiply(align).multiply(q).multiply(bone.quaternion);
    bone.quaternion.slerp(dst, blend);
  };
  // Two-link solve with elbows bending outwards and down. The weapon is
  // attached to the actual grip so hands cannot drift off the stock.
  function arm(side, target, weight, elbow = 0) {
    const s = side === 'Right' ? 1 : -1,
      a = j[side + 'Arm'],
      b = j[side + 'ForeArm'],
      c = j[side + 'Hand'];
    const d = target.clone().sub(local(a)),
      len = clamp(d.length(), 0.05, 0.534);
    d.normalize();
    const pole = v(s * (0.65 + 0.65 * elbow), -1 + 0.71 * elbow, 0.35 + 0.46 * elbow);
    if (elbow < 0) pole.lerp(v(s * 0.23, -1, 0), -elbow);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const along = (0.262 ** 2 - 0.278 ** 2 + len * len) / (2 * len);
    point(
      a,
      b,
      d.multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, 0.262 ** 2 - along ** 2))),
      weight,
    );
    point(b, c, target.clone().sub(local(b)), weight);
    if (j[side + 'HandMiddle1']) point(c, j[side + 'HandMiddle1'], v(-s * 0.19, -0.15, -1), weight);
  }
  const crawl = crawlPose(root, body, j, geo, local, point);
  const feet = footing(geo, root, body, j);
  const travel = motionLayer(j, body, local);
  const balance = momentum(root, j);
  let shoulderSway = 0,
    carry = 0;
  let strafe = 0,
    lead = 1,
    heading = null,
    bank = 0,
    rise = 0,
    air = 0;
  return (p, t, dt, fight, ships, reach) => {
    const boat = ships.active,
      skiff = boat && boat.scale < 1;
    const swim = p.swimming && !p.transition;
    air += ((swim ? 1 : 0) - air) * (1 - Math.exp(-dt * 9));
    wear(p, air, dt, coat(dt, swim));
    if (p.inCar || boat || !p.third || reach <= 0.75) balance(null);
    if (p.inCar && scene.userData.seatDriver) {
      feet.reset();
      heading = null;
      bank = 0;
      root.visible = true;
      shadow.visible = gear.visible = false;
      scene.userData.seatDriver(root, body, j, move, dt);
      return;
    }
    root.visible = boat ? !!skiff && !ships.chase.deck : p.third && reach > 0.75;
    // Keep the contact shadow on its support during jumps. Immediately
    // hiding it on takeoff makes even a small step look like levitation.
    const surfaceY = p.grounded ? p.y : geo?.floor(p.x, p.z, p.y + 0.01, 0.01);
    const gap = p.y - surfaceY;
    shadow.visible = !boat && !p.swimming && !p.transition && root.visible && gap < 1.65;
    if (shadow.visible) {
      shadow.position.set(p.x, surfaceY + 0.017, p.z);
      shadow.material.opacity = 0.72 * (1 - T.MathUtils.smoothstep(gap, 0, 1.65));
      const scale = 1 + 0.22 * gap;
      shadow.scale.set(scale, scale + 1.47 * (p.low || 0), 1);
      const yaw = p.low ? p.crawlYaw : p.yaw;
      if (geo?.relief && Math.abs(geo.relief(p.x, p.z) - surfaceY) < 0.001) {
        const plane = supportPlane(geo.relief, { x: p.x, z: p.z, yaw }, 0.28, 0.18);
        shadow.rotation.set(plane.pitch, -yaw, plane.roll, 'YXZ');
        shadow.rotateX(-Math.PI / 2);
      } else shadow.rotation.set(-Math.PI / 2, -yaw, 0, 'YXZ');
    }
    if (!root.visible) {
      feet.reset();
      heading = null;
      bank = 0;
      return;
    }
    const climb = p.transition,
      step = p.speed;
    if (boat || swim || climb || p.roll) feet.reset();
    const { held, lower } = equip(
      p.weapon,
      dt,
      !!fight.swing || fight.kick > 0.06 || fight.aim > 0.18 || !!fight.loading || !!boat || swim,
    );
    const gun = p.ammo[held] !== undefined,
      aim = fight.aim;
    const motion = stroke(held === 'axe', fight.swing, fight.hand, fight.impact);
    const swing = motion.guard,
      reload = Math.sin(Math.PI * fight.loading);
    const free =
      !p.low &&
      (swim || !gun || (aim < 0.01 && fight.kick < 0.01 && step > 3.6)) &&
      !fight.swing &&
      !climb &&
      step > 0.22;
    const target = p.low ? p.crawlYaw : p.roll ? p.roll.yaw : free ? Math.atan2(p.vx, -p.vz) : p.yaw;
    if (heading === null) heading = target;
    const turn = delta(target - heading) * (1 - Math.exp(-dt * (p.roll ? 29 : gun && !free ? 28 : 13)));
    heading = p.low ? p.crawlYaw : delta(heading + turn);
    // The hips bank into a curve, the gaze leads the shoulders. Use angular
    // speed in the running frame so rotating the camera in place stays level.
    const running = free && p.grounded && !p.roll && !boat && !swim;
    const lean = running ? clamp((turn * step * 0.033) / Math.max(0.001, dt), -0.145, 0.145) : 0;
    bank += (lean - bank) * (1 - Math.exp(-dt * 10));
    rise += ((!p.grounded && !swim && !boat && !climb ? 1 : 0) - rise) * (1 - Math.exp(-dt * 12));
    const phase = climb ? clamp(climb.elapsed / climb.duration, 0, 1) : 0;
    const tuck = Math.sin(phase * Math.PI),
      ladder = climb && Math.abs(climb.y - climb.y0) > 2.6;
    root.position.set(p.x, p.y + p.offset - 0.105 * tuck, p.z);
    root.rotation.set(0, -heading, 0);
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, running ? -bank : 0);
    if (skiff) {
      root.position.copy(boat.mesh.localToWorld(v(0.064, -0.46, 1.317)));
      root.quaternion.copy(boat.mesh.quaternion);
    }
    const stride = move(dt, boat || swim || climb || p.roll ? 0 : step, 0, p.stepPhase);
    if (!boat && !swim && !climb) travel(p, stride, rise, held === 'fists' && !fight.swing);
    if (!boat) balance(p, dt, running, aim);
    const fist = Math.max(guard, swing);
    const loose = 0.14 + 0.24 * T.MathUtils.smoothstep(step, 1.6, 5.2);
    if (swim || p.roll || (p.low && !gun)) curl(dt, 0, 0);
    else if (boat || climb || fight.fishing) curl(dt, 0.56, 0.65);
    else if (gun) curl(dt, 0.72 - 0.47 * reload, 0.85, 0.32 + 0.19 * fight.kick);
    else if (held === 'axe') curl(dt, loose, 0.88);
    else curl(dt, Math.max(loose, fist), Math.max(loose, fist));
    if (p.roll) {
      gear.visible = false;
      guard = 0;
      strafe = 0;
      return;
    }
    // Redirect each stride along the actual velocity while the sight and
    // weapon face forward. The legs travel under the pelvis independently.
    const direction = delta(Math.atan2(p.vx, -p.vz) - heading);
    const fixed = !free && p.grounded && step > 0.25 && !climb && !swim && !boat;
    strafe += ((fixed ? Math.min(step / 1.35, 1) : 0) - strafe) * (1 - Math.exp(-dt * 15));
    // Add the leading knee and counter-swing of a running jump to the
    // standing jump capture. Preserve the lead side until touchdown.
    if (p.grounded) lead = local(j.RightFoot).z < local(j.LeftFoot).z ? 1 : -1;
    if (!p.grounded && !boat && !swim && !climb) {
      const hang = rise * Math.sin(Math.PI * clamp((4.08 - p.vy) / 8.16, 0, 1));
      const run = clamp(step / 4.5, 0, 1);
      for (const side of ['Left', 'Right']) {
        const s = side === 'Right' ? 1 : -1;
        const front = s === lead;
        const upper = j[side + 'UpLeg'],
          lower = j[side + 'Leg'],
          foot = j[side + 'Foot'];
        point(
          upper,
          lower,
          v(s * 0.12, -0.78 + (front ? 0.59 : 0.12) * run, -0.61 + (front ? -0.4 : 0.89) * run),
          hang * (0.56 + 0.43 * run),
        );
        point(
          lower,
          foot,
          v(s * 0.12, -0.83, front ? 0.43 + 0.13 * run : 0.57 + 0.87 * run),
          hang * (0.56 + 0.44 * run),
        );
        if (held === 'fists' && !fight.swing)
          arm(
            side,
            v(s * 0.33, 1.27 + (front ? -0.22 : 0.22) * run, -0.37 + (front ? 0.73 : -0.11) * run),
            hang * 0.85,
          );
      }
    }
    const leadAngle = delta(heading - target);
    if (running && Math.abs(leadAngle) > 0.04)
      lookAt(leadAngle, p.pitch, 0.65 * T.MathUtils.smoothstep(Math.abs(leadAngle), 0.04, 0.55));
    j.Head.rotateX(-clamp(p.pitch, -0.66, 0.61) * 0.53);
    j.Spine2.rotateX(-p.pitch * aim * 0.5);
    if (!boat && !swim && !climb && !gun) transfer(root, j, motion);
    guard = held === 'fists' && !boat && !swim && !climb ? Math.max(swing, guard * Math.exp(-dt * 1.58)) : 0;
    gear.visible = !boat && !swim && !climb && held !== 'fists';
    for (const name of Object.keys(weapons)) weapons[name].visible = held === name;
    flash.visible = gear.visible && gun && fight.kick > 0.53;
    flash.position.z = held === 'pistol' ? -0.225 : held === 'shotgun' ? -0.87 : -0.74;
    if (boat) {
      for (const [side, s] of [
        ['Left', -1],
        ['Right', 1],
      ]) {
        point(j[side + 'UpLeg'], j[side + 'Leg'], v(0.22 * s, -0.06, -1));
        point(j[side + 'Leg'], j[side + 'Foot'], v(0, -1, 0.15));
        arm(side, s === 1 ? v(0.31, 1.18, 0.16) : v(-0.18, 1.02, -0.32), 1);
      }
      return;
    }
    if (swim || air > 0.03) {
      swimPose(root, body, j, step, swimCycle(t, p.stepPhase), air);
      if (swim) return;
    }
    if (climb) {
      const weight = tuck;
      j.Spine.rotateX((ladder ? 0.1 : 0.42) * weight);
      for (const [side, s] of [
        ['Left', -1],
        ['Right', 1],
      ]) {
        const k = ladder ? Math.cos(phase * 4 * Math.PI) * s : s;
        point(j[side + 'UpLeg'], j[side + 'Leg'], v(0.19 * s, -0.39, -0.56 - 0.48 * k), weight);
        point(j[side + 'Leg'], j[side + 'Foot'], v(0.09 * s, -0.78, 0.64 - 0.29 * k), weight);
        arm(side, v(0.23 * s, ladder ? 1.64 - k * 0.18 : 1.16, -0.45), weight);
      }
      return;
    }
    const low = (p.duck || 0) * 0.46;
    if (low > 0.001) {
      body.position.y -= low;
      // Carry the pack forward over the planted boots in a squat.
      const turn = Q().setFromAxisAngle(v(1, 0, 0), -0.325 * p.duck);
      const ref = root.getWorldQuaternion(Q()).invert().multiply(j.Spine.parent.getWorldQuaternion(Q()));
      j.Spine.quaternion.premultiply(ref.clone().invert().multiply(turn).multiply(ref));
      lookAt(0, p.pitch, 0.76 * p.duck);
      if ((p.low || 0) < 0.5 && held === 'fists' && !guard && !fight.swing) {
        for (const s of [-1, 1]) {
          const sway = 0.077 * Math.sin(p.stepPhase) * s * clamp(step, 0, 1);
          arm(
            s < 0 ? 'Left' : 'Right',
            v(s * 0.313, 0.642, -0.37 + sway),
            0.9 * p.duck * (1 - T.MathUtils.smoothstep(p.low || 0, 0.13, 0.5)),
          );
        }
      }
    }
    if (!(p.low >= 1)) feet.place(p, dt, stride, direction, strafe);
    else feet.reset();
    if (p.low) {
      crawl(p, t, dt, gun, aim);
      guard = 0;
      strafe = 0;
      if (!gun) {
        gear.visible = false;
        return;
      }
    }
    if (fight.fishing) {
      gear.visible = false;
      arm('Right', v(0.19, 1.24 - low, -0.38), 1);
      arm('Left', v(0.025, 1.12 - low, -0.355), 1);
      return;
    }
    // Move the carried weapon with the corrected stride except when aiming.
    const gait = p.grounded ? Math.min(step / 3.4, 1) : 0;
    const freeCarry = (1 - aim) * (1 - reload) * (1 - swing) * (1 - Math.min(1, fight.kick * 5));
    const lag = 1 - Math.exp(-dt * 13);
    shoulderSway += (gait * clamp(local(j.RightFoot).z * 2.7, -1, 1) - shoulderSway) * lag;
    carry += (gait * clamp((local(j.Hips).y - 0.835) * 8, -0.58, 0.58) - carry) * lag;
    const lateral = shoulderSway * freeCarry,
      bounce = carry * freeCarry;
    if (gun) {
      const long = held !== 'pistol';
      const lift = Math.max(aim, Math.min(1, fight.kick * 5));
      const pitch = p.pitch * lift - 0.5 * (1 - lift) + fight.kick * 0.108 + 0.31 * reload - 0.59 * lower;
      const grip = v(
        0.195 + 0.078 * reload,
        1.22 + 0.218 * lift - 0.062 * reload,
        (long ? -0.221 : -0.365) + 0.061 * reload + 0.041 * fight.kick,
      );
      grip.x += 0.026 * lateral + 0.098 * lower;
      grip.z += 0.022 * lateral;
      grip.y += 0.049 * bounce + body.position.y - 0.27 * lower;
      grip.y += Math.sin(p.pitch) * lift * (long ? 0.195 : 0.355);
      if (p.low) {
        const shoulder = local(j.RightArm);
        const y = shoulder.y - 0.078 + lift * 0.029 + 0.019 * fight.kick - 0.06 * reload;
        grip.lerp(v(0.182, y, shoulder.z - (long ? 0.221 : 0.341) + 0.044 * fight.kick), p.low);
      }
      arm('Right', grip, 1, -(p.low || 0));
      gear.position.copy(local(j.RightHand)).add(v(-0.01, 0.013, -0.05));
      gear.rotation.set(
        T.MathUtils.lerp(
          pitch + 0.052 * bounce,
          clamp(p.pitch * lift + fight.kick * 0.13, -0.16, 0.56),
          p.low || 0,
        ),
        0.028 + reload * 0.46 + 0.034 * lateral,
        -reload * 0.73 - 0.058 * lateral,
        'YXZ',
      );
      const pump = fight.pump > 0 ? Math.sin((fight.pump / 0.65) * Math.PI) * 0.09 : 0;
      const left = v(-0.065, 0.006 - 0.21 * reload, long ? -0.268 + pump + 0.17 * reload : 0.063)
        .applyQuaternion(gear.quaternion)
        .add(gear.position);
      if (p.low) {
        left.x -= 0.067 * p.low;
        left.z += (long ? 0.116 : 0.015) * p.low;
        left.y += p.low * 0.13 * reload;
      }
      arm('Left', left, 1, -(p.low || 0));
    } else {
      const { side, cock, reach: extension, follow, drive, impact } = motion;
      const sight = clamp(p.pitch, -0.72, 0.65);
      if (held === 'axe') {
        // One-handed hatchet. Load at the right temple, lead with the elbow
        // and carry down across the body. The off arm balances the load.
        const right = v(
          0.318 + 0.049 * cock - 0.252 * extension - 0.325 * follow + 0.065 * lower,
          1.01 +
            body.position.y +
            0.04 * bounce +
            0.758 * cock +
            0.452 * extension +
            0.23 * sight * extension -
            0.058 * lower,
          -0.18 - 0.165 * lateral + 0.14 * cock - 0.55 * extension - 0.245 * follow + 0.031 * impact,
        );
        arm('Right', right, 1, cock);
        arm(
          'Left',
          v(
            -0.233 - 0.104 * drive,
            1.27 - low + 0.114 * cock - 0.1 * follow,
            -0.274 - 0.125 * cock + 0.143 * drive,
          ),
          swing,
        );
        const [pitch, yaw, roll] = axeAngles(motion, sight);
        gear.position.copy(local(j.RightHand)).add(v(-0.008, 0.003, -0.067));
        gear.rotation.set(pitch + 0.23 * lateral - 0.34 * lower, yaw - 0.38 * lower, roll, 'YXZ');
      } else if (guard > 0.001) {
        // Active fist travels down the centreline. The opposite hand stays
        // by the jaw until the punching arm has returned to guard.
        for (const s of [1, -1]) {
          const lead = s === side;
          const punch = lead ? extension : 0,
            load = lead ? cock : 0,
            trail = lead ? follow : 0;
          const target = v(
            s * (0.204 + 0.064 * load - 0.174 * punch - 0.082 * trail - 0.031 * (lead ? 0 : drive)),
            1.35 -
              low +
              0.1 * load +
              0.106 * punch +
              0.41 * sight * punch -
              0.086 * trail +
              0.078 * (lead ? 0 : drive),
            -0.272 + 0.092 * load - 0.509 * punch - 0.067 * trail + 0.046 * impact * (lead ? 1 : 0),
          );
          arm(s > 0 ? 'Right' : 'Left', target, guard, 0.37 * punch);
        }
      }
    }
  };
}
