import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { group, box, cyl, mesh, ball, rod, canvas, v } from './model.js';
import { surface } from './textures.js';

const sides = [-1, 1];
const graphite = 0x292c2b,
  black = 0x141718,
  grey = 0x515652,
  nickel = 0xa7a8a2,
  cream = 0xf2e2c2,
  amber = 0xd99537;
const leather = 0x615048,
  fabric = 0xb09572,
  piping = 0x826e5b;
const driverX = -0.397,
  wheelY = 1.208,
  wheelZ = -0.423,
  wheelTilt = -0.41;
function rounded(g, c, x, y, z, w, h, d, r) {
  return mesh(g, new RoundedBoxGeometry(w, h, d, 1, r), c, x, y, z);
}
function disc(g, c, x, y, z, r, h) {
  const o = cyl(g, c, x, y, z, r, h);
  o.rotation.x = Math.PI / 2;
  return o;
}

// Bake the local transforms and tint into vertex data. The interior can
// then move on its suspension without a matrix update for every dial.
function bake(g, mat) {
  g.updateWorldMatrix(true, true);
  const local = g.matrixWorld.clone().invert(),
    pieces = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    const geom = o.geometry.clone().applyMatrix4(o.matrixWorld.clone().premultiply(local));
    const pos = geom.attributes.position,
      n = pos.count;
    if (!geom.index) geom.setIndex(Array.from({ length: n }, (_, i) => i));
    const tint = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) o.material.color.toArray(tint, 3 * i);
    geom.setAttribute('color', new T.BufferAttribute(tint, 3));
    pieces.push(geom);
  });
  g.clear();
  mat.vertexColors = true;
  const result = mesh(g, mergeGeometries(pieces), mat, 0, 0, 0);
  for (const geom of pieces) geom.dispose();
  return result;
}

// Seat centre panels have a coarse herringbone weave and narrow faded
// orange threads. Mipmaps keep the cloth calm in a moving chase camera.
function upholstery() {
  const map = canvas(128, 128, (c) => {
    c.fillStyle = '#e1dcd2';
    c.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 64; j++) {
      c.fillStyle = j % 2 ? '#8e735d42' : '#ecdfbbba';
      c.fillRect(0, j * 2, 128, 1);
      for (let i = 0; i < 8; i++) {
        const d = j % 8;
        c.fillStyle = i % 4 === 1 ? '#b25c2082' : '#58564e63';
        c.fillRect(i * 16 + (i % 2 ? 7 - d : d) * 2, j * 2, 3, 2);
      }
    }
  });
  return new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.002, roughness: 0.95 });
}

