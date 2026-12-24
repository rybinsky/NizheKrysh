import * as T from 'three';
import { supportPlane } from './slope.js';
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
    jaw = joint(head, 0, -0.075, -0.086),
    eyes = [],
    ears = [],
    feet = [];
  for (const s of [-1, 1]) {
    eyes.push(joint(head, s * 0.115, 0.009, -0.094));
    ears.push(joint(head, 0.073 * s, 0.075, 0.053));
    for (const shape of legs) {
      const { z, a, b, c } = shape;
      const thigh = joint(back, s * 0.118, -0.091, z),
        shin = joint(thigh, 0, -a, 0),
        cannon = joint(shin, 0, -b, 0),
        hoof = joint(cannon, 0, -c, 0);
      thigh.rotation.order = 'ZXY';
      feet.push({ ...shape, s, thigh, shin, cannon, hoof });
    }
  }
  root.updateMatrixWorld();
  return { bones, back, neck, head, tail, feet, ears, jaw, eyes };
}

// Fine guard hairs over a mottled undercoat, baked once and shared by the
// entire herd. Coordinates follow each body part, so the nap bends with it.
let coatMaterial;
function fur() {
  if (coatMaterial) return coatMaterial;
  const size = 512;
  const height = new Float32Array(size * size);
  let seed = 65343;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x * TAU) / size,
        w = (y * TAU) / size;
      height[y * size + x] =
        0.825 + 0.052 * sin(u * 3 + 2 * cos(5 * w)) + 0.053 * sin(7 * w + cos(8 * u)) + 0.05 * random();
    }
  // Overlapping tapered strokes follow local swirls and wrap at the edge.
  for (let i = 0; i < 56000; i++) {
    const x = random() * size,
      y = random() * size;
    const slope =
      0.28 * sin((x * TAU * 4) / size) + 0.23 * sin((y * TAU * 3) / size) + (random() - 0.5) * 0.41;
    const length = 5 + random() * 20,
      contrast = (random() - 0.57) * 0.43;
    for (let j = 0; j < length; j++) {
      const k = (Math.floor(x + j) & (size - 1)) + (Math.floor(y + j * slope) & (size - 1)) * size;
      height[k] += contrast * (1 - j / length);
    }
  }
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < height.length; i++) {
    const n = clamp(height[i], 0.28, 1);
    pixels[4 * i] = 255 * n;
    pixels[4 * i + 1] = 255 * n * n;
    pixels[4 * i + 2] = 255 * n ** 2.4;
    pixels[4 * i + 3] = 255;
  }
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  map.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.91,
    map,
    bumpMap: map,
    bumpScale: 0.0027,
  });
  // Keep the wet nose and corneal highlights distinct from velvet and
  // dry fur without splitting the skinned mesh into material groups.
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute float finish; varying float sheenLevel;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    sheenLevel=finish;
    `,
      );
    sh.fragmentShader =
      'varying float sheenLevel;\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec4 coat=texture2D(map,vMapUv);
        diffuseColor.rgb*=mix(coat.rgb,vec3(.965),sheenLevel);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.17,sheenLevel);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 original=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,original,sheenLevel));
      `,
        );
  };
  coatMaterial = mat;
  return mat;
}

