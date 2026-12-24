import * as T from 'three';
import { v, group, TAU } from './model.js';
import { clamp } from './route.js';

const { sin, cos, PI } = Math;
const { smoothstep, lerp } = T.MathUtils;
const skins = new Map();
const legs = [
  { front: true, a: 0.3, b: 0.298, c: 0.3, z: -0.435 },
  { front: false, a: 0.341, b: 0.343, c: 0.3, z: 0.442 },
];

// One indexed, weighted skin per animal. The bone hierarchy and morphometrics
// are shared by the rest pose, hoof solver and the combat collision volumes.
function skeleton(root) {
  const bones = [];
  function joint(parent, x, y, z) {
    const bone = new T.Bone();
    bone.position.set(x, y, z);
    parent.add(bone);
    bone.index = bones.length;
    bones.push(bone);
    return bone;
  }
  const back = joint(root, 0, 1.032, 0),
    neck = joint(back, 0, 0.096, -0.443),
    head = joint(neck, 0, 0.57, -0.345),
    tail = joint(back, 0, 0.104, 0.645),
    ears = [],
    feet = [];
  for (const s of [-1, 1]) {
    ears.push(joint(head, 0.073 * s, 0.075, 0.053));
    for (const shape of legs) {
      const { z, a, b, c } = shape;
      const thigh = joint(back, s * 0.118, -0.091, z),
        shin = joint(thigh, 0, -a, 0),
        cannon = joint(shin, 0, -b, 0),
        hoof = joint(cannon, 0, -c, 0);
      feet.push({ ...shape, s, thigh, shin, cannon, hoof });
    }
  }
  root.updateMatrixWorld();
  return { bones, back, neck, head, tail, feet, ears };
}