function seats(cabin, cloth, pickup) {
  for (const s of sides) {
    for (const rear of pickup ? [false] : [false, true]) {
      const x = s * 0.397,
        z = rear ? 0.847 : pickup ? 0 : 0.013;
      const w = rear ? 0.67 : 0.548;
      // Steel runners under the front seats. Leave space for the console.
      for (const k of sides) {
        box(cabin, black, x + k * 0.183, 0.593, z - 0.069, 0.044, 0.069, 0.481);
        box(cabin, nickel, x + k * 0.183, 0.616, z - 0.083, 0.022, 0.024, 0.426);
      }
      rounded(cabin, leather, x, 0.656, z - 0.067, w, 0.112, 0.476, 0.044);
      rounded(cloth, fabric, x, 0.691, z - 0.095, w - 0.12, 0.061, 0.398, 0.025);
      for (const k of sides) {
        rounded(cabin, piping, x + k * (w / 2 - 0.041), 0.708, z - 0.081, 0.082, 0.067, 0.421, 0.031);
        // Lapped seams on seat and backrest.
        box(cabin, leather, x + k * 0.116, 0.723, z - 0.085, 0.004, 0.003, 0.367);
      }
      const back = group(cabin, x, 1.013, z + 0.181);
      back.rotation.x = 0.132;
      rounded(back, leather, 0, 0, 0, w, 0.655, 0.123, 0.051);
      const insert = group(cloth, x, 1.013, z + 0.181);
      insert.rotation.x = back.rotation.x;
      rounded(insert, fabric, 0, -0.005, -0.058, w - 0.119, 0.531, 0.048, 0.022);
      for (const k of sides) {
        rounded(back, piping, k * (w / 2 - 0.042), 0, -0.035, 0.089, 0.574, 0.138, 0.042);
        box(back, leather, k * 0.106, -0.005, -0.083, 0.005, 0.495, 0.004);
        cyl(back, nickel, k * 0.069, 0.367, 0, 0.011, 0.11);
        cyl(back, black, k * 0.069, 0.33, 0, 0.021, 0.021);
      }
      rounded(back, piping, 0, 0.454, 0, 0.302, 0.159, 0.122, 0.049);
      rounded(back, leather, 0, 0.456, -0.045, 0.271, 0.134, 0.064, 0.029);
      if (!rear) {
        rounded(back, piping, 0, -0.071, 0.058, 0.396, 0.234, 0.046, 0.022);
        box(back, leather, 0, 0.046, 0.081, 0.371, 0.017, 0.012);
        box(cabin, graphite, x - s * 0.278, 0.756, z + 0.014, 0.058, 0.135, 0.055).rotation.x = -0.14;
        box(cabin, 0xb13c25, x - s * 0.278, 0.822, z + 0.007, 0.043, 0.017, 0.044);
      }
      // Belt webbing stowed by the pillar.
      rod(cabin, black, [s * 0.72, 1.567, z + 0.216], [s * 0.697, 0.659, z + 0.082], 0.013);
      rounded(cabin, nickel, s * 0.711, 1.352, z + 0.186, 0.031, 0.05, 0.045, 0.012);
    }
  }
  if (pickup) return;
  rounded(cabin, leather, 0, 1.013, 1.028, 0.19, 0.621, 0.116, 0.037).rotation.x = 0.132;
  box(cabin, leather, 0, 0.664, 0.797, 0.154, 0.108, 0.431);
}

