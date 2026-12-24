import { refineHead } from './portrait.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { photo } from './textures.js';
import { breeze } from './weather.js';
import { motions } from './movement.js';
const vec = (...a) => new T.Vector3(...a),
  at = (b) => b.getWorldPosition(vec());
// Coat, trousers, boots and gloves form one skinned surface batch.
// Only faces, hair and the skeleton come from the original avatar files.
function garments(root, woman, material) {
  root.updateMatrixWorld(true);
  const head = root.getObjectByName('Head'),
    skeleton = head.skeleton,
    bones = {},
    indices = {};
  skeleton.bones.forEach((b, i) => {
    bones[b.name] = at(b);
    indices[b.name] = i;
  });
  const p = [],
    col = [],
    armband = [],
    uv = [],
    joint = [],
    weight = [],
    faces = [];
  const coat = woman ? 0x795045 : 0x425b5a,
    lining = woman ? 0x513834 : 0x27383c,
    jeans = woman ? 0x29333a : 0x44463c,
    boots = 0x292524,
    glove = 0x2d2927,
    strap = 0x4b3426,
    brass = 0xb09a70,
    band = woman ? 0xcc9966 : 0xa49373;
  const cloth = (c) => new T.Color(c);
  function vertex(a, c, u, v, b, b2 = b, w = 0, front = false, trim = false) {
    p.push(a.x, a.y, a.z);
    col.push(c.r, c.g, c.b);
    armband.push(trim);
    // Front projection follows the centre zip even as the torso bends.
    // Side and rear pieces use separate portions of the fabric atlas.
    let tile = 3,
      tx = u,
      ty = v;
    if (/Shldr|ForeArm/.test(b)) {
      tile = 1;
    }
    if (/Thigh|Shin/.test(b)) tile = 2;
    if (front) {
      tile = 0;
      tx = 0.5 + a.x * 2;
      ty = (a.y - 0.95) / 0.598;
    }
    const fit = (x) => 0.023 + 0.454 * T.MathUtils.clamp(x, 0, 1);
    uv.push((tile % 2) * 0.5 + fit(tx), tile < 2 ? 0.5 + fit(ty) : fit(ty));
    joint.push(indices[b], indices[b2], 0, 0);
    weight.push(1 - w, w, 0, 0);
  }
  function loft(rows, segments = 18, wrinkle = 0.003, torso = false) {
    for (let i = 0; i < rows.length; i++) {
      const [at, rx, rz, b, c, b2 = b, w = 0, dir = vec(0, 1, 0)] = rows[i];
      const right = vec()
          .crossVectors(dir, vec(0, 0, 1))
          .normalize(),
        forward = vec().crossVectors(right, dir).normalize();
      const tone = cloth(c);
      const scarf = !torso && b === 'neck';
      const shade = scarf ? [0.68, 0.97, 0.79, 1.09, 0.81, 1.03, 0.84, 1.12, 0.69][i] : 1;
      for (let j = 0; j <= segments; j++) {
        const a = (j * Math.PI * 2) / segments + (scarf ? Math.PI / 2 : 0),
          fold =
            wrinkle *
            (Math.sin(a * 5 + i * 1.6) +
              0.59 * Math.sin(a * 3 + i * 0.27) +
              0.5 * Math.sin(a * 8 + i * 2.32));
        const point = at
          .clone()
          .addScaledVector(right, (rx + fold) * Math.sin(a))
          .addScaledVector(forward, (rz + fold) * Math.cos(a));
        const k = p.length / 3;
        if (scarf) {
          // The wrapped scarf sags across the clavicle and bunches at one side.
          point.y += 0.009 * Math.sin(a + 0.5 * i) + 0.005 * Math.sin(a * 3.0 + 0.28 * i);
          point.z += 0.008 * Math.cos(a) * (1 + Math.sin(a * 3 + i * 0.62));
        }
        vertex(
          point,
          tone.clone().multiplyScalar((1 + fold * 12) * shade),
          j / segments,
          i / (rows.length - 1),
          b,
          b2,
          w,
          torso && i >= 5 && Math.cos(a) >= -0.001,
          c === band,
        );
        if (i && j) faces.push(k - segments - 2, k - segments - 1, k - 1, k - 1, k - segments - 1, k);
      }
    }
  }
  const boxGeometry = new RoundedBoxGeometry(1, 1, 1, 1, 0.108);
  function patch(b, x, y, z, w, h, d, c, roll = 0, yaw = 0) {
    const a = boxGeometry.attributes.position,
      tex = boxGeometry.attributes.uv,
      offset = p.length / 3,
      tint = cloth(c);
    const rot = new T.Euler(0, yaw, roll);
    for (let i = 0; i < a.count; i++) {
      const pt = vec(a.getX(i) * w, a.getY(i) * h, a.getZ(i) * d)
        .applyEuler(rot)
        .add(vec(x, y, z));
      vertex(pt, tint, tex.getX(i) * 0.22, tex.getY(i) * 0.22, b);
    }
    for (let i = 0; i < a.count; i++) faces.push(offset + i);
  }
  const chest = woman ? 0.87 : 0.965;
  loft(
    [
      [0.777, 0.076, 0.066, 'hip', jeans],
      [0.813, 0.161, 0.094, 'hip', jeans],
      [0.827, 0.177, 0.101, 'hip', jeans],
      [0.859, 0.183, 0.132, 'hip', jeans],
      [0.929, 0.203, 0.147, 'hip', jeans],
      [0.97, 0.194, 0.136, 'hip', lining, 'abdomen', 0.46],
      [1.01, 0.188, 0.137, 'abdomen', coat],
      [1.029, 0.194, 0.143, 'abdomen', coat],
      [1.054, 0.199, 0.154, 'abdomen', coat],
      [1.087, 0.19, 0.141, 'abdomen', coat, 'abdomen2', 0.4],
      [1.121, 0.193, 0.144, 'abdomen', coat, 'abdomen2', 0.7],
      [1.185, 0.184, 0.145, 'abdomen2', coat],
      [1.236, 0.19, 0.151, 'abdomen2', coat, 'chest', 0.67],
      [1.305, 0.213, 0.16, 'chest', coat],
      [1.385, 0.232, 0.15, 'chest', coat],
      [1.458, 0.231, 0.13, 'chest', lining],
      [1.479, 0.212, 0.124, 'chest', lining],
      [1.491, 0.185, 0.117, 'chest', lining],
      [1.535, 0.101, 0.094, 'chest', coat],
      [1.568, 0.079, 0.072, 'neck', lining],
      [1.605, 0.068, 0.062, 'neck', lining],
    ].map(([y, w, d, b, c, b2, k]) => [
      vec(0, y, y > 1.44 ? -0.035 : -0.017),
      w * chest,
      d,
      b,
      Number(c),
      b2,
      k,
    ]),
    32,
    0.0052,
    true,
  );
  // The bellows pocket and storm flap reuse points on the front of the
  // jacket. Interpolate their skin weights, so both follow a bent torso.
  const shell = (row, x) => vec().fromArray(p, (row * 33 + x) * 3);
  const pocket = [
    [12, 0.003, lining],
    [12.07, 0.009, coat],
    [12.22, 0.014, coat],
    [12.72, 0.016, coat],
    [13.04, 0.013, coat],
    [13.16, 0.011, lining],
    [13.19, 0.022, lining],
    [13.24, 0.024, coat],
    [13.53, 0.017, coat],
    [13.65, 0.008, coat],
    [13.69, 0.002, lining],
  ];
  for (const [i, [tier, depth, tint]] of pocket.entries()) {
    for (let k = 0; k <= 6; k++) {
      const column = 1 + k * 0.5,
        x = Math.floor(column),
        row = Math.floor(tier);
      const sample = (r) => shell(r, x).lerp(shell(r, x + 1), column - x);
      const pt = sample(row).lerp(sample(row + 1), tier - row);
      const edge = k === 0 || k === 6;
      pt.z += edge ? 0.002 : depth;
      if (i > 4 && i < 8) pt.y -= 0.008 * Math.sin((k * Math.PI) / 6);
      const idx = p.length / 3;
      vertex(
        pt,
        cloth(tint).multiplyScalar(edge ? 0.91 : 1.04),
        k / 8,
        i / 12,
        'chest',
        'abdomen2',
        0.33 * Math.max(0, 13 - tier),
      );
      if (i && k) faces.push(idx - 8, idx - 7, idx - 1, idx - 1, idx - 7, idx);
    }
  }
  const button = shell(13, 2).lerp(shell(13, 3), 0.5);
  patch('chest', button.x, button.y + 0.022, button.z + 0.023, 0.014, 0.015, 0.006, brass, 0, 0.38);
  patch('chest', 0, 1.389, 0.14, 0.014, 0.026, 0.009, brass);
  patch('chest', 0.002, 1.365, 0.148, 0.011, 0.033, 0.006, strap, 0.14);
  loft(
    [
      [1.469, 0.115, 0.112],
      [1.497, 0.146, 0.127],
      [1.511, 0.139, 0.121],
      [1.522, 0.148, 0.131],
      [1.539, 0.126, 0.108],
      [1.55, 0.126, 0.11],
      [1.572, 0.132, 0.105],
      [1.585, 0.103, 0.085],
      [1.577, 0.052, 0.054],
    ].map(([y, r, d]) => [vec(0, y, -0.036), r * 0.91, d * 0.93, 'neck', woman ? 0x675b4e : 0x6f5446]),
    38,
    0.003,
  );
  loft(
    [
      [0.917, 0.189, 0.138],
      [0.923, 0.218, 0.161],
      [0.929, 0.219, 0.161],
      [0.976, 0.217, 0.158],
      [0.981, 0.204, 0.149],
    ].map(([y, r, d]) => [vec(0, y, -0.016), r * chest, d, 'hip', strap]),
    26,
    0,
  );
  patch('hip', 0, 0.953, 0.149, 0.071, 0.051, 0.016, brass);
  for (const side of [-1, 1]) {
    const s = side === 1 ? 'l' : 'r';
    patch('hip', side * 0.101, 0.957, 0.123, 0.022, 0.076, 0.022, strap, 0, side * 0.42);
    // Reinforced belt loops stay against the leather at the lower back.
    patch('hip', side * 0.087, 0.95, -0.168, 0.025, 0.074, 0.014, jeans, 0, -side * 0.32);
    patch('hip', side * 0.164, 0.95, -0.117, 0.025, 0.074, 0.014, jeans, 0, -side * 0.83);
    // Join sleeve and trouser sections across the joint. Both halves meet
    // at one shared ring whose skin weights blend with the flexion.
    let proximal;
    const limb = (name, child, rows, w = 0.003) => {
      const b = s + name,
        tip = s + child,
        dir = bones[b].clone().sub(bones[tip]).normalize();
      const sleeve = name === 'Shldr' || name === 'ForeArm';
      const upper = name === 'Shldr' || name === 'Thigh';
      const shape = rows
        .filter(([u]) => (upper ? u <= 1 : u > 0))
        .map(([u, rx, rz, c, f = 0]) => {
          const part = bones[b].clone().lerp(bones[tip], u);
          const narrow = sleeve ? (woman ? 0.85 : 0.94) : 1;
          const blend = upper ? T.MathUtils.smoothstep(u, 0.6, 1.4) : f;
          if (!upper && u < 0.4)
            return [
              part,
              rx * narrow,
              rz * narrow,
              s + (sleeve ? 'Shldr' : 'Thigh'),
              c,
              b,
              T.MathUtils.smoothstep(u + 0.4, 0, 0.8),
              dir,
            ];
          return [part, rx * narrow, rz * narrow, b, c, tip, blend, dir];
        });
      if (upper) {
        proximal = shape;
        return;
      }
      const section = proximal.concat(shape);
      const dense = [];
      for (const [n, row] of section.entries()) {
        const prev = section[n - 1];
        if (prev && prev[0].distanceTo(row[0]) > 0.044) {
          const mid = row[0].clone().lerp(prev[0], 0.5);
          const fold = 0.004 * Math.sin(3.68 * n);
          dense.push([
            mid,
            (prev[1] + row[1]) * 0.5 + fold,
            (prev[2] + row[2]) * 0.5 - fold,
            row[3],
            row[4],
            row[5],
            prev[3] === row[3] ? (prev[6] + row[6]) * 0.5 : row[6],
            row[7],
          ]);
        }
        dense.push(row);
      }
      loft(dense.reverse(), 22, w * 1.33);
    };
    limb('Shldr', 'ForeArm', [
      [-0.31, 0.015, 0.015, lining],
      [-0.24, 0.065, 0.066, lining],
      [-0.107, 0.087, 0.089, lining],
      [0, 0.092, 0.096, lining],
      [0.135, 0.094, 0.092, coat],
      [0.166, 0.097, 0.095, lining],
      [0.177, 0.098, 0.096, band],
      [0.219, 0.097, 0.095, band],
      [0.23, 0.096, 0.094, lining],
      [0.249, 0.095, 0.093, band],
      [0.37, 0.094, 0.092, band],
      [0.406, 0.093, 0.09, band],
      [0.416, 0.092, 0.089, lining],
      [0.441, 0.088, 0.086, coat],
      [0.66, 0.084, 0.077, coat],
      [0.82, 0.079, 0.073, coat, 0.14],
      [1, 0.07, 0.068, lining, 0.51],
      [1.12, 0.055, 0.059, lining, 0.78],
    ]);
    limb('ForeArm', 'Hand', [
      [-0.12, 0.062, 0.064, lining],
      [0, 0.068, 0.066, coat],
      [0.18, 0.075, 0.074, coat],
      [0.4, 0.066, 0.061, coat],
      [0.61, 0.06, 0.058, coat],
      [0.77, 0.054, 0.052, coat],
      [0.809, 0.057, 0.055, lining],
      [0.848, 0.056, 0.055, lining],
      [0.872, 0.058, 0.057, strap],
      [0.92, 0.054, 0.052, strap],
      [0.945, 0.05, 0.05, lining],
      [0.96, 0.049, 0.048, lining],
      [1, 0.034, 0.039, lining, 0.23],
    ]);
    const hand = s + 'Hand',
      wrist = bones[hand],
      axis = bones[s + 'ForeArm'].clone().sub(wrist).normalize();
    loft(
      [
        [-0.105, 0.022, 0.041],
        [-0.087, 0.036, 0.048],
        [-0.045, 0.033, 0.045],
        [0.019, 0.033, 0.037],
      ].map(([f, r, d]) => [wrist.clone().addScaledVector(axis, f), r, d, hand, glove, hand, 0, axis]),
      12,
      0.0008,
    );
    // Fit individual glove fingers to the actual knuckles of each rig.
    // A blended ring over each crease keeps the leather continuous in a fist.
    for (const digit of ['Thumb', 'Index', 'Mid', 'Ring', 'Pinky']) {
      const [a, b, c] = [1, 2, 3].map((k) => s + digit + k);
      const thumb = digit === 'Thumb';
      const radius = (thumb ? 0.015 : digit === 'Pinky' ? 0.0104 : 0.0117) * (woman ? 0.95 : 1);
      const rows = [];
      function segment(start, end, next, t, scale, blend, tint = glove) {
        const origin = bones[start],
          target = bones[end];
        const center = origin.clone().lerp(target, t);
        const normal = origin.clone().sub(target).normalize();
        const r = radius * scale;
        rows.push([center, r, r, start, tint, next, blend, normal]);
      }
      segment(b, c, c, 1.88, 0.06, 1);
      segment(b, c, c, 1.78, 0.63, 1);
      segment(b, c, c, 1.56, 0.84, 1);
      segment(b, c, c, 1.25, 0.87, 1);
      segment(b, c, c, 1, 0.88, 0.5);
      segment(b, c, c, 0.73, 0.92, 0, 0x211e1c);
      segment(b, c, c, 0.32, 0.91, 0);
      segment(a, b, b, 1, 1.02, 0.5);
      segment(a, b, b, 0.79, 1.01, 0, 0x211e1c);
      segment(a, b, b, 0.36, 1, 0);
      segment(a, b, hand, 0, 1.13, 0.52);
      segment(a, b, hand, -0.28, 1.07, 1);
      loft(rows, 8, 0.00018);
    }
    limb('Thigh', 'Shin', [
      [-0.046, 0.052, 0.06, jeans],
      [0, 0.086, 0.089, jeans],
      [0.25, 0.093, 0.093, jeans],
      [0.42, 0.094, 0.103, jeans],
      [0.57, 0.091, 0.091, jeans],
      [0.73, 0.084, 0.086, jeans],
      [0.9, 0.079, 0.084, jeans, 0.24],
      [1, 0.071, 0.078, jeans, 0.48],
      [1.11, 0.07, 0.074, jeans, 0.77],
    ]);
    const thigh = bones[s + 'Thigh'].clone().lerp(bones[s + 'Shin'], 0.45);
    const seat = bones[s + 'Thigh'].clone().lerp(bones[s + 'Shin'], 0.29);
    patch(
      s + 'Thigh',
      seat.x,
      seat.y,
      seat.z - 0.095,
      0.125,
      0.126,
      0.021,
      jeans,
      side * 0.072,
      -side * 0.08,
    );
    patch(
      s + 'Thigh',
      seat.x,
      seat.y + 0.048,
      seat.z - 0.106,
      0.126,
      0.022,
      0.012,
      lining,
      side * 0.072,
      -side * 0.08,
    );
    patch(s + 'Thigh', thigh.x + side * 0.078, thigh.y, thigh.z, 0.033, 0.144, 0.124, jeans, side * 0.15);
    patch(
      s + 'Thigh',
      thigh.x + side * 0.084,
      thigh.y + 0.051,
      thigh.z,
      0.033,
      0.036,
      0.134,
      lining,
      side * 0.15,
    );
    limb('Shin', 'Foot', [
      [-0.096, 0.068, 0.067, jeans],
      [0.026, 0.075, 0.077, jeans],
      [0.19, 0.077, 0.074, jeans],
      [0.34, 0.075, 0.073, jeans],
      [0.5, 0.068, 0.066, jeans],
      [0.61, 0.071, 0.064, jeans],
      [0.673, 0.068, 0.061, jeans],
      [0.7, 0.063, 0.057, boots],
      [0.73, 0.068, 0.06, boots],
      [0.92, 0.056, 0.058, boots],
      [1.09, 0.058, 0.059, boots, 0.56],
    ]);
    const foot = s + 'Foot',
      point = bones[foot];
    loft(
      [
        [0.003, 0.048, 0.11, 0.045, 0x171716],
        [0.01, 0.069, 0.142, 0.057, 0x171716],
        [0.031, 0.07, 0.145, 0.058, 0x1f1d1b],
        [0.035, 0.069, 0.142, 0.058, boots],
        [0.074, 0.066, 0.135, 0.054, boots],
        [0.108, 0.062, 0.083, 0.01, boots],
        [0.145, 0.055, 0.063, 0, boots],
      ].map(([y, r, d, z, c]) => [vec(point.x + side * z * 0.21, y, point.z + z), r, d, foot, c]),
      18,
      0.001,
    );
  }
  boxGeometry.dispose();
  const g = new T.BufferGeometry();
  for (const [key, array, size] of [
    ['position', p, 3],
    ['uv', uv, 2],
    ['color', col, 3],
    ['trim', armband, 1],
    ['skinWeight', weight, 4],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(array, size));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joint, 4));
  g.setIndex(faces);
  g.computeVertexNormals();
  const clothing = new T.SkinnedMesh(g, material);
  clothing.name = 'Jacket';
  root.add(clothing);
  clothing.bind(skeleton, head.bindMatrix);
}