function sculpt({ back, neck, head, tail, feet, ears }, stag) {
  const xyz = [],
    tint = [],
    indices = [],
    joints = [],
    weights = [],
    uv = [];
  const coat = stag ? 0xa56942 : 0xb7794d,
    dark = stag ? 0x64402e : 0x885133,
    pale = 0xe7d1ae,
    buff = 0xc49368,
    hoofColor = 0x31261e;
  // Sweep elliptical sections along each centreline. A section can blend
  // across two joints at the shoulder, hock or pastern to keep the skin shut.
  function sweep(bone, rows, count, shade) {
    const origin = v().setFromMatrixPosition(bone.matrixWorld);
    const centers = rows.map(([x, y, z]) => v(x, y, z));
    rows.forEach(([, , , w, h, color, other = bone, mix = 0], i) => {
      const axis = centers[Math.min(i + 1, rows.length - 1)]
        .clone()
        .sub(centers[Math.max(0, i - 1)])
        .normalize();
      const right = v(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
      const up = v().crossVectors(axis, right);
      const base = xyz.length / 3;
      for (let j = 0; j < count; j++) {
        const a = (j * TAU) / count;
        const local = right
          .clone()
          .multiplyScalar(w * cos(a))
          .addScaledVector(up, h * sin(a));
        const point = local.clone().add(centers[i]).add(origin);
        xyz.push(point.x, point.y, point.z);
        const c = new T.Color(color);
        shade?.(c, local, i, a);
        tint.push(c.r, c.g, c.b);
        uv.push(point.z * 2.4 + point.x, point.y * 2.4 - point.x);
        joints.push(bone.index, other.index, 0, 0);
        weights.push(1 - mix, mix, 0, 0);
        if (i) {
          const k = base + j,
            l = base + ((j + 1) % count);
          indices.push(k - count, l - count, k, l - count, l, k);
        }
      }
    });
  }
  function oval(bone, color, x, y, z, w, h, d) {
    const rings = [];
    for (let i = 0; i <= 6; i++) {
      const a = (i * PI) / 6;
      rings.push([x, y, z + d * cos(a), w * sin(a), h * sin(a), color]);
    }
    sweep(bone, rings, 10);
  }
  // The croup and withers rise above the saddle, the belly tucks in
  // ahead of the haunches and a pale rump patch wraps below the flag.
  sweep(
    back,
    [
      [0, 0, 0.698, 0, 0, pale],
      [0, 0.006, 0.655, 0.132, 0.14, pale],
      [0, -0.003, 0.576, 0.201, 0.212, buff],
      [0, -0.008, 0.445, 0.224, 0.252, coat],
      [0, -0.006, 0.298, 0.201, 0.213, coat],
      [0, -0.041, 0.132, 0.217, 0.226, coat],
      [0, -0.053, -0.052, 0.237, 0.249, coat],
      [0, -0.028, -0.269, 0.232, 0.292, coat],
      [0, -0.003, -0.405, 0.205, 0.304, coat],
      [0, -0.01, -0.535, 0.183, 0.25, dark],
      [0, 0.025, -0.642, 0.126, 0.155, dark],
      [0, 0.025, -0.69, 0, 0, dark],
    ],
    26,
    (c, d, i, a) => {
      c.lerp(new T.Color(0x523127), smoothstep(-sin(a), 0.48, 1) * 0.85);
      c.lerp(new T.Color(i < 3 ? 0xffedcf : pale), smoothstep(sin(a), 0.52, 0.94));
    },
  );
  sweep(
    neck,
    [
      [0, -0.121, 0.063, 0.11, 0.118, dark, back, 1],
      [0, 0.01, -0.009, 0.181, 0.207, dark, back, 0.65],
      [0, 0.162, -0.114, 0.164, stag ? 0.215 : 0.184, dark, back, 0.17],
      [0, 0.292, -0.204, 0.132, 0.161, dark],
      [0, 0.424, -0.292, 0.102, 0.117, dark],
      [0, 0.514, -0.325, 0.095, 0.102, coat],
      [0, 0.585, -0.343, 0.087, 0.092, coat, head, 0.62],
      [0, 0.618, -0.354, 0, 0, coat, head, 1],
    ],
    20,
    (c, d, i, a) => {
      c.lerp(new T.Color(pale), smoothstep(sin(a), 0.4, 0.96) * smoothstep(i, 2, 5));
      c.multiplyScalar(1 - 0.38 * smoothstep(-sin(a), 0.7, 1));
    },
  );
  sweep(
    head,
    [
      [0, 0, 0.128, 0, 0, dark],
      [0, 0.008, 0.079, 0.088, 0.102, dark],
      [0, 0, 0.006, 0.114, 0.135, coat],
      [0, -0.022, -0.077, 0.117, 0.131, coat],
      [0, -0.053, -0.148, 0.089, 0.107, coat],
      [0, -0.087, -0.207, 0.067, 0.079, buff],
      [0, -0.124, -0.292, 0.063, 0.069, buff],
      [0, -0.135, -0.327, 0.054, 0.054, pale],
      [0, -0.13, -0.347, 0, 0, pale],
    ],
    20,
    (c, d, i, a) => {
      c.lerp(new T.Color(pale), smoothstep(sin(a), 0.56, 0.83));
      c.lerp(new T.Color(0x593d31), smoothstep(-sin(a), 0.69, 1));
    },
  );
  oval(head, 0x221b18, 0, -0.109, -0.324, 0.057, 0.039, 0.042);
  oval(head, 0x4d3122, 0, -0.153, -0.282, 0.063, 0.008, 0.065);
  sweep(
    tail,
    [
      [0, 0, -0.04, 0.035, 0.03, coat],
      [0, -0.032, 0.034, 0.062, 0.044, dark],
      [0, -0.103, 0.088, 0.048, 0.041, pale],
      [0, -0.16, 0.11, 0, 0, pale],
    ],
    10,
    (c, d) => {
      if (d.z < 0) c.setHex(0xf4e5ca);
    },
  );
  ears.forEach((ear, i) => {
    const s = i ? 1 : -1;
    oval(head, 0x100e0c, s * 0.042, -0.103, -0.345, 0.011, 0.009, 0.015);
    oval(head, pale, s * 0.103, 0.013, -0.092, 0.02, 0.034, 0.044);
    oval(head, 0x34261b, s * 0.113, 0.006, -0.092, 0.017, 0.025, 0.037);
    oval(head, 0x160f0c, s * 0.122, 0.009, -0.094, 0.014, 0.019, 0.023);
    oval(head, 0xfff5df, s * 0.134, 0.016, -0.1, 0.003, 0.004, 0.004);
    sweep(
      ear,
      [
        [0, 0, 0, 0.03, 0.02, dark],
        [s * 0.05, 0.045, 0.009, 0.043, 0.032, coat],
        [s * 0.108, 0.102, 0.022, 0.054, 0.026, coat],
        [s * 0.16, 0.137, 0.043, 0.037, 0.017, dark],
        [s * 0.196, 0.17, 0.055, 0, 0, dark],
      ],
      12,
      (c, d) => {
        if (d.z < -0.01) c.setHex(d.z < -0.021 ? 0xb98271 : pale);
      },
    );
    if (!stag) return;
    // Brow tine and crown follow the skull even as the animal feeds.
    const tine = (...path) =>
      sweep(
        head,
        path.map(([x, y, z, r], k) => [x * s, y, z, r, r, r < 0.012 ? pale : k ? 0x93724b : 0x654b33]),
        9,
      );
    tine(
      [0.056, 0.09, 0, 0.036],
      [0.086, 0.185, 0.016, 0.033],
      [0.162, 0.289, 0.137, 0.026],
      [0.234, 0.38, 0.218, 0.022],
      [0.289, 0.482, 0.248, 0.018],
      [0.26, 0.609, 0.243, 0.011],
      [0.208, 0.704, 0.197, 0],
    );
    tine(
      [0.085, 0.183, 0.02, 0.022],
      [0.116, 0.209, -0.061, 0.016],
      [0.142, 0.272, -0.124, 0.011],
      [0.144, 0.341, -0.16, 0],
    );
    tine(
      [0.174, 0.302, 0.145, 0.019],
      [0.178, 0.395, 0.072, 0.014],
      [0.158, 0.498, 0.036, 0.009],
      [0.145, 0.577, 0.036, 0],
    );
    tine([0.265, 0.442, 0.231, 0.017], [0.321, 0.522, 0.161, 0.013], [0.331, 0.639, 0.135, 0]);
    tine([0.276, 0.525, 0.244, 0.014], [0.317, 0.572, 0.337, 0.01], [0.34, 0.63, 0.365, 0]);
  });
  for (const { front, a, b, c, thigh, shin, cannon, hoof } of feet) {
    const knee = -a,
      heel = -a - b,
      end = heel - c;
    sweep(
      thigh,
      [
        [0, 0.309, 0, 0, 0, dark, back, 1],
        [0, 0.211, 0, 0.075, front ? 0.126 : 0.157, coat, back, 0.85],
        [0, 0.059, 0, front ? 0.102 : 0.124, front ? 0.136 : 0.186, coat, back, 0.4],
        [0, -0.101, 0, front ? 0.095 : 0.109, front ? 0.112 : 0.162, coat],
        [0, knee + 0.065, 0, 0.067, front ? 0.075 : 0.092, buff],
        [0, knee, 0, 0.056, 0.071, buff, shin, 0.5],
        [0, knee - 0.089, 0, 0.05, front ? 0.053 : 0.076, buff, shin, 1],
        [0, heel + 0.061, 0, 0.028, 0.032, buff, shin, 1],
        [0, heel, 0, 0.04, 0.049, dark, shin, 1],
        [0, heel - 0.031, 0, 0.033, 0.037, dark, cannon, 1],
        [0, heel - 0.118, 0, 0.024, 0.026, buff, cannon, 1],
        [0, end + 0.065, 0, 0.022, 0.025, dark, cannon, 1],
        [0, end + 0.023, 0, 0.031, 0.036, dark, cannon, 1],
        [0, end, 0, 0.029, 0.029, dark, cannon, 1],
        [0, end - 0.048, -0.015, 0.028, 0.031, dark, hoof, 1],
      ],
      14,
    );
    for (const s of [-1, 1]) {
      sweep(
        hoof,
        [
          [0.014 * s, -0.026, -0.01, 0.016, 0.028, hoofColor],
          [0.016 * s, -0.048, -0.021, 0.022, 0.046, hoofColor],
          [0.022 * s, -0.081, -0.031, 0.021, 0.056, 0x18140f],
          [0.022 * s, -0.083, -0.031, 0, 0, 0x18140f],
        ],
        8,
      );
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Directional fine guard hairs. Mipmaps blend these away at distance.
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 1834;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 169 + (seed % 87);
    pixels[i + 3] = 255;
  }
  const map = new T.DataTexture(pixels, 128, 128);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(0.74, 1.96);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91, map });
  return { geometry, material };
}

