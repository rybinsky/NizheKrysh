import * as T from 'three';
const { sin, cos, PI } = Math;
const { lerp } = T.MathUtils;
const vec = (...args) => new T.Vector3(...args);

// Each vertex is expressed in its joint's local coordinates. Build the
// species once, then repeat its index range for each visible skeleton.
function plumage(gull) {
  const xyz = [],
    rgb = [],
    indices = [],
    joint = [];
  const ink = gull ? 0xeee9d9 : 0x20212a,
    mantle = gull ? 0xa4adb8 : 0x716f6b,
    light = gull ? 0xfff9e9 : 0x928e82,
    tip = 0x222632;
  function loft(bone, rows, sides = 8) {
    const centers = rows.map(([x, y, z]) => vec(x, y, z));
    const along = centers.at(-1).clone().sub(centers[0]).normalize();
    const reference = Math.abs(along.x) > 0.7 ? vec(0, 0, 1) : vec(1, 0, 0);
    rows.forEach(([, , , w, h, color], i) => {
      const axis = centers[Math.min(i + 1, rows.length - 1)]
        .clone()
        .sub(centers[Math.max(0, i - 1)])
        .normalize();
      const right = reference.clone().addScaledVector(axis, -axis.dot(reference)).normalize();
      const up = vec().crossVectors(axis, right);
      const start = xyz.length / 3;
      for (let n = 0; n < sides; n++) {
        const a = (n * PI * 2) / sides;
        const point = centers[i]
          .clone()
          .addScaledVector(right, cos(a) * w)
          .addScaledVector(up, sin(a) * h);
        const shade = new T.Color(color).multiplyScalar(0.88 + 0.14 * cos(a * 2) + 0.1 * sin(i + n));
        xyz.push(point.x, point.y, point.z);
        rgb.push(shade.r, shade.g, shade.b);
        joint.push(bone);
        const j = start + n,
          k = start + ((n + 1) % sides);
        if (i) indices.push(j - sides, k - sides, j, k - sides, k, j);
      }
    });
  }
  function feather(bone, start, end, w, c, d = c) {
    const a = vec(...start),
      b = vec(...end);
    const section = (t, r, h, color) => [...a.clone().lerp(b, t).toArray(), w * r, h, color];
    loft(
      bone,
      [
        section(0, 0.4, 0.003, c),
        section(0.45, 1, 0.006, c),
        section(0.86, 0.76, 0.003, d),
        section(1, 0, 0, d),
      ],
      5,
    );
  }
  // Chest, grey mantle, nape, crown and dark hood.
  loft(
    0,
    [
      [0, 0.013, 0.167, 0, 0, ink],
      [0, 0.009, 0.109, 0.046, 0.041, mantle],
      [0, 0, 0.038, 0.071, 0.077, mantle],
      [0, 0, -0.045, 0.077, 0.083, light],
      [0, 0.005, -0.096, 0.059, 0.072, ink],
      [0, 0.031, -0.137, 0.03, 0.042, ink],
      [0, 0.041, -0.147, 0, 0, ink],
    ],
    14,
  );
  loft(
    1,
    [
      [0, -0.025, 0.05, 0.042, 0.045, ink],
      [0, 0.018, 0.001, 0.056, 0.067, ink],
      [0, 0.04, -0.042, 0.054, 0.057, ink],
      [0, 0.043, -0.076, 0.045, 0.044, ink],
      [0, 0.038, -0.099, 0.025, 0.026, ink],
      [0, 0.03, -0.113, 0, 0, ink],
    ],
    14,
  );
  const bill = gull ? 0xe4a43e : 0x282931;
  loft(
    1,
    [
      [0, 0.033, -0.08, 0.026, 0.023, bill],
      [0, 0.034, -0.111, 0.019, 0.016, bill],
      [0, 0.032, -0.145, 0.009, 0.009, bill],
      [0, 0.025, -0.159, 0, 0, gull ? 0xd66328 : 0x100f14],
    ],
    10,
  );
  loft(
    1,
    [
      [0, 0.019, -0.09, 0.021, 0.005, tip],
      [0, 0.022, -0.125, 0.014, 0.004, tip],
      [0, 0.026, -0.154, 0, 0, tip],
    ],
    6,
  );
  for (let i = -4; i <= 4; i++)
    feather(
      2,
      [i * 0.005, 0, 0],
      [i * 0.019, -0.004 * Math.abs(i), 0.184 - 0.006 * Math.abs(i)],
      0.019,
      gull ? light : 0x303948,
      ink,
    );
  for (const sign of [-1, 1]) {
    const arm = sign < 0 ? 3 : 5;
    const eye = (x, y, z, r, c) =>
      loft(
        1,
        [
          [sign * (x - r), y, z, 0, 0, c],
          [sign * x, y, z, r, r, c],
          [sign * (x + 0.59 * r), y, z, 0.79 * r, 0.79 * r, c],
          [sign * (x + 0.84 * r), y, z, 0, 0, c],
        ],
        9,
      );
    eye(0.049, 0.047, -0.063, 0.01, gull ? 0xa2824b : 0x544636);
    eye(0.052, 0.047, -0.064, 0.008, 0x080a0f);
    eye(0.058, 0.05, -0.065, 0.0018, 0xe0ebff);
    // Primaries splay beyond the narrower wrist. Gulls have pointed,
    // white-spotted black tips and lighter secondaries.
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      feather(
        arm,
        [sign * (0.012 + 0.2 * t), 0.014, 0],
        [sign * (0.041 + 0.23 * t), -0.019, 0.183 - 0.055 * t],
        0.027,
        mantle,
        gull ? light : tip,
      );
      const span = gull ? 0.31 - 0.255 * t : 0.25 + 0.051 * sin(PI * t) - 0.187 * t ** 2;
      feather(
        arm + 1,
        [sign * 0.008, 0.002, 0.063 * t],
        [sign * span, -0.026 - 0.014 * cos(PI * t), 0.07 + 0.12 * t],
        0.022 + 0.007 * t,
        tip,
        gull && i >= 5 ? light : i % 2 ? 0x222833 : 0x343c4b,
      );
    }
    loft(
      arm,
      [
        [0, 0.003, 0.037, 0.086, 0.035, mantle],
        [sign * 0.066, 0.018, 0.029, 0.104, 0.033, gull ? mantle : 0x434752],
        [sign * 0.15, 0.023, 0.018, 0.088, 0.027, mantle],
        [sign * 0.231, 0.01, 0, 0.068, 0.021, gull ? mantle : tip],
      ],
      10,
    );
    loft(
      arm + 1,
      [
        [0, 0.011, 0, 0.072, 0.022, mantle],
        [sign * 0.091, 0, 0.013, 0.069, 0.018, gull ? mantle : 0x323c48],
        [sign * 0.173, -0.013, 0.029, 0.049, 0.014, tip],
        [sign * (gull ? 0.281 : 0.226), -0.032, 0.06, 0, 0, tip],
      ],
      8,
    );
    const foot = sign < 0 ? 7 : 8;
    const limb = gull ? 0xd78150 : 0x24232a;
    loft(
      foot,
      [
        [0, 0.006, 0, 0.009, 0.008, limb],
        [0, 0.053, 0.024, 0.008, 0.008, limb],
        [0, 0.068, 0.021, 0.01, 0.01, limb],
        [0, 0.134, -0.01, 0.019, 0.023, ink],
      ],
      7,
    );
    for (const toe of [-1, 0, 1, 2])
      loft(
        foot,
        [
          [0, 0.008, 0, 0.006, 0.006, limb],
          [toe === 2 ? 0 : 0.012 * toe, 0.005, toe === 2 ? 0.021 : -0.028, 0.004, 0.004, limb],
          [toe === 2 ? 0 : 0.023 * toe, 0.002, toe === 2 ? 0.037 : -0.046, 0, 0, tip],
        ],
        5,
      );
  }
  return { xyz, rgb, indices, joint };
}