function cotton() {
  const map = photo('field');
  const cloth = new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.82,
    bumpMap: map,
    bumpScale: 0.026,
    side: T.DoubleSide,
  });
  cloth.color.setScalar(3.45);
  return cloth;
}
// A personal moisture reservoir keeps fabric wet after leaving water.
// Body-space shading travels with the cloth through the skinning transform.
export function fabric(jacket) {
  const material = (jacket.material = jacket.material.clone());
  const water = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fabricWater = water;
    shader.vertexShader =
      'varying vec3 garmentPoint; attribute float trim; varying float tape;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n garmentPoint=position; tape=trim;',
      );
    shader.fragmentShader =
      'varying vec3 garmentPoint; varying float tape; uniform float fabricWater;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          // Broken tide marks low on each boot, worn knees and cuff grime.
          float h = garmentPoint.y;
          float grain = dot(sampledDiffuseColor.rgb,vec3(.36,.46,.18));
          float boot = 1.-smoothstep(.145,.234,h);
          float leather = max(boot,smoothstep(.45,.54,abs(garmentPoint.x)));
          float mud = 1.-smoothstep(.032,.21,h + clamp(grain-.25,-.2,.21)*.46);
          float knee = (1.-smoothstep(.04,.136,abs(h-.53))) * smoothstep(.012,.086,garmentPoint.z);
          float absorbed = fabricWater*(1.-.22*smoothstep(.08,.54,grain));
          // Pairs of lockstitches border the zip. Fade subpixel threads
          // before they start sparkling when an actor moves in the distance.
          float placket = abs(garmentPoint.x);
          float line = abs(abs(placket-.022)-.0027);
          float fibre = (1.-smoothstep(.00035,.00145,line)) * smoothstep(.002,.006,fract(h*126.)*.01);
          float detail = 1.-smoothstep(.00065,.0026,fwidth(placket));
          float chest = smoothstep(.085,.12,garmentPoint.z)*smoothstep(1.,1.05,h)*(1.-smoothstep(1.36,1.4,h));
          diffuseColor.rgb *= (1.+.21*knee-.34*absorbed+.12*tape);
          diffuseColor.rgb += vec3(.13,.106,.075)*fibre*detail*chest;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.078,.052,.032)*(.4+grain),.59*mud);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor-.23*leather-.24*tape-.31*absorbed+.12*(grain-.3),.29,.95);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `float nap = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          outgoingLight *= 1.+.26*nap*nap*(1.-absorbed)*(1.-leather);
          #include <opaque_fragment>`,
        );
  };
  return (dt, immersed = false) => {
    const target = immersed ? 1 : breeze.squall.value * 0.83;
    const rate = immersed ? 5 : target > water.value ? 0.27 : 0.043;
    water.value += (target - water.value) * (1 - Math.exp(-rate * dt));
    return water.value;
  };
}
// Build one closed pose per rig in bind space, shared by all its instances.
// The lash mesh is parented to the skull, the face is skinned in world units.
function eyelids(scene) {
  scene.updateMatrixWorld(true);
  const eye = scene.getObjectByName('eye_l').getWorldPosition(new T.Vector3());
  const point = new T.Vector3();
  for (const name of ['Head', 'eyelash']) {
    const mesh = scene.getObjectByName(name),
      g = mesh.geometry;
    const closed = g.attributes.position.clone(),
      inverse = mesh.matrixWorld.clone().invert();
    for (let i = 0; i < closed.count; i++) {
      point.fromBufferAttribute(closed, i).applyMatrix4(mesh.matrixWorld);
      const x = Math.abs(Math.abs(point.x) - eye.x),
        y = point.y - eye.y,
        z = point.z - eye.z;
      if (z < 0.003 || x > 0.022 || Math.abs(y) > 0.016) continue;
      const side = 1 - T.MathUtils.smoothstep(x, 0.008, 0.021);
      const weight = side * (1 - T.MathUtils.smoothstep(Math.abs(y), 0.006, 0.015));
      point.y += (-0.0034 - y) * weight;
      point.z += 0.0016 * weight;
      point.applyMatrix4(inverse);
      closed.setXYZ(i, point.x, point.y, point.z);
    }
    g.morphAttributes.position = [closed];
    mesh.updateMorphTargets();
  }
}

