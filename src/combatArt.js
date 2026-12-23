import * as T from 'three';
import { stroke, equipMotion } from './combatMotion.js';
import { armStroke, swimCycle } from './swim.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mesh, rod, ring, cyl, box, ball, basic, group, v } from './model.js';
import { photo, surface, halo } from './textures.js';

// Freeze each rigid limb into one indexed draw with vertex colours. Keep pivots
// for the elbows and knees, including when the character switches to swimming.
function bake(root, material) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(),
    pieces = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld.clone().premultiply(inv));
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) o.material.color.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    pieces.push(g);
  });
  root.clear();
  const result = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  return mesh(root, result, material, 0, 0, 0);
}
const round = (p, m, x, y, z, w, h, d, r) => mesh(p, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z);
const black = 0x1d2222,
  slate = 0x454a4b,
  canvas = 0x626044,
  straps = 0x453e31,
  glove = 0x352e29;
const rust = 0xd64220;
function cloth() {
  const map = photo('surfaces', 1);
  return new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.87,
    map,
    bumpMap: map,
    bumpScale: 0.002,
  });
}
function raider(gun, civ = -1) {
  const root = new T.Group(),
    jacket = civ >= 0 ? [0x38688e, 0xca9841, 0x737651, 0x677798][civ % 4] : gun ? 0x656c60 : 0x766147,
    rig = cloth();
  const joint = (parent, name, x, y, z) => {
    const b = group(parent, x, y, z);
    b.name = name;
    return b;
  };
  const waist = joint(root, 'waist', 0, 0.925, 0);
  const torso = joint(waist, 'torso', 0, 0.04, 0);
  ball(torso, jacket, 0, 0.236, 0, 0.231, 0.328, 0.162);
  if (civ < 0) {
    ball(torso, black, 0, 0.309, -0.021, 0.22, 0.239, 0.159);
    box(torso, slate, 0, 0.282, -0.119, 0.336, 0.326, 0.129);
  }
  // Canvas haversack and folded groundsheet.
  round(torso, canvas, 0, 0.256, 0.173, 0.367, 0.417, 0.197, 0.046);
  round(torso, straps, 0, 0.201, 0.27, 0.252, 0.21, 0.083, 0.026);
  rod(torso, canvas, [-0.203, 0.481, 0.185], [0.203, 0.481, 0.185], 0.076);
  for (const k of [-1, 1]) {
    box(torso, straps, k * 0.135, 0.39, -0.12, 0.049, 0.315, 0.071);
    box(torso, straps, k * 0.145, 0.542, 0.182, 0.038, 0.025, 0.101);
    box(torso, 0xc6a66a, k * 0.135, 0.369, -0.16, 0.044, 0.027, 0.015);
    ball(torso, straps, k * 0.112, 0.513, 0.025, 0.048, 0.047, 0.167);
    if (civ < 0)
      for (const j of [1, 3]) {
        const x = k * j * 0.043;
        box(torso, canvas, x, 0.192, -0.198, 0.076, 0.167, 0.068);
        box(torso, straps, x, 0.227, -0.234, 0.078, 0.066, 0.021);
        ball(torso, 0xb09461, x, 0.218, -0.249, 0.009);
      }
  }
  box(torso, black, 0, 0.018, 0, 0.391, 0.081, 0.26);
  box(torso, 0x91896a, 0, 0.017, -0.135, 0.088, 0.055, 0.018);
  // Hood, amber goggles, filter cartridge, scarf and headlamp strap.
  if (civ < 0) {
    ball(torso, rust, 0, 0.514, -0.024, 0.158, 0.083, 0.155);
    ball(torso, jacket, 0, 0.653, -0.041, 0.145, 0.183, 0.159);
    ball(torso, black, 0, 0.646, -0.104, 0.118, 0.145, 0.124);
    cyl(torso, glove, 0, 0.689, -0.053, 0.15, 0.035);
    for (const k of [-1, 1]) {
      const glass = group(torso, 0.051 * k, 0.676, -0.211);
      glass.rotation.y = -k * 0.29;
      round(glass, black, 0, 0, 0, 0.113, 0.068, 0.046, 0.018);
      round(glass, 0xd68227, 0, 0, -0.018, 0.098, 0.05, 0.026, 0.013);
      box(glass, 0xfbe3aa, 0.012, 0.015, -0.032, 0.052, 0.005, 0.003);
    }
    ball(torso, slate, 0, 0.598, -0.214, 0.074, 0.057, 0.048);
    for (const x of [-0.057, 0.057]) {
      cyl(torso, black, x, 0.591, -0.248, 0.035, 0.049).rotation.x = 1.31;
      cyl(torso, 0x989380, x, 0.588, -0.269, 0.028, 0.02).rotation.x = 1.31;
    }
  } else {
    const skin = [0xbe8969, 0xc18c69, 0x9a6149, 0xbd9075][civ % 4];
    cyl(torso, skin, 0, 0.523, -0.035, 0.069, 0.126);
    ball(torso, skin, 0, 0.664, -0.057, 0.098, 0.134, 0.107);
    ball(torso, skin, 0, 0.623, -0.164, 0.018, 0.023, 0.016);
    for (const k of [-1, 1]) {
      ball(torso, skin, k * 0.098, 0.626, -0.044, 0.014, 0.023, 0.017);
      ball(torso, glove, k * 0.038, 0.652, -0.156, 0.014, 0.006, 0.007);
      rod(torso, glove, [k * 0.054, 0.669, -0.14], [k * 0.022, 0.667, -0.158], 0.005);
    }
    ball(torso, glove, 0, 0.594, -0.146, 0.024, 0.005, 0.004);
    ball(torso, slate, 0, 0.744, -0.043, 0.111, 0.089, 0.115);
    cyl(torso, slate, 0, 0.707, -0.043, 0.115, 0.047);
    ball(torso, canvas, 0, 0.519, -0.066, 0.145, 0.052, 0.132);
    box(torso, canvas, 0, 0.332, -0.161, 0.021, 0.315, 0.025);
    for (let j = 0; j < 5; j++) ball(torso, 0xb2ac97, 0, 0.22 + j * 0.052, -0.177, 0.008);
  }
  bake(torso, rig);
  for (const k of [-1, 1]) {
    const thigh = joint(waist, 'leg' + k, 0.107 * k, 0, 0);
    ball(thigh, slate, 0, -0.178, 0.013, 0.108, 0.294, 0.109);
    box(thigh, straps, k * 0.09, -0.211, 0, 0.074, 0.161, 0.135);
    box(thigh, canvas, k * 0.094, -0.17, 0, 0.079, 0.059, 0.141);
    bake(thigh, rig);
    const shin = joint(thigh, 'knee' + k, 0, -0.417, 0);
    ball(shin, slate, 0, -0.171, 0.011, 0.093, 0.235, 0.093);
    cyl(shin, black, 0, -0.024, 0, 0.095, 0.041);
    ball(shin, glove, 0, -0.018, -0.071, 0.082, 0.107, 0.044);
    cyl(shin, glove, 0, -0.334, 0.016, 0.082, 0.184);
    ball(shin, glove, 0, -0.431, -0.049, 0.088, 0.069, 0.166);
    box(shin, black, 0, -0.482, -0.05, 0.151, 0.048, 0.286);
    bake(shin, rig);
    const arm = joint(torso, 'arm' + k, k * 0.231, 0.445, 0);
    ball(arm, jacket, k * 0.024, -0.128, 0, 0.092, 0.21, 0.094);
    cyl(arm, civ >= 0 ? jacket : rust, k * 0.023, -0.118, 0, 0.096, 0.067);
    cyl(arm, straps, k * 0.023, -0.181, 0, 0.091, 0.028);
    bake(arm, rig);
    const fore = joint(arm, 'elbow' + k, k * 0.023, -0.301, 0);
    ball(fore, jacket, 0, -0.118, 0, 0.078, 0.175, 0.084);
    cyl(fore, black, 0, -0.252, 0, 0.071, 0.073);
    ball(fore, glove, 0, -0.323, 0, 0.067, 0.079, 0.067);
    if (k === 1 && civ < 0) {
      if (gun) {
        box(fore, black, 0, -0.376, -0.064, 0.066, 0.295, 0.081);
        box(fore, slate, 0, -0.317, 0.004, 0.055, 0.085, 0.159);
        box(fore, 0x91896a, 0, -0.311, -0.108, 0.033, 0.039, 0.017);
      } else {
        rod(fore, 0x80532c, [0, -0.339, 0.148], [0, -0.339, -0.574], 0.025);
        box(fore, slate, 0, -0.381, -0.487, 0.049, 0.174, 0.11);
        box(fore, 0xc7c1ad, 0, -0.466, -0.487, 0.029, 0.016, 0.116);
      }
    }
    bake(fore, rig);
    if (k === 1 && gun) joint(fore, 'muzzle', 0, -0.535, -0.064);
  }
  return root;
}
const peopleByScene = new WeakMap();
export function civilian(scene, i = 0) {
  let templates = peopleByScene.get(scene);
  if (!templates) {
    templates = [];
    peopleByScene.set(scene, templates);
  }
  const template = (templates[i % 4] ??= raider(false, i));
  const root = template.clone(),
    bones = {};
  root.traverse((o) => {
    if (o.name) bones[o.name] = o;
  });
  scene.add(root);
  return {
    root,
    animate(t, speed) {
      const angle = t * 5.6 + i * 2.1,
        walk = Math.min(1, speed / 1.4);
      bones.waist.position.y = 0.919 + 0.028 * Math.cos(2 * angle) * walk;
      bones.torso.rotation.y = 0.095 * Math.sin(angle) * walk + 0.065 * Math.sin(t + i);
      bones.torso.rotation.x = -0.065 + 0.009 * Math.cos(t * 2 + i);
      for (const k of [-1, 1]) {
        const phase = angle + (k < 0 ? Math.PI : 0),
          swing = walk * Math.sin(phase);
        bones['leg' + k].rotation.x = 0.05 + 0.413 * swing;
        bones['knee' + k].rotation.x = -0.063 - 0.6 * walk * Math.max(0, Math.cos(phase));
        bones['arm' + k].rotation.x = -0.14 - 0.315 * swing;
        bones['arm' + k].rotation.z = k * 0.129;
        bones['elbow' + k].rotation.x = 0.331;
      }
    },
  };
}
export function bandits(scene) {
  const templates = [];
  return (gun) => {
    const template = (templates[+gun] ??= raider(gun));
    const root = template.clone(),
      bones = {};
    scene.add(root);
    root.traverse((o) => {
      if (o.name) bones[o.name] = o;
    });
    const flash = gun ? halo(bones.muzzle, 0, 0, 0, 1.44, 0xffae46, 0.92) : null;
    const gleam = gun ? halo(bones.muzzle, 0, 0, 0, 0.43, 0xff6021, 0.9) : null;
    let gait = 0;
    function pose(b, t, dt, moving, swim) {
      root.position.set(b.x, b.y, b.z);
      root.rotation.y = b.yaw;
      const down = Math.min(1, b.fall * 2.05);
      root.rotation.x = down * 1.48;
      root.position.y -= down * 0.48;
      const pace = moving ? (b.alert > 0 ? 1 : 0.48) : 0;
      gait += dt * (swim ? 4.3 : 10 * pace);
      const stride = Math.sin(gait) * pace;
      const attack = Math.max(0, b.swing / 0.39);
      const lift = b.windup > 0 ? 1 : Math.max(0, attack * 0.72);
      bones.waist.position.y =
        0.925 + 0.031 * Math.cos(gait * 2) * pace + (swim ? 0.095 * Math.sin(t * 4 + b.id) : 0);
      bones.torso.rotation.set(
        -0.08 - 0.14 * pace - (swim ? 0.22 : 0) + b.stun * 0.95,
        0.091 * stride,
        0.04 * stride,
      );
      for (const k of [-1, 1]) {
        const phase = gait + (k < 0 ? Math.PI : 0),
          s = stride * k;
        const relaxed = 0.22 - 0.43 * s + (swim ? 0.77 : 0);
        bones['leg' + k].rotation.x = 0.165 + 0.54 * s;
        bones['knee' + k].rotation.x = -0.106 - 0.83 * pace * Math.max(0, Math.cos(phase));
        const arm = bones['arm' + k],
          fore = bones['elbow' + k];
        arm.rotation.z = k * (0.077 + 0.12 * pace);
        arm.rotation.y = k * (gun ? 0.28 : 0.055);
        if (gun) {
          const ready = b.alert > 0 ? 0.74 : 0;
          arm.rotation.x = relaxed + (1.397 - relaxed) * Math.max(lift, ready) + attack * 0.17;
          fore.rotation.x = 0.37 + (1 - lift) * 0.33;
        } else {
          arm.rotation.x = relaxed + (k === 1 ? (b.windup > 0 ? 1.94 : attack * 0.92) : 0.26);
          fore.rotation.x = 0.3 + (k === 1 ? 0.44 * lift : 0.17);
        }
      }
      if (gun) {
        flash.visible = b.swing > 0.314;
        gleam.visible = b.windup > 0 && b.windup < 0.49;
      }
    }
    return { root, pose, muzzle: bones.muzzle };
  };
}

