import * as T from 'three';
import { photo } from './textures.js';

// Split a bind-pose triangle into four. Project each new midpoint toward
// both tangent planes for a smoother nose, chin and silhouette. Skin IDs
// are discrete, so merge influences by joint before normalizing.
export function refineHead(g) {
  const { position: P, normal: N, uv: UV, skinIndex: J, skinWeight: W } = g.attributes;
  const p = Array.from(P.array),
    n = Array.from(N.array),
    uv = Array.from(UV.array),
    j = Array.from(J.array),
    w = Array.from(W.array);
  const edges = new Map(),
    tri = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    na = new T.Vector3(),
    nb = new T.Vector3();
  function middle(i, k) {
    const key = Math.min(i, k) * P.count + Math.max(i, k);
    if (edges.has(key)) return edges.get(key);
    const m = p.length / 3;
    edges.set(key, m);
    a.fromBufferAttribute(P, i);
    b.fromBufferAttribute(P, k);
    na.fromBufferAttribute(N, i);
    nb.fromBufferAttribute(N, k);
    const edge = b.clone().sub(a);
    const bend = Math.min(0.135, 0.135 * T.MathUtils.smoothstep(edge.length(), 0.004, 0.016));
    a.lerp(b, 0.5)
      .addScaledVector(na, -bend * edge.dot(na))
      .addScaledVector(nb, bend * edge.dot(nb));
    p.push(a.x, a.y, a.z);
    na.add(nb).normalize();
    n.push(na.x, na.y, na.z);
    uv.push((UV.getX(i) + UV.getX(k)) / 2, (UV.getY(i) + UV.getY(k)) / 2);
    const sums = new Map();
    for (const id of [i, k])
      for (let t = 0; t < 4; t++) {
        const bone = J.getComponent(id, t);
        sums.set(bone, (sums.get(bone) || 0) + W.getComponent(id, t));
      }
    const keep = [...sums].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = keep.reduce((acc, x) => acc + x[1], 0);
    for (let t = 0; t < 4; t++) {
      j.push(keep[t]?.[0] || 0);
      w.push((keep[t]?.[1] || 0) / sum);
    }
    return m;
  }
  const indices = g.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const x = indices[i],
      y = indices[i + 1],
      z = indices[i + 2];
    const xy = middle(x, y),
      yz = middle(y, z),
      zx = middle(z, x);
    tri.push(x, xy, zx, xy, y, yz, zx, yz, z, xy, yz, zx);
  }
  const result = new T.BufferGeometry();
  for (const [key, data, size] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['uv', uv, 2],
    ['skinWeight', w, 4],
  ])
    result.setAttribute(key, new T.Float32BufferAttribute(data, size));
  result.setAttribute('skinIndex', new T.Uint16BufferAttribute(j, 4));
  result.setIndex(tri);
  return result;
}
// Registration points for each atlas region in pixels: centre line,
// eye level, half pupil spacing, nose base, lip seam, chin, hair tint.
const landmarks = [
  [324, 240, 92, 361, 441, 566, 0x81533e],
  [949, 225, 94, 347, 429, 587, 0x79523c],
  [328, 874, 95, 994, 1079, 1210, 0x59433a],
  [950, 850, 101, 973, 1059, 1229, 0xb9b1a4],
  [322, 242, 91, 376, 454, 573, 0x382a24],
  [946, 226, 96, 354, 441, 574, 0xce985e],
  [332, 871, 94, 997, 1086, 1220, 0xe7c994],
  [952, 849, 98, 974, 1061, 1230, 0x46352e],
];
export function portrait(body, i, female, hostile, hero) {
  const type = hero
    ? 1
    : hostile
      ? female
        ? 4
        : [7, 1, 5, 3][i % 4]
      : ([0, 5, 7, 2, 1, 4, 3, 5, 6, 0, 7, 1, 2, 3, 1, 5, 0, 3][i] ?? (female ? 2 : 1));
  const [cx, eyes, gap, nose, mouth, chin, tint] = landmarks[type];
  const aged = type === 2 || type === 3 || type === 6;
  const hair = body.getObjectByName(female ? 'hair_wom' : 'hair_man');
  hair.material = hair.material.clone();
  hair.material.color.set(tint).multiplyScalar(female ? 1.85 : 1.8);
  hair.material.alphaTest = female ? 0.235 : 0.155;
  hair.material.roughness = 0.62;
  hair.material.onBeforeCompile = (shader) => {
    // Light scattered along the fine outer strands follows their silhouette.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float edgeLight = 1.-abs(dot(normal,normalize(vViewPosition)));
       outgoingLight += sqrt(max(outgoingLight,vec3(0.))) * vec3(.16,.126,.1) * edgeLight*edgeLight;
       #include <opaque_fragment>`,
    );
  };
  // Eyebrows are part of the albedo. Suppress the two hard-edged brow cards.
  body.getObjectByName('eyebrow').visible = false;
  const head = body.getObjectByName('Head');
  const face = (head.geometry = head.geometry.clone());
  const skin = (head.material = head.material.clone());
  const attr = face.attributes.position;
  const reg = new Float32Array(attr.count * 3);
  const age = aged ? 1 : 0;
  const jaw = female ? 0.032 + age * 0.06 : 0.063 + age * 0.064;
  const centre = female ? 1.6847 : 1.6952;
  const eyeX = female ? 0.0336 : 0.0343;
  const profile = Math.sin(1.49 * i + type * 0.8);
  for (let n = 0; n < attr.count; n++) {
    const x = attr.getX(n),
      ax = Math.abs(x),
      z = attr.getZ(n),
      d = centre - attr.getY(n);
    const v =
      d < 0
        ? eyes + d * 2590
        : d < 0.045
          ? T.MathUtils.lerp(eyes, nose, d / 0.045)
          : d < 0.07
            ? T.MathUtils.lerp(nose, mouth, (d - 0.045) / 0.025)
            : T.MathUtils.lerp(mouth, chin, (d - 0.07) / 0.048);
    const u = cx + x * (gap / eyeX) * (1 + 0.065 * T.MathUtils.smoothstep(d, 0.04, 0.07));
    const lid = Math.hypot((ax - eyeX) / 0.0182, d / 0.0087);
    const lateral = T.MathUtils.smoothstep(z, 0.016, 0.059) * (1 - T.MathUtils.smoothstep(ax, 0.057, 0.077));
    const mask =
      lateral *
      T.MathUtils.smoothstep(lid, 0.8, 1.24) *
      (1 - T.MathUtils.smoothstep(d, 0.116, 0.13)) *
      T.MathUtils.smoothstep(d, -0.092, -0.07);
    reg.set([u / 1254, 1 - v / 1254, mask], 3 * n);
    const cheek = Math.exp(-(((ax - 0.044) / 0.018) ** 2 + ((d - 0.034) / 0.021) ** 2));
    const tip = Math.exp(-((ax / 0.016) ** 2 + ((d - 0.037) / 0.018) ** 2));
    const jawline = T.MathUtils.smoothstep(d, 0.035, 0.091) * T.MathUtils.smoothstep(z, -0.032, 0.041);
    const midface = T.MathUtils.smoothstep(z, 0.034, 0.08);
    // Keep eyes and lashes registered in both the resting pose and the blink.
    const dx = x * ((jaw + 0.044 * profile) * jawline + cheek * 0.042 + tip * (age * 0.18 + 0.07 * profile));
    const dz = midface * (cheek * 0.003 + tip * (0.003 * profile + age * 0.002) + jawline * 0.003);
    const dy = jawline * (-0.0025 * profile - 0.004 * age);
    for (const p of [attr, ...face.morphAttributes.position])
      p.setXYZ(n, p.getX(n) + dx, p.getY(n) + dy, p.getZ(n) + dz);
  }
  // Subtle cheek and lip corner movement. Keep the eye apertures
  // at rest so the independent blink can play during either expression.
  const welcome = attr.clone(),
    strain = attr.clone();
  const bell = (u, v) => Math.exp(-(u * u + v * v));
  for (let k = 0; k < attr.count; k++) {
    const x = attr.getX(k),
      ax = Math.abs(x),
      d = centre - attr.getY(k),
      z = attr.getZ(k);
    const front = T.MathUtils.smoothstep(z, 0.041, 0.076);
    const lip = front * bell((ax - 0.024) / 0.014, (d - 0.07) / 0.014);
    const cheek = front * bell((ax - 0.043) / 0.023, (d - 0.035) / 0.017);
    const brow = front * bell((ax - 0.024) / 0.023, (d + 0.016) / 0.008);
    welcome.setXYZ(
      k,
      x + Math.sign(x) * 0.0022 * lip,
      attr.getY(k) + 0.004 * lip + 0.0018 * cheek + 0.001 * brow,
      z + 0.0015 * cheek,
    );
    strain.setY(k, attr.getY(k) - 0.002 * lip + 0.0036 * brow);
  }
  face.morphAttributes.position.push(welcome, strain);
  head.updateMorphTargets();
  face.setAttribute('registration', new T.BufferAttribute(reg, 3));
  skin.color.set(0xffeadc);
  skin.roughness = 0.605;
  skin.normalScale.set(0.45, 0.45);
  const map = photo(type > 3 ? 'crew' : 'locals');
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.eyeLevel = { value: centre };
    shader.uniforms.cropColor = { value: new T.Color(tint).multiplyScalar(0.39) };
    shader.uniforms.dermis = { value: map };
    shader.vertexShader =
      'attribute vec3 registration; varying vec3 faceCoord; varying vec3 headLocal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n faceCoord=registration;headLocal=position;',
      );
    shader.fragmentShader =
      'uniform float eyeLevel; uniform sampler2D dermis; uniform vec3 cropColor; varying vec3 headLocal; varying vec3 faceCoord;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
       #include <map_fragment>
       vec3 skinSample=texture2D(dermis,faceCoord.xy).rgb;
       vec3 medium=textureLod(dermis,faceCoord.xy,2.5).rgb;
       vec3 localSkin=max(vec3(.009),skinSample+.24*(skinSample-medium));
       diffuseColor.rgb=mix(diffuseColor.rgb,localSkin*vec3(1.01,1.04,1.08),.97*faceCoord.z);
       float hairline=1.653+.065*smoothstep(-.067,.023,headLocal.z)+.066*smoothstep(.036,.096,headLocal.z);
       float scalp=smoothstep(hairline-.014,hairline+.005,headLocal.y)*(1.-smoothstep(.072,.086,abs(headLocal.x)));
       diffuseColor.rgb=mix(diffuseColor.rgb,cropColor,.89*scalp);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
       vec2 faceXY = vec2(headLocal.x, eyeLevel-headLocal.y);
       float tZone = (1.-smoothstep(.008,.03,abs(faceXY.x))) * (1.-smoothstep(.041,.061,faceXY.y));
       float lips = 1.-smoothstep(.56,1.,length((faceXY-vec2(0.,.073))/vec2(.029,.012)));
       roughnessFactor -= faceCoord.z*(.11*tZone+.14*lips);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
       outgoingLight+=diffuseColor.rgb*vec3(.17,.069,.032)*pow(1.-facing,2.);
       #include <opaque_fragment>`,
        );
  };
  for (const k of ['eye_l', 'eye_r']) {
    const eye = body.getObjectByName(k);
    eye.material = eye.material.clone();
    eye.material.color.set([4, 7, 2].includes(type) ? 0xb7a18a : 0xdcd1c3);
    eye.material.roughness = 0.31;
    eye.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
       #include <map_fragment>
       vec2 iris = vec2(mod(vMapUv.x,.5),vMapUv.y)-vec2(.25);
       float radial=length(iris);
       float irisPigment=1.-smoothstep(.093,.112,radial);
       float pupil=1.-smoothstep(.049,.058,radial);
       float limbal=1.-smoothstep(.003,.015,abs(radial-.097));
       diffuseColor.rgb *= (1.-.71*irisPigment)*(1.-.82*pupil)*(1.-.46*limbal);
       diffuseColor.rgb *= mix(.47,1.,smoothstep(-.065,.03,iris.y));
     `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       vec3 reflected=reflect(-normalize(vViewPosition),normal);
       float glint=pow(max(dot(reflected,normalize(vec3(-.31,.45,1.))),.0),86.);
       outgoingLight=outgoingLight*(.97-.7*irisPigment)+glint*vec3(.74,.75,.78);
       #include <opaque_fragment>`,
        );
    };
  }
  return { type, hair, aged };
}