// One skinned draw per species, including feathers, feet and eyes. Only the
// occupied prefix is submitted, and birds outside the active area cost no draw.
export function birdBatch(scene, gull, capacity) {
  const src = plumage(gull),
    bones = [],
    rigs = [],
    xyz = [],
    rgb = [],
    idx = [],
    skin = [],
    weights = [];
  function bone(parent) {
    const b = new T.Bone();
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  }
  for (let i = 0; i < capacity; i++) {
    const slot = bones.length;
    const root = new T.Group(),
      body = bone(root),
      head = bone(body),
      tail = bone(body);
    const wings = [-1, 1].map((s) => {
      const arm = bone(body),
        hand = bone(arm);
      return { s, arm, hand };
    });
    const feet = [bone(root), bone(root)];
    rigs.push({ root, body, head, tail, wings, feet });
    const offset = xyz.length / 3;
    for (const j of src.indices) idx.push(j + offset);
    xyz.push(...src.xyz);
    rgb.push(...src.rgb);
    for (const j of src.joint) {
      skin.push(slot + j, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(skin, 4));
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  const mesh = new T.SkinnedMesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: gull ? 0.76 : 0.61 }),
  );
  mesh.name = gull ? 'Чайки' : 'Серые вороны';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(new T.Skeleton(bones));
  scene.add(mesh);
  let used = 0;
  function pose(a) {
    if (used >= capacity) return;
    const { root, body, head, tail, wings, feet } = rigs[used++];
    const { open, flap, phase, peck, scan, bank, pitch } = a;
    root.position.set(a.x, a.y, a.z);
    root.rotation.set(0, a.yaw, bank, 'YXZ');
    root.scale.setScalar(a.size);
    body.position.y = 0.174 + 0.003 * cos(phase * 0.4) + open * 0.009 * cos(phase);
    body.rotation.x = lerp(0.28 - 0.79 * peck, pitch, open);
    head.position.set(0, 0.037, -0.111);
    head.rotation.set(lerp(-0.08 - 0.73 * peck, -0.53 * pitch, open), scan * (1 - 0.87 * peck), 0.17 * scan);
    tail.position.set(0, 0.011, 0.095);
    tail.rotation.x = lerp(0.13 - 0.27 * peck, -pitch * 0.4 + 0.09 * sin(phase - 0.8), open);
    tail.scale.x = 0.77 + open * 0.38;
    // Brake with swept-up wings before tucking them against the flanks.
    // A full downstroke right at touchdown would clip the longest feathers.
    const stroke = flap * T.MathUtils.smoothstep(open, 0.45, 0.94);
    for (const { s, arm, hand } of wings) {
      arm.position.set(0.052 * s, 0.034, -0.066);
      arm.scale.set(lerp(0.56, 1, open), 1, lerp(0.61, 1, open));
      arm.rotation.set(
        lerp(1.45, -0.046, open),
        -s * lerp(1.47, -0.101, open),
        s * open * (0.15 + (1 - open) * 0.8 + stroke * 0.75 * sin(phase)),
        'YZX',
      );
      hand.position.set(0.224 * s, 0, 0);
      hand.rotation.set(
        0,
        -s * lerp(0.24, 0.17 + 0.18 * stroke * cos(phase), open),
        s * open * (-0.25 + stroke * 0.62 * sin(phase - 1.09)),
        'YZX',
      );
    }
    feet.forEach((leg, i) => {
      const tuck = open * open;
      leg.position.set(i ? 0.027 : -0.027, 0.001 + tuck * 0.12, 0.007 + tuck * 0.15);
      leg.rotation.x = -1.27 * tuck;
    });
    root.updateMatrixWorld();
  }
  function finish() {
    mesh.visible = !!used;
    geometry.setDrawRange(0, used * src.indices.length);
    used = 0;
  }
  return { pose, finish };
}