// Fine twill, with irregular warp and weft. A cloth texture keeps the
// sleeve independent of the chipped paint used on the rest of the kit.
function waxedCanvas() {
  const map = photo('field', 3);
  return new T.MeshStandardMaterial({
    vertexColors: true,
    color: new T.Color().setScalar(3.8),
    map,
    bumpMap: map,
    bumpScale: 0.015,
    roughness: 0.7,
  });
}

function wristwatch(hand) {
  const w = group(hand, -0.042, 0.009, 0.115);
  w.rotation.set(0.99, -0.18, -0.26);
  cyl(w, black, 0, 0, 0, 0.039, 0.018);
  cyl(w, 0x757469, 0, 0.009, 0, 0.037, 0.012);
  cyl(w, 0x112f32, 0, 0.016, 0, 0.032, 0.004);
  ring(w, 0xaba690, 0, 0.018, 0, 0.033, 0.002).rotation.x = Math.PI / 2;
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    box(
      w,
      j % 6 === 0 ? 0xffae3a : 0xc2dbcb,
      0.027 * Math.sin(a),
      0.019,
      0.027 * Math.cos(a),
      j % 2 ? 0.001 : 0.0021,
      0.001,
      j % 2 ? 0.002 : 0.005,
    ).rotation.y = a;
  }
  rod(w, 0xeffce4, [0, 0.02, 0], [0.016, 0.02, -0.012], 0.0013);
  rod(w, 0xe8f5da, [0, 0.02, 0], [-0.011, 0.02, -0.011], 0.0018);
  rod(w, 0xfc7431, [0, 0.021, 0], [0.004, 0.021, 0.024], 0.0008);
  cyl(w, 0xc3a767, 0, 0.021, 0, 0.0027, 0.003);
}