// The planted hoof moves back exactly as far as the body travels. During
// swing it arcs forward and the pastern folds under the raised foreleg.
function placeLeg(leg, phase, stride, walk, run, back, down) {
  const { front, s, z, a, b, c, thigh, shin, cannon, hoof } = leg;
  const offset = lerp((front ? 0.25 : 0) + (s > 0 ? 0.5 : 0), (front ? 0.47 : 0) + (s > 0 ? 0.123 : 0), run);
  const u = (phase + 1 - offset) % 1;
  const stance = lerp(0.635, 0.218, run);
  const sweep = (u - stance) / (1 - stance);
  const lift = u < stance ? 0 : sin(PI * sweep) ** 2;
  const reach = (u < stance ? 0.5 - u / stance : smoothstep(sweep, 0, 1) - 0.5) * stride * stance;
  const tilt = back.rotation.x;
  const elevation = back.position.y - 0.091 * cos(tilt) - z * sin(tilt);
  const strideZ = walk * reach + (front ? 0.024 : -0.049) + z * (cos(tilt) - 1) - 0.091 * sin(tilt);
  const raised = walk * lift * (0.092 + run * (front ? 0.202 : 0.155));
  const ankle = (front ? -0.058 : 0.146) + strideZ * 1.14 - raised * (front ? 1.65 : 0.22);
  const forward = strideZ - c * sin(ankle);
  const low = elevation - 0.084 - raised - c * cos(ankle);
  // Intersect the thigh and shin circles, choosing opposite poles at a
  // foreleg elbow and a hind-leg stifle. Limit extension near toe-off.
  const d = clamp(Math.hypot(forward, low), Math.abs(a - b) + 0.001, a + b - 0.001);
  const top =
    Math.atan2(forward, low) +
    (front ? -1 : 1) * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const bottom = Math.atan2(forward - a * sin(top), low - a * cos(top));
  thigh.rotation.x = lerp(top - tilt, front ? -0.5 : 1.07, down);
  shin.rotation.x = lerp(bottom - top, front ? 1.1 : -1.85, down);
  cannon.rotation.x = lerp(ankle - bottom, front ? -1.44 : 1.21, down);
  hoof.rotation.x = lerp(-ankle - raised * 2.8, -0.54, down);
}