function dashboard(c, e) {
  rounded(c, graphite, 0, 1.022, -0.731, 1.57, 0.244, 0.269, 0.039);
  rounded(c, grey, 0, 1.138, -0.736, 1.56, 0.063, 0.268, 0.031);
  rounded(c, black, driverX, 1.148, -0.652, 0.469, 0.161, 0.139, 0.046);
  // Three recessed analogue gauges with individual pointers and dial marks.
  for (const [x, r, a] of [
    [-0.51, 0.046, 0.82],
    [-0.392, 0.06, -0.83],
    [-0.282, 0.034, 0.28],
  ]) {
    disc(c, nickel, x, 1.145, -0.58, r, 0.021);
    disc(c, black, x, 1.145, -0.568, r * 0.916, 0.007);
    for (let i = -5; i <= 5; i++) {
      const angle = i * 0.441;
      box(
        e,
        0xd8c99d,
        x + Math.sin(angle) * r * 0.762,
        1.145 + Math.cos(angle) * r * 0.762,
        -0.562,
        0.0028,
        i % 2 ? 0.006 : 0.009,
        0.0026,
      ).rotation.z = -angle;
    }
    rod(
      e,
      0xff7731,
      [x, 1.145, -0.56],
      [x + Math.sin(a) * r * 0.68, 1.145 + Math.cos(a) * r * 0.68, -0.56],
      0.0024,
    );
  }
  for (const x of [-0.694, -0.076, 0.076, 0.681]) {
    box(c, black, x, 1.084, -0.594, 0.128, 0.068, 0.029);
    for (let i = -2; i <= 2; i++)
      box(c, grey, x, 1.084 + i * 0.011, -0.577, 0.121, 0.005, 0.009).rotation.x = 0.21;
  }
  // Tape deck, climate knobs and a two-way radio on the transmission tunnel.
  rounded(c, graphite, 0, 0.886, -0.564, 0.313, 0.336, 0.212, 0.022).rotation.x = -0.174;
  box(c, black, 0, 0.986, -0.463, 0.279, 0.072, 0.027);
  box(e, 0xc48c39, -0.02, 0.994, -0.447, 0.106, 0.017, 0.006);
  for (let i = -3; i <= 3; i++) box(c, grey, i * 0.029, 0.968, -0.445, 0.023, 0.014, 0.014);
  for (let i = -1; i <= 1; i++) {
    disc(c, black, i * 0.084, 0.903, -0.451, 0.033, 0.033);
    box(c, cream, i * 0.084, 0.921, -0.433, 0.004, 0.018, 0.003);
  }
  box(c, black, 0.393, 1.014, -0.588, 0.381, 0.131, 0.031);
  rounded(c, grey, 0.393, 1.014, -0.573, 0.366, 0.118, 0.024, 0.011);
  box(c, graphite, 0.393, 1.045, -0.556, 0.099, 0.026, 0.022);
  rounded(c, graphite, 0, 0.66, -0.056, 0.211, 0.179, 0.855, 0.041);
  for (const [x, z, h] of [
    [0, -0.221, 0.963],
    [0.049, -0.068, 0.879],
  ]) {
    cyl(c, black, x, 0.762, z, 0.048, 0.053);
    rod(c, grey, [x, 0.751, z], [x, h, z + 0.045], 0.011);
    ball(c, black, x, h, z + 0.045, 0.031, 0.042, 0.031);
  }
  rod(c, black, [0.058, 0.746, 0.181], [0.059, 0.808, 0.022], 0.017);
  rod(c, black, [driverX, 1.075, -0.696], [driverX, wheelY, wheelZ], 0.042);
  rod(c, graphite, [driverX, 1.178, -0.502], [-0.564, 1.216, -0.47], 0.009);
  for (const x of [-0.55, -0.412, -0.254]) {
    rod(c, black, [x, 0.883, -0.681], [x, 0.638, -0.777], 0.014);
    box(c, graphite, x, 0.682, -0.736, 0.071, 0.092, 0.024).rotation.x = -0.39;
  }
  // Roof-mounted rear-view mirror and folded sun visors.
  rod(c, graphite, [0, 1.717, -0.364], [0, 1.58, -0.32], 0.015);
  const mirror = group(c, 0, 1.576, -0.32);
  mirror.rotation.set(-0.094, -0.19, 0);
  rounded(mirror, black, 0, 0, 0, 0.247, 0.077, 0.038, 0.018);
  rounded(mirror, 0xb8c2ba, 0, 0, 0.019, 0.226, 0.063, 0.011, 0.005);
  for (const s of sides) {
    rounded(c, piping, s * 0.394, 1.696, -0.254, 0.451, 0.039, 0.172, 0.018).rotation.x = 0.096;
    for (const x of [-0.182, 0.182]) box(c, grey, s * 0.394 + x, 1.705, -0.336, 0.031, 0.046, 0.036);
  }
}

function cargo(c, cloth) {
  // Raised rear shelf above the wheel tubs, with a latched field case,
  // a rolled canvas blanket and an upright fuel can.
  box(c, graphite, 0, 1.008, 1.428, 1.541, 0.067, 0.576);
  for (const x of [-0.739, 0.739]) rod(c, nickel, [x, 1.067, 1.14], [x, 1.067, 1.676], 0.016);
  rounded(c, 0x416056, -0.278, 1.164, 1.403, 0.648, 0.244, 0.396, 0.022);
  rounded(c, graphite, -0.278, 1.259, 1.403, 0.658, 0.026, 0.402, 0.011);
  for (const x of [-0.469, -0.087]) {
    box(c, amber, x, 1.168, 1.403, 0.041, 0.264, 0.406);
    box(c, nickel, x, 1.215, 1.611, 0.061, 0.066, 0.017);
  }
  cyl(cloth, 0x7b8064, -0.278, 1.385, 1.408, 0.091, 0.624).rotation.z = Math.PI / 2;
  for (const x of [-0.469, -0.087]) cyl(c, leather, x, 1.385, 1.408, 0.096, 0.031).rotation.z = Math.PI / 2;
  rounded(c, 0x8d3822, 0.359, 1.212, 1.395, 0.305, 0.337, 0.181, 0.032);
  rod(c, 0xa55235, [0.311, 1.373, 1.398], [0.311, 1.425, 1.398], 0.014);
  rod(c, 0xa55235, [0.457, 1.373, 1.398], [0.457, 1.425, 1.398], 0.014);
  rod(c, 0xa55235, [0.311, 1.425, 1.398], [0.457, 1.425, 1.398], 0.014);
  cyl(c, graphite, 0.251, 1.396, 1.399, 0.032, 0.034);
  for (const s of sides)
    rod(c, 0xab5431, [0.264, 1.216 - s * 0.108, 1.485], [0.454, 1.216 + s * 0.108, 1.485], 0.011);
}