function arm(p, side, grip, clothMat, fist = false) {
  const hand = group(p, ...grip);
  const wrist = group(hand, side * 0.018, -0.009, 0.029);
  wrist.quaternion.setFromUnitVectors(v(0, 1, 0), v(side * 0.255, -0.36, 1).normalize());
  // The gathered cuff falls into heavier folds towards the elbow.
  const profile = [
    [0.041, 0],
    [0.048, 0.021],
    [0.046, 0.049],
    [0.051, 0.062],
    [0.049, 0.112],
    [0.059, 0.123],
    [0.065, 0.134],
    [0.062, 0.145],
    [0.064, 0.155],
    [0.068, 0.178],
    [0.079, 0.192],
    [0.067, 0.206],
    [0.073, 0.224],
    [0.078, 0.262],
    [0.072, 0.276],
    [0.082, 0.286],
    [0.077, 0.317],
    [0.086, 0.341],
    [0.088, 0.38],
    [0.084, 0.39],
    [0.091, 0.423],
    [0.094, 0.54],
    [0.101, 0.64],
    [0.115, 0.75],
    [0.13, 0.88],
  ];
  const geo = new T.LatheGeometry(
    profile.map((a) => new T.Vector2(...a)),
    24,
  );
  const pos = geo.attributes.position;
  for (let j = 0; j < pos.count; j++) {
    const a = Math.atan2(pos.getX(j), pos.getZ(j)),
      y = pos.getY(j);
    if (y < 0.145) continue;
    const fold = Math.sin(a * 5 + y * 19) * 0.006 + Math.sin(a * 8 - y * 63) * 0.002;
    pos.setXYZ(
      j,
      pos.getX(j) + Math.sin(a) * fold,
      y + 0.009 * Math.sin(a * 2 + y * 21),
      pos.getZ(j) + Math.cos(a) * fold,
    );
  }
  geo.computeVertexNormals();
  mesh(wrist, geo, 0x57625b, 0, 0, 0);
  for (const [r, y, h, color] of [
    [0.051, 0.034, 0.046, glove],
    [0.054, 0.063, 0.011, black],
    [0.054, 0.088, 0.038, 0x292822],
    [0.055, 0.104, 0.006, 0xa16c43],
    [0.063, 0.126, 0.017, 0x273233],
    [0.066, 0.14, 0.006, 0xb57031],
    [0.067, 0.147, 0.005, 0x373b34],
  ]) {
    cyl(wrist, color, 0, y, 0, r, h);
  }
  if (side < 0) wristwatch(hand);
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    rod(
      wrist,
      0xc59661,
      [0.054 * Math.cos(a), 0.071, 0.054 * Math.sin(a)],
      [0.054 * Math.cos(a + 0.115), 0.071, 0.054 * Math.sin(a + 0.115)],
      0.0008,
    );
  }
  if (fist === 'paddle') {
    round(hand, glove, side * 0.011, 0, -0.009, 0.096, 0.052, 0.109, 0.022);
    round(hand, slate, side * 0.012, 0.021, -0.009, 0.071, 0.017, 0.06, 0.008);
    for (let f = 0; f < 4; f++) {
      const x = (f - 1) * side * 0.023,
        z = -[0.125, 0.131, 0.122, 0.101][f];
      rod(hand, glove, [x, 0, -0.035], [x, -0.004, -0.079], 0.012);
      ball(hand, slate, x, 0.013, -0.051, 0.011, 0.012, 0.016);
      rod(hand, glove, [x, -0.004, -0.079], [x * 1.08, -0.017, z], 0.011);
      ball(hand, glove, x * 1.08, -0.017, z, 0.011, 0.011, 0.013);
      rod(hand, black, [x, -0.005, -0.073], [x, -0.006, -0.079], 0.0125);
    }
    rod(hand, glove, [-0.021 * side, -0.011, 0.015], [-0.058 * side, -0.023, -0.059], 0.017);
    ball(hand, glove, -0.058 * side, -0.023, -0.059, 0.017, 0.016, 0.018);
    bake(hand, clothMat);
    return hand;
  }
  round(hand, glove, 0.014 * side, 0, 0.025, 0.085, 0.095, 0.078, 0.026);
  round(hand, slate, 0.039 * side, 0.003, 0.039, 0.043, 0.069, 0.059, 0.014);
  for (let i = 0; i < 4; i++) {
    const y = 0.037 - i * 0.023,
      x = side * (0.045 - i * 0.002);
    const length = i === 0 && !fist ? 0.06 : 0.016;
    rod(hand, glove, [x, y, 0.018], [x * 0.85, y, -0.021 - length], 0.013);
    ball(hand, 0x534c3c, x, y, 0.014, 0.015, 0.012, 0.018);
    if (length < 0.02) rod(hand, glove, [x * 0.86, y, -0.038], [-x * 0.7, y, -0.031], 0.013);
  }
  rod(hand, 0x52483b, [-side * 0.014, 0.012, 0.042], [-side * 0.031, 0.043, -0.019], 0.017);
  // Reinforced knuckles, welt strips, seams and a thumb stitched back
  // into the palm. All details are baked into the same draw as the sleeve.
  for (let j = 0; j < 4; j++) {
    const y = 0.035 - j * 0.023;
    ball(hand, 0x463932, side * 0.047, y, 0.028, 0.018, 0.012, 0.025);
    rod(hand, black, [side * 0.057, y, 0.013], [side * 0.06, y, 0.035], 0.0071);
    ball(hand, glove, side * 0.039, y, -0.036, 0.014, 0.012, 0.013);
    for (let k = 0; k < 4; k++)
      box(hand, 0xa58a6c, side * 0.054, y + 0.007, -0.021 + k * 0.008, 0.001, 0.001, 0.005);
  }
  ball(hand, glove, -side * 0.02, 0.029, 0.037, 0.023, 0.019, 0.031);
  ball(hand, 0x584638, -side * 0.031, 0.043, -0.015, 0.016, 0.016, 0.023);
  for (let j = 0; j < 10; j++)
    box(hand, 0x9c8368, side * 0.042, 0.047, 0.001 + 0.005 * j, 0.0012, 0.002, 0.0034);
  bake(hand, clothMat);
  return hand;
}
// Stamped inventory numbers and chipped enamel at the edges are a single
// unlit transfer with per-vertex tone, avoiding a stack of tiny texture maps.
function stamp(parent, x, y, z, number) {
  const transfer = group(parent, x, y, z);
  const digits = [119, 36, 93, 109, 46, 107, 123, 37, 127, 111];
  const ink = 0xbbb59c;
  for (let i = 0; i < number.length; i++) {
    const mask = digits[Number(number[i])];
    const center = (i - (number.length - 1) * 0.5) * 0.0092;
    for (let j = 0; j < 7; j++) {
      if (!(mask & (1 << j))) continue;
      const horizontal = j % 3 === 0;
      const u = horizontal ? 0 : j % 3 === 1 ? -0.00286 : 0.00286;
      const h = horizontal ? 0.0054 - 0.0018 * j : j <= 2 ? 0.0027 : -0.0027;
      box(
        transfer,
        ink,
        0,
        h,
        center + u,
        0.0005,
        horizontal ? 0.00094 : 0.0048,
        horizontal ? 0.0059 : 0.00094,
      );
    }
  }
  for (let i = 0; i < 9; i++) {
    const t = Math.sin(i * 7.331);
    box(
      transfer,
      i % 3 ? 0xb7b6ac : 0x777c75,
      0,
      0.0117 + t * 0.0013,
      0.052 * Math.sin(i * 2.82),
      0.00038,
      0.00028,
      0.003 + 0.005 * (t + 1),
    ).rotation.x = 0.21 * t;
  }
  bake(transfer, new T.MeshBasicMaterial({ vertexColors: true }));
}
// Freeze static decoration per finish; moving components keep separate pivots.
function joinFinish(root, exclude) {
  const groups = new Map();
  for (const o of root.children) {
    if (!o.isMesh || o === exclude) continue;
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(o);
  }
  for (const [material, parts] of groups) {
    if (parts.length < 2) continue;
    const geo = parts.map((part) => {
      part.updateMatrix();
      const g = part.geometry.clone().applyMatrix4(part.matrix);
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      return g;
    });
    mesh(root, mergeGeometries(geo), material, 0, 0, 0);
    for (const g of geo) g.dispose();
    for (const o of parts) o.removeFromParent();
  }
}
export function hatchet(p, metal, wood, grip, steel) {
  const h = group(p);
  h.rotation.x = -0.29;
  h.rotation.z = -0.16;
  h.rotation.y = 0.142;
  for (let j = 0; j < 4; j++) cyl(h, j % 2 ? steel : grip, 0, 0.196 + j * 0.006, 0.003, 0.024, 0.004);
  stamp(h, -0.0179, 0.266, -0.08, '047');
  rod(h, steel, [0, 0.298, 0.03], [0, 0.297, -0.006], 0.003);
  for (let k of [-1, 1]) {
    const cord = group(h, k * 0.024, 0.238, 0.012);
    ring(cord, steel, 0, 0, 0, 0.006, 0.002).rotation.y = Math.PI / 2;
  }
  rod(h, wood, [0, -0.209, 0.023], [0, 0.284, 0], 0.022);
  rod(h, grip, [0, -0.21, 0.023], [0, 0.078, 0.009], 0.0236);
  for (let j = 0; j < 12; j++)
    cyl(h, j % 4 ? black : 0x8c6842, 0, 0.081 - j * 0.008, 0.009 + j * 0.0004, 0.024, 0.004);
  const plate = (points, m, d) => {
    const outline = new T.Shape(points.map(([z, y]) => new T.Vector2(-z, y)));
    const g = new T.ExtrudeGeometry(outline, {
      depth: d,
      bevelThickness: 0.002,
      bevelSize: 0.0015,
      bevelSegments: 2,
    });
    g.rotateY(Math.PI * 0.5);
    mesh(h, g, m, -d * 0.5, 0, 0);
  };
  plate(
    [
      [-0.168, 0.165],
      [-0.176, 0.231],
      [-0.169, 0.298],
      [-0.012, 0.288],
      [0.057, 0.294],
      [0.07, 0.236],
      [-0.043, 0.224],
      [-0.093, 0.217],
    ],
    metal,
    0.031,
  );
  plate(
    [
      [-0.167, 0.165],
      [-0.176, 0.231],
      [-0.169, 0.298],
      [-0.19, 0.309],
      [-0.197, 0.242],
      [-0.191, 0.162],
    ],
    steel,
    0.011,
  );
  round(h, metal, 0, 0.257, 0.027, 0.056, 0.067, 0.072, 0.009);
  for (const k of [-1, 1]) {
    rod(h, steel, [k * 0.018, 0.255, -0.014], [k * 0.024, 0.255, -0.014], 0.01);
    box(h, 0xf7c565, k * 0.018, 0.249, -0.077, 0.002, 0.025, 0.036);
    box(h, 0x342720, k * 0.019, 0.248, -0.077, 0.001, 0.005, 0.032);
  }
}
export function pistol(p, m, wood, grip, steel) {
  const slide = group(p);
  round(slide, m, 0, 0.088, -0.067, 0.043, 0.048, 0.244, 0.006);
  for (const k of [-1, 1]) {
    box(slide, black, k * 0.012, 0.116, 0.032, 0.009, 0.013, 0.022);
    ball(slide, basic(0xf1cf96), k * 0.012, 0.116, 0.044, 0.0031);
    for (let i = 0; i < 9; i++)
      box(slide, black, k * 0.021, 0.089, 0.037 - i * 0.005, 0.003, 0.029, 0.0025).rotation.x = -0.24;
  }
  stamp(slide, -0.0217, 0.089, -0.089, '03472');
  for (let side of [-1, 1]) {
    box(slide, steel, side * 0.018, 0.111, -0.072, 0.0011, 0.0011, 0.188);
    rod(slide, steel, [side * 0.019, 0.086, 0.016], [side * 0.023, 0.086, 0.016], 0.0035);
  }
  round(slide, grip, 0, 0.112, -0.049, 0.018, 0.003, 0.059, 0.001);
  round(slide, steel, 0, 0.113, -0.053, 0.013, 0.003, 0.042, 0.001);
  for (let j = 0; j < 6; j++) box(slide, slate, 0, 0.113, -0.089 - j * 0.01, 0.015, 0.002, 0.003);
  round(slide, black, 0, 0.091, 0.054, 0.032, 0.034, 0.011, 0.003);
  rod(slide, steel, [0, 0.092, 0.057], [0, 0.092, 0.063], 0.0055);
  box(slide, black, 0, 0.092, 0.063, 0.001, 0.009, 0.001).rotation.z = 0.38;
  for (let j = 0; j < 5; j++) box(slide, slate, 0, 0.078 + j * 0.002, 0.0597, 0.019, 0.0007, 0.00091);
  box(slide, black, 0, 0.117, -0.165, 0.006, 0.015, 0.019);
  ball(slide, basic(0xff963a), 0, 0.119, -0.155, 0.003);
  round(p, m, 0, 0.053, -0.066, 0.041, 0.029, 0.197, 0.004);
  rod(p, black, [0, 0.086, -0.173], [0, 0.086, -0.203], 0.014);
  round(p, wood, 0, -0.003, 0, 0.045, 0.149, 0.073, 0.008).rotation.x = -0.17;
  box(p, grip, 0, -0.076, 0.013, 0.047, 0.012, 0.078);
  return slide;
}
export function rifle(p, m, wood, grip, steel) {
  const slide = group(p);
  round(p, m, 0, 0.066, -0.096, 0.066, 0.092, 0.325, 0.014);
  round(p, wood, 0, 0.061, -0.337, 0.068, 0.073, 0.182, 0.012);
  round(p, wood, 0, 0.026, 0.135, 0.062, 0.115, 0.181, 0.017);
  round(p, grip, 0, -0.037, -0.124, 0.052, 0.16, 0.077, 0.007).rotation.x = 0.2;
  for (let i = 0; i < 8; i++) {
    box(p, black, 0, 0.09, -0.285 - i * 0.017, 0.075, 0.024, 0.008);
    box(p, m, 0, 0.118, -0.011 - i * 0.016, 0.076, 0.011, 0.008);
  }
  rod(p, steel, [0, 0.078, -0.38], [0, 0.078, -0.696], 0.016);
  rod(p, black, [0, 0.078, -0.596], [0, 0.078, -0.701], 0.021);
  for (let k of [-1, 1]) {
    box(p, black, k * 0.026, 0.145, -0.072, 0.009, 0.062, 0.02);
    box(p, steel, k * 0.02, 0.15, -0.504, 0.009, 0.036, 0.017);
    box(p, slate, k * 0.033, 0.064, -0.099, 0.005, 0.023, 0.22);
    for (let z of [0.027, -0.034, -0.172]) rod(p, steel, [0, 0.065, z], [k * 0.037, 0.065, z], 0.006);
  }
  stamp(p, -0.0361, 0.063, -0.097, '71205');
  box(p, steel, -0.034, 0.092, -0.096, 0.001, 0.0015, 0.197);
  round(p, grip, 0, 0.118, 0.018, 0.054, 0.012, 0.042, 0.004);
  box(p, 0x982511, 0, 0.126, 0.014, 0.012, 0.005, 0.014);
  for (let k of [-1, 1]) rod(p, steel, [k * 0.025, 0.145, -0.057], [k * 0.025, 0.145, -0.061], 0.005);
  rod(slide, steel, [0, 0.084, -0.09], [0.08, 0.084, -0.09], 0.008);
  cyl(slide, grip, 0.077, 0.084, -0.09, 0.013, 0.036);
  ring(p, m, 0, 0.163, -0.072, 0.033, 0.007);
  ring(p, black, 0, 0.163, -0.504, 0.024, 0.004);
  box(p, black, 0, 0.13, -0.504, 0.009, 0.085, 0.008);
  ball(p, basic(0xff7629), 0, 0.166, -0.504, 0.0048);
  return slide;
}
export function shotgun(p, m, wood, grip, steel) {
  const slide = group(p);
  round(p, m, 0, 0.063, -0.092, 0.068, 0.091, 0.241, 0.018);
  round(p, wood, 0, 0.011, 0.085, 0.063, 0.083, 0.214, 0.02).rotation.x = 0.19;
  rod(p, m, [0, 0.091, -0.188], [0, 0.091, -0.84], 0.022);
  rod(p, steel, [0, 0.041, -0.21], [0, 0.041, -0.686], 0.018);
  rod(p, grip, [0, 0.041, -0.62], [0, 0.041, -0.706], 0.023);
  box(p, steel, 0, 0.067, -0.64, 0.041, 0.069, 0.027);
  ring(p, m, 0, 0.091, -0.838, 0.023, 0.004);
  box(p, black, 0, 0.111, -0.53, 0.013, 0.005, 0.59);
  ball(p, basic(0xff752e), 0, 0.12, -0.809, 0.006);
  for (let k of [-1, 1]) {
    box(p, grip, k * 0.014, 0.115, -0.012, 0.01, 0.019, 0.023);
    ball(p, steel, k * 0.031, 0.073, -0.044, 0.006);
  }
  // Ribbed walnut pump, stamped bolt, brass-tipped shells in a side carrier.
  round(slide, wood, 0, 0.038, -0.432, 0.079, 0.086, 0.202, 0.021);
  for (let j = 0; j < 11; j++) box(slide, grip, 0, 0.031, -0.346 - j * 0.017, 0.081, 0.044, 0.005);
  round(p, black, 0.033, 0.079, -0.112, 0.006, 0.038, 0.129, 0.002);
  round(slide, steel, 0.037, 0.076, -0.116, 0.006, 0.029, 0.105, 0.002);
  stamp(p, -0.0346, 0.085, -0.102, '6925');
  box(p, steel, -0.026, 0.105, -0.093, 0.001, 0.001, 0.182);
  const brass = new T.MeshStandardMaterial({ color: 0xe7b351, metalness: 0.72, roughness: 0.31 });
  for (let j = 0; j < 4; j++) {
    const z = -0.047 - j * 0.034;
    cyl(p, 0x992d20, -0.048, 0.049, z, 0.015, 0.075);
    cyl(p, brass, -0.048, 0.088, z, 0.016, 0.015);
    cyl(p, grip, -0.048, 0.096, z, 0.005, 0.0014);
    cyl(p, steel, -0.048, 0.097, z, 0.0036, 0.0015);
    cyl(p, black, -0.048, 0.047, z, 0.018, 0.027);
  }
  return slide;
}