export function deer(scene, stag, scale = 1) {
  const root = group(scene);
  const rig = skeleton(root);
  const { back, neck, head, feet, tail, ears, bones } = rig;
  if (!skins.has(stag)) skins.set(stag, sculpt(rig, stag));
  const { geometry, material } = skins.get(stag);
  const mesh = new T.SkinnedMesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere = new T.Sphere(v(0, 1.03, -0.22), 2.17);
  root.scale.setScalar(scale);
  root.name = stag ? 'Олень' : 'Олениха';
  const volumes = [];
  function sphere(bone, y, z, radius, critical = false) {
    volumes.push({ bone, local: v(0, y, z), center: v(), radius: radius * scale, head: critical });
  }
  sphere(back, 0, 0.44, 0.235);
  sphere(back, -0.015, 0.17, 0.221);
  sphere(back, -0.042, -0.093, 0.244);
  sphere(back, -0.009, -0.36, 0.245);
  sphere(neck, 0.055, -0.068, 0.183);
  sphere(neck, 0.24, -0.165, 0.152);
  sphere(neck, 0.402, -0.269, 0.109);
  sphere(head, -0.012, -0.032, 0.131, true);
  sphere(head, -0.058, -0.157, 0.094, true);
  sphere(head, -0.119, -0.273, 0.073, true);
  for (const { thigh, shin, cannon, front } of feet) {
    sphere(thigh, -0.123, 0, front ? 0.102 : 0.135);
    sphere(thigh, -0.256, 0, 0.076);
    for (let i = 0; i < 4; i++) {
      sphere(shin, -0.038 - i * 0.079, 0, 0.053);
      sphere(cannon, -0.037 - i * 0.082, 0, 0.042);
    }
  }
  let sampled;
  function sample(frame) {
    if (frame !== undefined && sampled === frame) return volumes;
    sampled = frame;
    root.updateWorldMatrix(true, true);
    for (const part of volumes) part.center.copy(part.local).applyMatrix4(part.bone.matrixWorld);
    return volumes;
  }

  function pose(a, t, dt) {
    root.position.set(a.x, a.y, a.z);
    root.rotation.y = -a.yaw;
    const down = smoothstep(a.fall, 0, 1);
    const active = 1 - down;
    const walk = smoothstep(a.speed, 0, 0.78) * active,
      run = smoothstep(a.speed, 1.8, 6.85);
    const stride = lerp(1.08, 3.74, run);
    a.phase = (a.phase + (dt * a.speed) / (stride * scale)) % 1;
    const gait = TAU * a.phase;
    const time = t + a.id * 1.81;
    const graze = a.graze * active;
    back.position.y = lerp(
      1.032 + 0.005 * sin(time * 2.76) - graze * 0.077 + walk * (0.016 + 0.054 * run) * cos(2 * gait - 0.65),
      0.245,
      down,
    );
    back.rotation.z = down * 1.59 + 0.026 * sin(gait) * walk;
    back.rotation.x = active * (-0.143 * graze + 0.011 * walk * cos(gait) + 0.12 * run * sin(gait));
    neck.rotation.x =
      -1.965 * graze - 0.44 * run - 0.12 * run * cos(gait) + active * 0.029 * sin(time * 1.39) - 1.15 * down;
    neck.rotation.y = active * 0.074 * sin(time * 0.952) - 0.105 * down;
    head.rotation.x = 1.103 * graze + run * 0.31 + active * 0.043 * cos(time * 2.7) - 0.16 * down;
    head.rotation.y = active * (0.22 * sin(time * 0.75) + 0.078 * sin(time * 2.27)) * (1 - run);
    head.rotation.z = active * 0.035 * sin(time * 1.72) - 0.16 * down;
    tail.rotation.x = -1.46 * run + active * 0.051 * sin(time * 3.9);
    tail.rotation.y = active * 0.51 * sin(time * 12) * Math.max(0, sin(time * 2.33)) ** 5;
    ears.forEach((ear, i) => {
      ear.rotation.y = (i ? 1 : -1) * (active * 0.275 * sin(2.4 * time + i) - 0.67 * run);
      ear.rotation.z = (i ? 1 : -1) * active * 0.32 * Math.max(0, sin(3.91 * time + i)) ** 11;
    });
    for (const leg of feet) placeLeg(leg, a.phase, stride, walk, run, back, down);
    sampled = undefined;
  }
  return { root, sample, pose, hooves: feet.map((f) => f.hoof) };
}