function steering(cabin, mat) {
  const column = group(cabin, driverX, wheelY, wheelZ);
  column.rotation.x = wheelTilt;
  const wheel = group(column);
  wheel.name = 'Steering wheel';
  mesh(wheel, new T.TorusGeometry(0.187, 0.016, 8, 40), graphite, 0, 0, 0);
  for (const k of sides) {
    rounded(wheel, black, k * 0.11, 0.007, 0, 0.131, 0.043, 0.026, 0.011).rotation.z = k * 0.147;
    box(wheel, grey, k * 0.117, 0.009, 0.014, 0.056, 0.009, 0.003).rotation.z = k * 0.147;
    disc(wheel, nickel, k * 0.099, 0.008, 0.016, 0.005, 0.002);
  }
  rounded(wheel, graphite, 0, -0.108, 0, 0.047, 0.145, 0.03, 0.012);
  rounded(wheel, black, 0, 0, 0.013, 0.157, 0.081, 0.052, 0.019);
  disc(wheel, nickel, 0, 0, 0.041, 0.021, 0.006);
  disc(wheel, grey, 0, 0, 0.045, 0.016, 0.005);
  bake(wheel, mat);
  return wheel;
}

// The same skinned hero can sit or walk. Keep his root in the scene and
// solve each joint in the sprung vehicle's frame, including pitch and roll.
function driver(parent, wheel) {
  const inverse = new T.Matrix4(),
    frame = new T.Quaternion(),
    basis = new T.Quaternion(),
    change = new T.Quaternion();
  const axis = v(),
    origin = v(),
    pole = v(),
    tip = v(),
    current = v(),
    desired = v(),
    elbow = v(),
    grip = v(),
    wrist = v(),
    ankle = v(),
    heel = v();
  const local = (bone, out) => bone.getWorldPosition(out).applyMatrix4(inverse);
  function point(bone, child, dir) {
    bone.parent.getWorldQuaternion(basis).invert().multiply(frame);
    current.copy(child.position).normalize().applyQuaternion(bone.quaternion);
    desired.copy(dir).normalize().applyQuaternion(basis);
    bone.quaternion.premultiply(change.setFromUnitVectors(current, desired));
  }
  // Law of cosines with the lengths measured from the actual rig. Bend
  // elbows down and out, knees up, without stretching a forearm or shin.
  function solve(a, b, c, end) {
    local(a, origin);
    const upper = local(b, tip).distanceTo(origin);
    const lower = local(c, elbow).distanceTo(tip);
    axis.copy(end).sub(origin);
    const length = T.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + 0.0001, upper + lower - 0.0001);
    axis.normalize();
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (upper * upper - lower * lower + length * length) / (2 * length);
    elbow
      .copy(axis)
      .multiplyScalar(along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along)));
    point(a, b, elbow);
    point(b, c, tip.copy(end).sub(local(b, current)));
  }
  return (root, body, j, move, dt) => {
    parent.updateWorldMatrix(true, false);
    inverse.copy(parent.matrixWorld).invert();
    parent.getWorldQuaternion(frame);
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    root.quaternion.copy(frame);
    root.position.set(driverX, 0, 0).applyMatrix4(parent.matrixWorld);
    move(dt, 0);
    local(j.Hips, origin);
    root.position.add(tip.set(driverX, 0.778, 0.03).sub(origin).applyQuaternion(frame));
    // Look into the turn. Preserve idle breathing, blinks and posture.
    const turn = -wheel.rotation.z;
    j.Neck.quaternion.premultiply(
      change.setFromAxisAngle(
        axis.set(0, 1, 0).applyQuaternion(j.Neck.parent.getWorldQuaternion(basis).invert().multiply(frame)),
        -turn * 0.175,
      ),
    );
    for (const sign of sides) {
      const side = sign < 0 ? 'Left' : 'Right';
      ankle.set(driverX + sign * 0.138, 0.661, -0.678);
      pole.set(sign * 0.154, 1, -0.16);
      solve(j[side + 'UpLeg'], j[side + 'Leg'], j[side + 'Foot'], ankle);
      point(j[side + 'Foot'], j[sign < 0 ? 'lToes' : 'rToes'], heel.set(sign * 0.061, -0.67, -1));
      // Both palms follow fixed points on the rotating wheel. The wrist
      // sits just behind the rim, with the knuckles wrapping over it.
      wheel.localToWorld(grip.set(sign * 0.182, 0.043, 0)).applyMatrix4(inverse);
      const finger = j[side + 'HandMiddle1'];
      const reach = local(finger, tip).distanceTo(local(j[side + 'Hand'], current));
      wrist.copy(grip).addScaledVector(tip.set(sign * 0.034, -0.017, 0.087).normalize(), reach);
      pole.set(sign * 0.44, -1, 0.31);
      solve(j[side + 'Arm'], j[side + 'ForeArm'], j[side + 'Hand'], wrist);
      point(j[side + 'Hand'], finger, tip.copy(grip).sub(local(j[side + 'Hand'], current)));
    }
  };
}