export function hands(camera) {
  camera.layers.enable(4);
  const root = group(camera),
    pivot = group(root),
    models = {};
  // A smaller camera-space rig keeps the barrel inside the player's collision
  // capsule. Layer four excludes hands from planar reflections and shadows.
  root.scale.setScalar(0.345);
  const rig = waxedCanvas(),
    metal = surface(2, 0xc3cdd2, 0.385, 0.71, 0.002),
    wood = surface(3, 0xe0ac6d, 0.61, 0.03, 0.003),
    grip = surface(2, 0x65696c, 0.64, 0.05, 0.002),
    steel = new T.MeshStandardMaterial({ color: 0xb0b7b8, metalness: 0.74, roughness: 0.34 });
  for (const name of ['pistol', 'rifle', 'shotgun', 'axe', 'fists']) {
    const g = group(pivot);
    const buck = name === 'shotgun',
      rifleMode = name === 'rifle' || buck,
      gun = rifleMode || name === 'pistol';
    const slide = buck
      ? shotgun(g, metal, wood, grip, steel)
      : rifleMode
        ? rifle(g, metal, wood, grip, steel)
        : gun
          ? pistol(g, metal, wood, grip, steel)
          : null;
    if (name === 'axe') hatchet(g, surface(0, 0xbe6351, 0.48, 0.41, 0.004), wood, grip, steel);
    if (slide) joinFinish(slide);
    if (name === 'axe') joinFinish(g.children[0]);
    joinFinish(g, slide);
    const r = arm(g, 1, [0, 0, 0], rig, !gun);
    if (name === 'axe') r.rotation.x = -0.29;
    const l = arm(
      g,
      -1,
      buck
        ? [-0.024, 0.004, -0.421]
        : rifleMode
          ? [-0.024, 0.006, -0.307]
          : gun
            ? [-0.046, -0.009, 0.008]
            : [-0.429, 0.012, -0.115],
      rig,
      true,
    );
    if (rifleMode) l.rotation.y = -0.38;
    if (!gun) {
      l.rotation.y = 0.26;
      l.rotation.x = 0.15;
      l.rotation.z = 0.36;
    }
    if (name === 'pistol') l.rotation.y = -0.24;
    const flash = gun
      ? halo(g, 0, 0.089, buck ? -0.88 : rifleMode ? -0.74 : -0.249, buck ? 0.51 : 0.38, 0xffa142, 1)
      : null;
    // Keep the handle at the moving palm, independent of the guarding arm.
    const axe = name === 'axe' ? g.children[0] : null;
    if (axe) axe.name = 'hatchet';
    r.name = 'rightGrip';
    l.name = 'leftGrip';
    g.name = name;
    models[name] = { g, l, r, slide, flash, axe };
  }
  const strokes = group(root);
  const blades = [-1, 1].map((side) => arm(strokes, side, [0, 0, 0], rig, 'paddle'));
  root.traverse((o) => {
    o.layers.set(4);
    o.castShadow = false;
  });
  let gait = 0,
    guard = 0;
  const equip = equipMotion();
  function animate(p, t, dt, move, kick, swing, ads, reload, pump, hand = 1, impact = 0) {
    root.visible = !p.driving;
    if (!root.visible) return;
    pivot.visible = !p.swimming && !p.transition;
    strokes.visible = p.swimming && !p.transition;
    if (!pivot.visible) {
      guard = 0;
      if (strokes.visible) {
        const cycle = swimCycle(t, p.stepPhase);
        for (let i = 0; i < 2; i++) {
          const side = i ? 1 : -1,
            arm = blades[i];
          const { hand, palm } = armStroke(cycle, side, p.speed);
          arm.position.set(0.17 * side + 0.73 * hand.x, -0.191 + hand.y * 0.77, -0.185 + hand.z);
          arm.rotation.set(palm.y * 0.48, -palm.x * 0.42, -side * 0.17);
        }
      }
      return;
    }
    const { held: name, lower: raise } = equip(
      p.weapon || 'fists',
      dt,
      !!swing || kick > 0.06 || ads > 0.18 || !!reload,
    );
    gait += dt * Math.min(move, 6) * 2.1;
    for (const id in models) models[id].g.visible = name === id;
    const { l, r, slide, flash, axe } = models[name];
    const bob = Math.min(1, move * 0.23) * (1 - ads);
    const lag = Math.sin(gait - 0.75) * bob;
    const breath = 0.007 * Math.cos(t * 2.7);
    if (!slide) {
      const m = stroke(!!axe, swing, hand, impact);
      const { side, cock, reach, follow, drive } = m;
      guard = axe ? 0 : Math.max(m.guard, guard * Math.exp(-dt * 1.58));
      const foot = 0.023 * Math.sin(gait * 2) * bob * (1 - m.guard);
      pivot.position.set(0.013 * lag, foot - breath - 0.233 * raise, 0);
      pivot.rotation.set(-0.31 * raise, 0.015 * lag, -0.031 * m.turn);
      if (axe) {
        // Move only the active wrist, not the camera-space pair of arms.
        // The edge crosses the centre reticle on contact with a short kick.
        r.position.set(
          0.245 + 0.076 * cock - 0.207 * reach - 0.328 * follow,
          -0.202 + 0.334 * cock + 0.109 * reach - 0.097 * follow,
          -0.509 + 0.162 * cock - 0.178 * reach + 0.029 * impact,
        );
        r.rotation.set(
          -0.145 + 0.53 * cock - 0.12 * follow,
          0.026 + 0.19 * reach + 0.33 * follow,
          -0.16 - 0.22 * cock + 0.38 * follow,
        );
        axe.position.copy(r.position);
        axe.rotation.set(
          -0.29 + 1.18 * cock - 0.445 * reach - 1.34 * follow + 0.076 * impact,
          0.165 - 0.42 * cock + 0.063 * reach + 0.51 * follow,
          -0.19 - 0.34 * cock + 0.145 * reach + 0.26 * follow,
          'YXZ',
        );
        l.position.set(
          -0.255 - 0.042 * cock - 0.096 * drive,
          -0.284 + 0.131 * cock + 0.045 * drive,
          -0.493 + 0.091 * drive,
        );
        l.rotation.set(0.14 + 0.08 * cock, -0.109 - 0.19 * drive, 0.38 + 0.14 * drive);
      } else {
        for (const s of [-1, 1]) {
          const fist = s === 1 ? r : l;
          const lead = s === side;
          const strike = lead ? reach : 0,
            load = lead ? cock : 0,
            cover = lead ? 0 : drive;
          fist.position.set(
            s * (0.228 + 0.061 * load - 0.203 * strike - 0.043 * cover - 0.045 * (lead ? follow : 0)),
            -0.318 + 0.143 * guard + 0.04 * load + 0.133 * strike + 0.048 * cover + 0.019 * s * lag,
            -0.478 + 0.117 * load - 0.325 * strike + 0.039 * cover + 0.041 * (lead ? impact : 0),
          );
          fist.rotation.set(
            0.16 + 0.152 * load - 0.102 * strike,
            s * (0.057 + 0.11 * strike),
            -s * (0.34 + 0.57 * strike - 0.083 * cover),
          );
        }
      }
      return;
    }
    guard = 0;
    const buck = name === 'shotgun',
      rifleMode = name === 'rifle' || buck,
      x = rifleMode ? 0.21 : 0.206;
    const load = Math.sin(reload * Math.PI);
    const rest = 0.165;
    pivot.position.set(
      x * (1 - ads) + 0.017 * Math.cos(gait) * bob,
      -rest -
        breath * (1 - ads) +
        (rest - (buck ? 0.121 : rifleMode ? 0.163 : 0.117)) * ads +
        0.012 * Math.sin(2 * gait) * bob -
        0.28 * raise -
        0.139 * load,
      (rifleMode ? -0.409 : -0.49) + kick * 0.047 + 0.071 * load,
    );
    pivot.rotation.set(
      kick * (buck ? 0.276 : 0.148) - 0.45 * raise + 0.33 * load,
      0.196 * (1 - ads) + 0.018 * lag,
      -0.088 * (1 - ads) - 0.91 * load + 0.028 * lag,
    );
    if (slide) {
      flash.visible = kick > 0.58;
      const rack = Math.sin(Math.PI * T.MathUtils.clamp((0.47 - pump) / 0.359, 0, 1)) ** 2;
      slide.position.z = buck ? 0.108 * rack : kick * 0.053;
      if (buck) l.position.z = -0.421 + slide.position.z + 0.238 * load;
      else if (rifleMode) l.position.z = -0.307 + 0.158 * load;
      l.rotation.z = -0.47 * load;
      l.position.x = (rifleMode ? -0.024 : -0.046) - 0.07 * load;
      l.position.y = (rifleMode ? 0.006 : -0.009) - load * 0.22;
    }
  }
  return { root, animate };
}