// Individual hooves leave the ground at different phases. Contact patches
// shrink and fade as they rise, independently of the directional sun shadow.
export function hoofShadows(scene, bodies) {
  const plane = new T.PlaneGeometry(1, 1, 12, 12).rotateX(-Math.PI / 2);
  const pos = plane.attributes.position,
    shade = [];
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    shade.push(0.019, 0.014, 0.011, (1 - smoothstep(r, 0, 0.5)) ** 1.7);
  }
  plane.setAttribute('color', new T.Float32BufferAttribute(shade, 4));
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    opacity: 0.61,
  });
  const shadows = new T.InstancedMesh(plane, mat, bodies.length * 5);
  shadows.frustumCulled = false;
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(shadows);
  const stamp = new T.Object3D(),
    point = v();
  function print(x, y, z, w, d) {
    stamp.scale.set(w, 1, d);
    stamp.position.set(x, y + 0.013, z);
    stamp.updateMatrix();
    shadows.setMatrixAt(shadows.count++, stamp.matrix);
  }
  return (p) => {
    shadows.count = 0;
    for (const { actor: a } of bodies) {
      const range = (a.x - p.x) ** 2 + (a.z - p.z) ** 2;
      if (!a.art.root.visible || range > 36 ** 2) continue;
      stamp.rotation.y = -a.state.yaw;
      print(a.x, a.y, a.z, 1.24 + a.state.fall * 0.35, 2.07);
      if (!a.hp || range > 22 ** 2) continue;
      a.art.root.updateWorldMatrix(true, true);
      for (const hoof of a.art.hooves) {
        point.set(0, -0.078, -0.029).applyMatrix4(hoof.matrixWorld);
        const pressure = 1 - smoothstep(point.y - a.y, 0.012, 0.166);
        if (pressure > 0.03) print(point.x, a.y, point.z, 0.27 * pressure, 0.37 * pressure);
      }
    }
    shadows.visible = !!shadows.count;
    shadows.instanceMatrix.needsUpdate = true;
  };
}
