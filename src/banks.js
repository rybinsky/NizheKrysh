import * as T from 'three';
import { photo } from './textures.js';
import { sequence } from './botany.js';
import { breeze } from './weather.js';
import { landRects } from './geography.js';

// Cut each edge at neighbouring slabs. Otherwise a seam between two
// regions would put rocks straight across a road.
export function shoreEdges() {
  const slabs = [...landRects, { x: 0, z: 94, w: 220, d: 44 }];
  const edges = [];
  for (const b of landRects) {
    for (const side of [-1, 1])
      for (const alongX of [true, false]) {
        const [mid, half, row] = alongX
          ? [b.x, b.w / 2, b.z + (side * b.d) / 2]
          : [b.z, b.d / 2, b.x + (side * b.w) / 2];
        let runs = [[mid - half, mid + half]];
        for (const other of slabs) {
          const [low, high, across] = alongX
            ? [other.x - other.w / 2, other.x + other.w / 2, other.z - (side * other.d) / 2]
            : [other.z - other.d / 2, other.z + other.d / 2, other.x - (side * other.w) / 2];
          if (across !== row) continue;
          runs = runs.flatMap(([a, b]) =>
            [
              [a, Math.min(low, b)],
              [Math.max(high, a), b],
            ].filter(([l, r]) => r > l),
          );
        }
        for (const [a, b] of runs) {
          edges.push(alongX ? [a, row, 1, 0, 0, side, b - a] : [row, a, 0, 1, side, 0, b - a]);
        }
      }
  }
  return edges;
}

export function stoneSurface() {
  const map = photo('rock_face_03_diff'),
    normalMap = photo('rock_face_03_nor_gl');
  map.wrapS = map.wrapT = normalMap.wrapS = normalMap.wrapT = T.RepeatWrapping;
  normalMap.colorSpace = T.NoColorSpace;
  return new T.MeshStandardMaterial({ map, normalMap, color: 0xccd6df, roughness: 0.89 });
}

// Keep the crest aligned with the walking surface. The lower courses
// extend a few centimetres past the edge, inside the player's radius.
export function embankments(root, level) {
  const random = sequence(593),
    position = [],
    uv = [],
    indices = [],
    colors = [];
  const rocks = new Map(),
    obj = new T.Object3D();
  const rows = [
    [-1.97, 0.22],
    [-0.13, 0.19],
    [0.26, 0.145],
    [0.79, 0.084],
    [1.12, 0.042],
    [level, 0],
  ];
  for (const [x, z, dx, dz, nx, nz, length] of shoreEdges()) {
    const n = Math.ceil(length / 0.53);
    for (let i = 0; i <= n; i++) {
      const s = (i * length) / n,
        stone = 0.66 + 0.46 * random();
      // Store riprap in local groups so the renderer never processes
      // the individual stones of a remote bank on the same draw.
      const px = x + dx * s,
        pz = z + dz * s;
      if (i && i < n && random() < 0.64 + 0.25 * Math.sin(px * 0.64 + pz * 0.57)) {
        const r = 0.22 + 0.36 * random(),
          height = 0.11 + 0.45 * random();
        const y = i % 3 === 0 ? level - 0.94 * height : random() * 0.86;
        obj.rotation.set(0.19 * (random() - 0.5), dx ? 0.08 : 1.57, 0.24 * (random() - 0.5));
        obj.position.set(px + 0.063 * nx, y, pz + 0.063 * nz);
        obj.scale.set(r, height, 0.115 + random() * 0.094);
        obj.updateMatrix();
        const id = Math.floor(px / 64) * 32 + Math.floor(pz / 64);
        if (!rocks.has(id)) rocks.set(id, []);
        rocks.get(id).push(obj.matrix.clone());
      }
      for (let j = 0; j < rows.length; j++) {
        const [y, width] = rows[j],
          top = j === rows.length - 1;
        const out = !i || i === n ? 0 : width * (0.27 + 0.98 * random());
        const h = top ? y : y + 0.19 * (random() - 0.5);
        const along = s + (!i || i === n || top ? 0 : 0.18 * (random() - 0.5));
        const k = position.length / 3,
          m = rows.length;
        position.push(x + along * dx + out * nx, h, z + along * dz + out * nz);
        uv.push(along * 0.39, h * 0.39);
        const gray = stone * (0.44 + T.MathUtils.smoothstep(h, -0.2, 0.81) * 0.67);
        colors.push(gray * 0.94, gray, gray * 0.95);
        if (i && j) {
          if (dx * nz - dz * nx > 0) indices.push(k - m - 1, k - 1, k, k - m - 1, k, k - m);
          else indices.push(k - m - 1, k, k - 1, k - m - 1, k - m, k);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = stoneSurface();
  mat.vertexColors = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.spray = breeze.squall;
    sh.vertexShader =
      'varying float altitude;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
       altitude=(instanceMatrix*vec4(position,1.)).y;
      #else
       altitude=position.y;
      #endif
   `,
      );
    sh.fragmentShader =
      'varying float altitude; uniform float spray;\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
       #include <map_fragment>
       float wet=1.-smoothstep(.14,.61,altitude-diffuseColor.g*.68-.24*spray);
       diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.45,.45),wet);
     `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       roughnessFactor=mix(roughnessFactor,.26,wet);
     `,
        );
  };
  const coast = new T.Mesh(g, mat);
  coast.receiveShadow = true;
  coast.name = 'Каменистый берег';
  root.add(coast);
  const rubble = stoneSurface(),
    shape = new T.IcosahedronGeometry(1, 1);
  rubble.onBeforeCompile = mat.onBeforeCompile;
  const cells = [];
  for (const matrices of rocks.values()) {
    const patch = new T.InstancedMesh(shape, rubble, matrices.length);
    matrices.forEach((m, i) => patch.setMatrixAt(i, m));
    patch.computeBoundingSphere();
    patch.receiveShadow = true;
    cells.push(patch);
    root.add(patch);
  }
  let lastX = Infinity,
    lastZ = Infinity;
  return (p) => {
    if ((p.x - lastX) ** 2 + (p.z - lastZ) ** 2 < 25) return;
    lastX = p.x;
    lastZ = p.z;
    for (const patch of cells) {
      const { center, radius } = patch.boundingSphere;
      patch.visible = (center.x - p.x) ** 2 + (center.z - p.z) ** 2 < (radius + 86) ** 2;
    }
  };
}