function sculpt({ back, neck, head, tail, feet, ears, jaw, eyes }, stag) {
  const xyz = [],
    tint = [],
    indices = [],
    joints = [],
    weights = [],
    uv = [],
    finish = [],
    seams = [];
  const coat = stag ? 0x985f3f : 0xb2764e,
    dark = stag ? 0x64402e : 0x885133,
    pale = 0xe7d1ae,
    buff = 0xc49368,
    hoofColor = 0x31261e;
  // Sweep elliptical sections along each centreline. A section can blend
  // across two joints at the shoulder, hock or pastern to keep the skin shut.
  const hoofBones = new Set(feet.map((f) => f.hoof));
  function sweep(bone, rows, count, shade, shine = 0, soft = false) {
    const origin = v().setFromMatrixPosition(bone.matrixWorld);
    const centers = rows.map(([x, y, z]) => v(x, y, z));
    // A Hermite midpoint between anatomical landmarks smooths highlights
    // over the saddle, bridge of the muzzle and the antler tines.
    if (soft) {
      for (let i = rows.length - 2; i >= 0; i--) {
        const m = rows[i],
          n = rows[i + 1],
          before = rows[Math.max(0, i - 1)],
          after = rows[Math.min(rows.length - 1, i + 3)];
        const mid = m.slice(0, 5).map((value, j) => (9 * (value + n[j]) - before[j] - after[j]) / 16);
        mid.push(new T.Color(m[5]).lerp(new T.Color(n[5]), 0.5));
        if (m[6] || n[6]) mid.push(m[6] || n[6], ((m[7] || 0) + (n[7] || 0)) * 0.5);
        rows.splice(i + 1, 0, mid);
        centers.splice(i + 1, 0, v(...mid.slice(0, 3)));
      }
    }
    const circumference = Math.max(
      1,
      Math.round((TAU * Math.max(...rows.map((r) => (r[3] + r[4]) * 0.5))) / 0.4),
    );
    let distance = 0;
    const pitch = count + 1;
    rows.forEach(([, , , w, h, color, other = bone, mix = 0], i) => {
      const axis = centers[Math.min(i + 1, rows.length - 1)]
        .clone()
        .sub(centers[Math.max(0, i - 1)])
        .normalize();
      // Ground-bearing hoof rings must be horizontal, even on the sloped toe.
      if (hoofBones.has(bone)) axis.set(0, -1, 0);
      const right = v(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
      const up = v().crossVectors(axis, right);
      const base = xyz.length / 3;
      if (i) distance += centers[i].distanceTo(centers[i - 1]);
      seams.push(base, base + count);
      for (let j = 0; j <= count; j++) {
        const a = (j * TAU) / count;
        const local = right
          .clone()
          .multiplyScalar(w * cos(a))
          .addScaledVector(up, h * sin(a));
        const point = local.clone().add(centers[i]).add(origin);
        xyz.push(point.x, point.y, point.z);
        const c = new T.Color(color);
        shade?.(c, local, soft ? i / 2 : i, a);
        if (shine < 0.2) {
          // Broad natural bands cross the shoulder blades and ribcage.
          c.multiplyScalar(
            0.968 +
              0.061 * sin(28 * point.z - 14 * point.y + sin(21 * point.x)) +
              0.039 * cos(69 * point.y + 26 * point.z),
          );
        }
        finish.push(shine);
        tint.push(c.r, c.g, c.b);
        uv.push(distance / 0.39, (j / count) * circumference);
        joints.push(bone.index, other.index, 0, 0);
        weights.push(1 - mix, mix, 0, 0);
        if (i && j < count) {
          const k = base + j,
            l = k + 1;
          indices.push(k - pitch, l - pitch, k, l - pitch, l, k);
        }
      }
    });
  }
  function oval(bone, color, x, y, z, w, h, d, shine = 0) {
    const rings = [];
    for (let i = 0; i <= 6; i++) {
      const a = (i * PI) / 6;
      rings.push([x, y, z + d * cos(a), w * sin(a), h * sin(a), color]);
    }
    sweep(bone, rings, 12, null, shine);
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
    36,
    (c, d, i, a) => {
      c.lerp(new T.Color(0x523127), smoothstep(-sin(a), 0.48, 1) * 0.85);
      c.lerp(new T.Color(i < 3 ? 0xffedcf : pale), smoothstep(sin(a), 0.52, 0.94));
      c.multiplyScalar(1 - 0.29 * smoothstep(sin(a), 0.81, 1));
      if (i < 3 && sin(a) > -0.6) c.lerp(new T.Color(0xffecd6), 0.75 * (1 - smoothstep(i, 0.8, 3)));
    },
    0,
    true,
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
      if (stag)
        c.lerp(new T.Color(0x392418), 0.74 * smoothstep(sin(a), 0.51, 0.99) * (1 - smoothstep(i, 2.5, 4.4)));
    },
    0,
    true,
  );
  sweep(
    head,
    [
      [0, 0, 0.128, 0, 0, dark],
      [0, 0.008, 0.079, 0.088, 0.102, dark],
      [0, 0, 0.006, 0.114, 0.135, coat],
      [0, -0.022, -0.077, 0.117, 0.131, coat],
      [0, -0.053, -0.148, 0.089, 0.107, coat],
      [0, -0.079, -0.207, 0.067, 0.063, buff],
      [0, -0.105, -0.292, 0.063, 0.048, buff],
      [0, -0.119, -0.327, 0.054, 0.039, pale],
      [0, -0.13, -0.347, 0, 0, pale],
    ],
    20,
    (c, d, i, a) => {
      c.lerp(new T.Color(pale), smoothstep(sin(a), 0.56, 0.83));
      c.lerp(new T.Color(0x593d31), smoothstep(-sin(a), 0.69, 1));
      if (i > 1 && i < 5) c.lerp(new T.Color(0x3f2c21), Math.exp(-22 * (sin(a) + 0.18) ** 2) * 0.66);
    },
    0,
    true,
  );
  // Rhinarium, lip seam, chin and mobile lower jaw sit under the
  // maxilla. The far end of the jaw pivots during chewing.
  oval(head, 0x251f1c, 0, -0.106, -0.324, 0.057, 0.039, 0.042, 0.76);
  oval(head, 0x402621, 0, -0.152, -0.282, 0.063, 0.008, 0.065, 0.2);
  sweep(
    jaw,
    [
      [0, 0.041, 0.04, 0, 0, coat],
      [0, -0.013, 0.018, 0.078, 0.057, coat],
      [0, -0.044, -0.057, 0.073, 0.05, buff],
      [0, -0.069, -0.136, 0.051, 0.031, pale],
      [0, -0.086, -0.201, 0.056, 0.026, pale],
      [0, -0.086, -0.233, 0.047, 0.021, pale],
      [0, -0.085, -0.252, 0, 0, 0x72544a],
    ],
    14,
    (color, d) => {
      if (d.y > 0.006) color.setHex(0x4b3027);
    },
    0,
    true,
  );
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
    const eye = eyes[i];
    oval(head, 0x0b0909, s * 0.04, -0.103, -0.345, 0.011, 0.009, 0.015, 0.73);
    oval(head, 0xd4ad81, s * 0.103, 0.013, -0.092, 0.02, 0.035, 0.046);
    oval(eye, 0x241811, 0, 0, 0, 0.015, 0.022, 0.036, 0.57);
    oval(eye, 0x61391b, s * 0.009, 0, -0.003, 0.01, 0.016, 0.018, 0.87);
    oval(eye, 0x100f0c, s * 0.014, 0, -0.003, 0.006, 0.008, 0.017, 0.97);
    oval(eye, 0xfff6df, s * 0.018, 0.007, -0.009, 0.0027, 0.003, 0.0035, 1);
    // Brow arch and pale cheek stripe frame a dark preorbital gland.
    sweep(
      head,
      [
        [0.079 * s, 0.039, -0.023, 0, 0, dark],
        [0.11 * s, 0.033, -0.063, 0.013, 0.014, coat],
        [0.115 * s, 0.035, -0.1, 0.012, 0.011, buff],
        [0.094 * s, 0.021, -0.136, 0.009, 0.009, buff],
        [0.08 * s, 0.002, -0.162, 0, 0, pale],
      ],
      9,
    );
    sweep(
      head,
      [
        [0.11 * s, -0.004, -0.109, 0.007, 0.005, dark],
        [0.109 * s, -0.009, -0.123, 0.008, 0.006, 0x392119],
        [0.098 * s, -0.018, -0.144, 0.006, 0.005, dark],
        [0.085 * s, -0.034, -0.16, 0, 0, dark],
      ],
      8,
    );
    sweep(
      head,
      [
        [0.091 * s, -0.011, -0.022, 0, 0, buff],
        [0.114 * s, -0.027, -0.057, 0.011, 0.008, buff],
        [0.112 * s, -0.029, -0.096, 0.011, 0.006, pale],
        [0.094 * s, -0.039, -0.138, 0.006, 0.005, pale],
        [0.073 * s, -0.066, -0.177, 0, 0, buff],
      ],
      8,
    );
    sweep(
      ear,
      [
        [0, 0, 0, 0.03, 0.02, dark],
        [s * 0.05, 0.045, 0.009, 0.043, 0.032, coat],
        [s * 0.108, 0.102, 0.022, 0.054, 0.026, coat],
        [s * 0.16, 0.137, 0.043, 0.037, 0.017, dark],
        [s * 0.196, 0.17, 0.055, 0, 0, dark],
      ],
      18,
      (c, d, j) => {
        if (d.z < -0.002) c.lerp(new T.Color(pale), 1 - smoothstep(j, 2.9, 4));
        if (d.z < -0.008) c.lerp(new T.Color(0x84483c), smoothstep(-d.z, 0.008, 0.026));
      },
      0,
      true,
    );
    if (!stag) return;
    // Brow tine and crown follow the skull even as the animal feeds.
    const tine = (...path) =>
      sweep(
        head,
        path.map(([x, y, z, r], k) => [x * s, y, z, r, r, r < 0.012 ? pale : k ? 0x93724b : 0x654b33]),
        12,
        (c, _, j, a) => c.multiplyScalar(0.92 + 0.16 * sin(j * 7 + sin(a)) + 0.07 * cos(a * 5)),
        0.2,
        true,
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
      16,
      (color, d, i) => {
        if (i >= 7) color.lerp(new T.Color(0x37251e), smoothstep(-d.z, 0.012, 0.027) * 0.72);
        if (i < 5 && d.x * thigh.position.x < 0) color.lerp(new T.Color(buff), 0.38);
      },
    );
    for (const s of [-1, 1]) {
      sweep(
        hoof,
        [
          [0.014 * s, -0.024, -0.009, 0, 0, hoofColor],
          [0.014 * s, -0.026, -0.01, 0.016, 0.028, 0x594337],
          [0.016 * s, -0.048, -0.021, 0.022, 0.046, hoofColor],
          [0.021 * s, -0.071, -0.028, 0.022, 0.055, 0x372a20],
          [0.022 * s, -0.081, -0.031, 0.021, 0.056, 0x18140f],
          [0.022 * s, -0.083, -0.031, 0, 0, 0x18140f],
        ],
        12,
        null,
        0.31,
      );
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  geometry.setAttribute('finish', new T.Float32BufferAttribute(finish, 1));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  const n = v(),
    m = v();
  for (let j = 0; j < seams.length; j += 2) {
    const a = seams[j],
      b = seams[j + 1];
    n.fromBufferAttribute(normal, a).add(m.fromBufferAttribute(normal, b)).normalize();
    normal.setXYZ(a, n.x, n.y, n.z);
    normal.setXYZ(b, n.x, n.y, n.z);
  }
  return { geometry, material: fur() };
}

// The swing spline matches the backwards velocity of a planted hoof at
// both endpoints. In the quicker gait the hind pair push off together.
function legTarget(leg, phase, stride, walk, run, back, plane, scale) {
  const { front, s, z, a, b, c } = leg;
  const offset = lerp((front ? 0.25 : 0) + (s > 0 ? 0.5 : 0), (front ? 0.47 : 0) + (s > 0 ? 0.123 : 0), run);
  const u = (phase + 1 - offset) % 1;
  const stance = lerp(0.624, 0.815, run) / stride;
  const swing = Math.max(0, (u - stance) / (1 - stance));
  // Recover the leg under the body after toe-off. Limit extension at
  // speed while matching ground velocity at both ends of the swing.
  const progress = smoothstep(swing, 0, 1);
  const reach =
    swing === 0
      ? (0.5 * stance - u) * stride
      : (stance * (progress - 0.5) + ((1 - stance) * (progress - swing)) / (1 + 64 * swing * (1 - swing))) *
        stride;
  const lift = sin(PI * swing) ** 2 * walk * (0.096 + run * (front ? 0.19 : 0.165));
  // Shoulder pitch and roll displace the pivots. Compensating here keeps
  // all four hoof targets in a level frame, independent of spine sway.
  const tilt = back.rotation.x,
    roll = back.rotation.z;
  const hipY = -0.091 * cos(roll) + 0.118 * s * sin(roll);
  leg.hipY = hipY * cos(tilt) - z * sin(tilt);
  leg.reach = walk * reach + (front ? 0.018 : -0.038) + z * (cos(tilt) - 1) + hipY * sin(tilt);
  leg.lift = lift;
  // Sample the actual projected sole, including the shift from shoulder
  // sway. Keep the contact correction distinct from the animated toe curl.
  const x = (0.118 * s * cos(roll) + 0.091 * sin(roll)) * scale;
  const toe = (z - walk * reach - (front ? 0.018 : -0.038) - 0.031) * scale;
  leg.ground = leg.toePitch = leg.toeRoll = 0;
  if (plane) {
    // At a crease in the terrain two halves of the hoof can rest on
    // different triangles. Align the pastern with its local patch.
    const w = 0.043 * scale,
      d = 0.056 * scale;
    const fl = plane.offset(x - w, toe - d),
      fr = plane.offset(x + w, toe - d);
    const rl = plane.offset(x - w, toe + d),
      rr = plane.offset(x + w, toe + d);
    const grade = (fl + fr - rl - rr) / (4 * d),
      cross = (fr + rr - fl - rl) / (4 * w);
    const center = Math.max(plane.offset(x, toe), (fl + rr) * 0.5, (fr + rl) * 0.5);
    leg.toePitch = Math.atan(grade);
    leg.toeRoll = Math.atan(cross * cos(leg.toePitch));
    leg.ground = center / scale + 0.083 * (Math.hypot(1, grade, cross) - 1) - 0.031 * grade;
  }
  // Common maximum height driven by the shortest supporting limb.
  return (
    0.084 +
    lift +
    leg.ground -
    leg.hipY +
    Math.sqrt(Math.max(0.01, (a + b + c - 0.002) ** 2 - leg.reach ** 2))
  );
}

function placeLeg(leg, back, down) {
  const { front, a, b, c, thigh, shin, cannon, hoof, reach, lift } = leg;
  const low = back.position.y + leg.hipY - 0.084 - lift - leg.ground;
  const length = Math.max(0.001, Math.hypot(low, reach));
  // Keep the pastern in its preferred pose until the stifle approaches
  // full extension, then rotate the cannon into line with the leg.
  const bend = Math.acos(clamp((length * length + c * c - (a + b - 0.001) ** 2) / (2 * length * c), -1, 1));
  const axis = Math.atan2(reach, low);
  const ankle = axis + clamp((front ? -0.083 : 0.241) - lift * (front ? 1.75 : 0.32), -bend, bend);
  const forward = reach - c * sin(ankle),
    vertical = low - c * cos(ankle);
  const d = clamp(Math.hypot(forward, vertical), Math.abs(a - b) + 0.001, a + b - 0.001);
  const top =
    Math.atan2(forward, vertical) +
    (front ? -1 : 1) * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const bottom = Math.atan2(forward - a * sin(top), vertical - a * cos(top));
  thigh.rotation.z = -back.rotation.z * (1 - down);
  thigh.rotation.x = lerp(top - back.rotation.x, front ? -0.5 : 1.07, down);
  shin.rotation.x = lerp(bottom - top, front ? 1.1 : -1.85, down);
  cannon.rotation.x = lerp(ankle - bottom, front ? -1.44 : 1.21, down);
  hoof.rotation.x = lerp(-ankle - lift * 2.8 + leg.toePitch, -0.54, down);
  hoof.rotation.z = leg.toeRoll * (1 - down);
}

export function deer(scene, stag, scale = 1, surface) {
  const root = group(scene);
  const rig = skeleton(root);
  const { back, neck, head, feet, tail, ears, bones, eyes, jaw } = rig;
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
    const plane = surface ? supportPlane(surface, a, 0.45 * scale, 0.118 * scale) : null;
    root.position.set(a.x, plane?.y ?? a.y, a.z);
    root.rotation.set(plane?.pitch ?? 0, -a.yaw, plane?.roll ?? 0, 'YXZ');
    const down = smoothstep(a.fall, 0, 1);
    const active = 1 - down;
    const walk = smoothstep(a.speed, 0, 0.78) * active,
      run = smoothstep(a.speed, 1.8, 6.85);
    const stride = lerp(1.02, 3.68, run);

    a.phase = (a.phase + (dt * a.speed) / (stride * scale)) % 1;
    const gait = TAU * a.phase;
    const time = t + a.id * 1.81;
    const graze = a.graze * active;
    const listen = (a.listen || 0) * active * (1 - run) * (1 - graze);
    // Course is clockwise from -Z. Three.js applies positive yaw in the
    // opposite direction.
    const gaze = -(a.gaze || 0) * listen;
    const nibble = sin(time * 7.9 + 0.38 * sin(time * 1.45));
    const blink = (time % (3.2 + 0.43 * (a.id % 5))) - 1.77;
    for (const eye of eyes) eye.scale.y = lerp(0.07, 1, active * smoothstep(Math.abs(blink), 0.024, 0.104));
    jaw.rotation.x = -active * (0.012 + graze * 0.039) * (1 + nibble);
    jaw.rotation.y = graze * 0.022 * cos(time * 7.9);
    back.position.y = lerp(
      1.032 +
        0.005 * sin(time * 2.76) -
        graze * 0.077 +
        walk * lerp(0.016 * cos(2 * gait - 0.65), -0.04 + 0.063 * cos(gait - 0.23), run),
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
    // The animal freezes, raises its muzzle and turns its ears before
    // bolting. Chewing moves the muzzle without moving the whole neck.
    neck.rotation.y = neck.rotation.y * (1 - listen) + 0.47 * gaze;
    neck.rotation.x += 0.117 * listen + 0.008 * graze * nibble;
    head.rotation.y = head.rotation.y * (1 - listen) + 0.53 * gaze;
    head.rotation.x += 0.044 * listen + 0.026 * graze * nibble;
    tail.rotation.x = -1.46 * run + active * 0.051 * sin(time * 3.9);
    tail.rotation.y = active * 0.51 * sin(time * 12) * Math.max(0, sin(time * 2.33)) ** 5;
    ears.forEach((ear, i) => {
      ear.rotation.y = (i ? 1 : -1) * (active * 0.275 * sin(2.4 * time + i) - 0.67 * run);
      ear.rotation.y += 0.39 * gaze;
      ear.rotation.z =
        (i ? 1 : -1) * active * (0.28 * Math.max(0, sin(3.91 * time + i)) ** 11 + 0.24 * listen);
      ear.rotation.x = 0.22 * listen - 0.52 * run;
    });
    let support = back.position.y;
    for (const leg of feet) {
      const limit = legTarget(leg, a.phase, stride, walk, run, back, plane, scale);
      // Smooth minimum lets the body settle before a leg hits full extension.
      const delta = Math.max(0, 0.064 - Math.abs(support - limit));
      support = Math.min(support, limit) - (delta * delta) / (4 * 0.064);
    }
    back.position.y = lerp(support, back.position.y, down);
    for (const leg of feet) placeLeg(leg, back, down);
    sampled = undefined;
  }
  return { root, sample, pose, hooves: feet.map((f) => f.hoof) };
}

// Individual hooves leave the ground at different phases. Contact patches
// shrink and fade as they rise, independently of the directional sun shadow.
export function hoofShadows(scene, bodies, surface) {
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
      stamp.quaternion.copy(a.art.root.quaternion);
      print(a.x, a.y, a.z, 1.24 + a.state.fall * 0.35, 2.07);
      if (!a.hp || range > 22 ** 2) continue;
      a.art.root.updateWorldMatrix(true, true);
      for (const hoof of a.art.hooves) {
        point.set(0, -0.078, -0.029).applyMatrix4(hoof.matrixWorld);
        const ground = surface?.(point.x, point.z) ?? a.y;
        const pressure = 1 - smoothstep(point.y - ground, 0.012, 0.166);
        if (pressure > 0.03) print(point.x, ground, point.z, 0.27 * pressure, 0.37 * pressure);
      }
    }
    shadows.visible = !!shadows.count;
    shadows.instanceMatrix.needsUpdate = true;
  };
}