export async function residents(data) {
  const textures = {};
  await Promise.all(
    ['avatar_c', 'avatar_n', 'eye_c', 'eyelash_a', 'mouth_c', 'hair_man', 'hair_man_a', 'hair', 'hair_a'].map(
      async (key) => {
        const img = await createImageBitmap(new Blob([data(key + '.jpg')], { type: 'image/jpeg' }));
        const tex = new T.Texture(img);
        if (!key.endsWith('_n') && !key.endsWith('_a')) tex.colorSpace = T.SRGBColorSpace;
        tex.flipY = false;
        tex.needsUpdate = true;
        tex.anisotropy = 4;
        textures[key] = tex;
      },
    ),
  );
  const cloth = cotton();
  return Promise.all(
    ['man', 'woman'].map(async (file, i) => {
      const { scene } = await new GLTFLoader().parseAsync(data(file + '.glb'), '');
      const key = i ? 'hair' : 'hair_man';
      const hair = new T.MeshStandardMaterial({
        map: textures[key],
        color: i ? 0x83523c : 0x593f30,
        side: T.DoubleSide,
        alphaMap: textures[key + '_a'],
        alphaTest: 0.24,
        alphaToCoverage: true,
        roughness: 0.79,
      });
      const eyes = new T.MeshStandardMaterial({
        map: textures.eye_c,
        color: 0xfff6ec,
        roughness: 0.2,
        envMapIntensity: 2.4,
      });
      const lash = new T.MeshStandardMaterial({
        alphaMap: textures.eyelash_a,
        color: 0x322019,
        alphaTest: 0.42,
        side: T.DoubleSide,
      });
      const skin = new T.MeshStandardMaterial({
        map: textures.avatar_c,
        normalMap: textures.avatar_n,
        normalScale: new T.Vector2(0.52, 0.52),
        color: 0xffe3d2,
        roughness: 0.64,
      });
      const mouth = new T.MeshStandardMaterial({ map: textures.mouth_c, roughness: 0.59 });
      scene.traverse((o) => {
        if (!o.isMesh) return;
        o.material =
          o.name === 'Head'
            ? skin
            : o.name === 'mouth'
              ? mouth
              : o.name.startsWith('eye_')
                ? eyes
                : o.name.startsWith('hair_')
                  ? hair
                  : lash;
      });
      const skull = scene.getObjectByName('Head');
      skull.geometry = refineHead(skull.geometry);
      eyelids(scene);
      garments(scene, i, cloth);
      scene.rotation.y = Math.PI;
      const root = new T.Group();
      root.add(scene);
      const clips = motions(i);
      return { root, clips };
    }),
  );
}