// A flat webbing strip follows the shoulder and hip contours, from the
// B-pillar anchor to the buckle and back across the driver's lap.
function belt(g) {
  const strips = [
    [
      [-0.709, 1.561, 0.229],
      [-0.642, 1.42, 0.036],
      [-0.566, 1.354, -0.108],
      [-0.499, 1.263, -0.171],
      [-0.37, 1.112, -0.2],
      [-0.238, 0.951, -0.167],
      [-0.159, 0.858, -0.114],
      [-0.119, 0.82, 0.003],
    ],
    [
      [-0.119, 0.82, 0.003],
      [-0.236, 0.857, -0.141],
      [-0.394, 0.865, -0.172],
      [-0.559, 0.85, -0.133],
      [-0.666, 0.804, -0.018],
    ],
  ];
  const vertices = [],
    idx = [];
  for (const [index, path] of strips.entries()) {
    const curve = new T.CatmullRomCurve3(path.map((p) => v(...p)));
    for (let i = 0; i <= 24; i++) {
      const center = curve.getPoint(i / 24),
        tangent = curve.getTangent(i / 24);
      const edge = index ? v(0, 1, 0) : v(0.82, 0.52, 0);
      edge.addScaledVector(tangent, -edge.dot(tangent)).normalize();
      const n = vertices.length / 3;
      for (const s of sides)
        vertices.push(
          ...center
            .clone()
            .addScaledVector(edge, 0.023 * s)
            .toArray(),
        );
      if (i) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const strap = mesh(
    g,
    geo,
    new T.MeshStandardMaterial({ side: T.DoubleSide, color: 0x36342f, roughness: 0.84 }),
    0,
    0,
    0,
  );
  strap.castShadow = false;
  return strap;
}

export function truckInterior(parent, pickup = false) {
  const cabin = group(parent),
    trim = group(cabin),
    cloth = group(cabin),
    lit = group(cabin);
  cabin.name = 'Cabin interior';
  seats(trim, cloth, pickup);
  dashboard(trim, lit);
  if (!pickup) cargo(trim, cloth);
  const vinyl = surface(1, 0xffffff, 0.66, 0.064, 0.002);
  bake(trim, vinyl);
  bake(cloth, upholstery());
  const dashLights = new T.MeshStandardMaterial({ emissive: 0xffaf53, roughness: 0.45 });
  bake(lit, dashLights).castShadow = false;
  const wheel = steering(cabin, vinyl),
    strap = belt(cabin);
  function update(driving, steer, t, dt) {
    strap.visible = !!driving;
    wheel.rotation.z = -steer * 1.39;
    dashLights.emissiveIntensity = driving ? 0.68 : 0;
  }
  update.seatDriver = driver(parent, wheel);
  update(false, 0, 0, 0);
  return update;
}
