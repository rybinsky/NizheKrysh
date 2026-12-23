import { rifle, shotgun, pistol } from './combatArt.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { basic, batch, box, canvas, cyl, group, mesh, v, weather } from './model.js';
import { photo, surface, halo } from './textures.js';
import { foliageMotion, breeze } from './weather.js';

import { plots } from './expedition.js';

const level = 1.25;
const quays = [
  { x: 0, z: 60, w: 40, d: 24, side: -1 },
  { x: -44, z: -3, w: 38, d: 32, side: 1 },
  { x: 34, z: -66, w: 42, d: 34, side: 1 },
].map((q) => ({
  ...q,
  houses: plots
    .filter((p) => Math.abs(p.x - q.x) < q.w / 2 && Math.abs(p.z - q.z) < q.d / 2)
    .map((p) => [p.x, p.z, p.w, p.d]),
}));

// Cables, bracing and crossbars connect to posts at both ends. No end caps
// are needed, and a narrow hexagonal profile suffices at their screen size.
const crossbar = new T.CylinderGeometry(1, 1, 1, 6, 1, true),
  up = v(0, 1, 0);
function rod(parent, material, from, to, r) {
  const a = v(...from),
    direction = v(...to).sub(a),
    length = direction.length();
  a.addScaledVector(direction, 0.5);
  mesh(parent, crossbar, material, a.x, a.y, a.z, r, length, r).quaternion.setFromUnitVectors(
    up,
    direction.normalize(),
  );
}

// Display models use the same parts as the playable weapons, but no joints
// need to move on this rack. Preserve wood and steel maps and batch the tiny
// untextured parts with vertex colours. Bounds now enclose just the display.
function freezeDisplay(root) {
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.57, metalness: 0.27 });
  const pieces = new Map();
  root.updateWorldMatrix(true, true);
  const local = root.matrixWorld.clone().invert();
  root.traverse((node) => {
    if (!node.isMesh) return;
    const material = node.material.map ? node.material : metal;
    const g = node.geometry.clone().applyMatrix4(node.matrixWorld.clone().premultiply(local));
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    if (material === metal) {
      const rgb = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < rgb.length; i += 3) node.material.color.toArray(rgb, i);
      g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    }
    if (!pieces.has(material)) pieces.set(material, []);
    pieces.get(material).push(g);
  });
  root.clear();
  for (const [material, parts] of pieces) {
    mesh(root, mergeGeometries(parts), material, 0, 0, 0);
    for (const g of parts) g.dispose();
  }
}

// Paint stays embedded in the existing rough concrete map. Heading inland the
// berth number sits on the left verge. The central approach is clear for loot.
function dockPaint(c, q) {
  const dock = quays.indexOf(q);
  const edge = q.z + q.side * q.d * 0.5;
  const fade = '#f0d9aa9a',
    yellow = '#e2a74cbb';
  for (const k of [-1, 1]) {
    c.fillStyle = yellow;
    c.fillRect(q.x + k * 2.8, edge - q.side * 0.16, k * (q.w * 0.5 - 3.01), -q.side * 0.14);
    for (let j = 0; j < 11; j++) {
      const u = q.x + k * (3.84 + j * 0.68);
      c.beginPath();
      c.moveTo(u, edge - 0.33 * q.side);
      c.lineTo(u + k * 0.31, edge - 0.33 * q.side);
      c.lineTo(u + k * 0.68, edge - 0.79 * q.side);
      c.lineTo(u + k * 0.37, edge - 0.79 * q.side);
      c.closePath();
      c.fill();
    }
    c.fillStyle = fade;
    for (let j = 0; j < 5; j++)
      c.fillRect(q.x + k * 1.84, edge - q.side * (1.4 + j * 0.56), k * 0.39, -q.side * 0.1);
  }
  c.fillStyle = fade;
  c.font = '900 1.28px Arial';
  c.textAlign = 'center';
  c.fillText('0' + (dock + 1), q.x - 1.18, edge - q.side * 2.78 + 0.43, 1.38);
  c.font = 'bold 0.38px Arial';
  c.fillText('ПРИЧАЛ', q.x - 1.18, edge - q.side * 2.78 - 0.6, 1.32);
  // Tool marks and the long traces of a handcart dragged ashore.
  let seed = 14311 + dock;
  const next = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < 1400; j++) {
    c.fillStyle = j % 3 ? '#685c46ab' : '#453c2cee';
    c.fillRect(
      q.x + (next() - 0.5) * 7.8,
      edge - q.side * next() * 4.36,
      0.013 + next() * 0.05,
      0.017 + next() ** 3 * 0.11,
    );
  }
  for (let s of [-1, 1]) {
    for (let j = 0; j < 93; j++) {
      const u = q.x + s * 0.39 + 0.32 * Math.sin(0.047 * j + 0.84);
      c.fillStyle = j % 3 ? '#3c302074' : '#ceb99152';
      c.fillRect(u, edge - q.side * 0.073 * j, 0.058 + 0.037 * next(), -q.side * 0.05);
    }
  }
}

// Paint the main features once. A smaller tiled detail map gives the surface
// texture at walking distance without a 4K atlas for every patch of land.
function pavement(q, random, detail) {
  const map = canvas(2048, 1536, (c, w, h) => {
    c.fillStyle = '#736f64';
    c.fillRect(0, 0, w, h);
    c.scale(w / q.w, h / q.d);
    c.translate(q.w / 2 - q.x, q.d / 2 - q.z);
    const x0 = q.x - q.w / 2,
      z0 = q.z - q.d / 2;
    for (let x = x0; x < x0 + q.w; x += 3.5)
      for (let z = z0; z < z0 + q.d; z += 3.3) {
        c.fillStyle = random() < 0.57 ? '#211e171f' : '#ffeec312';
        c.fillRect(x, z, 3.5, 3.3);
        c.strokeStyle = '#31281c80';
        c.lineWidth = 0.031;
        c.strokeRect(x, z, 3.49, 3.29);
      }
    // Worn paint marking the original service road.
    for (let s of [-1, 1]) {
      const x = q.x + s * 2.44;
      c.fillStyle = '#e5b45599';
      c.fillRect(x, z0, 0.127, q.d);
      for (let i = 0; i < q.d; i += 4) c.fillRect(x, z0 + i, s * 2, 0.1);
    }
    c.fillStyle = '#e2dac278';
    for (let i = 0; i < q.d - 1; i += 3) c.fillRect(q.x - 0.073, z0 + i, 0.146, 1.48);
    dockPaint(c, q);
    // Spalled slab edges, clumps of moss, brush marks.
    for (let j = 0; j < 180; j++) {
      const x = x0 + random() * q.w,
        z = z0 + random() * q.d,
        size = 0.3 + random() * 2.75;
      const g = c.createRadialGradient(x, z, 0, x, z, size);
      g.addColorStop(0, Math.abs(x - q.x) > 3 ? '#3434169c' : '#231d1640');
      g.addColorStop(1, '#33291a00');
      c.fillStyle = g;
      c.fillRect(x - size, z - size, 2 * size, 2 * size);
    }
    for (let i = 0; i < 150; i++) {
      const x = x0 + random() * q.w,
        z = z0 + random() * q.d;
      c.lineWidth = 0.01 + random() * 0.045;
      c.strokeStyle = '#201c1888';
      c.beginPath();
      c.moveTo(x, z);
      let a = random() * 6.28;
      for (let j = 1; j < 10; j++) {
        a += (random() - 0.5) * 0.31;
        c.lineTo(x + j * 0.27 * Math.cos(a) + random() * 0.14, z + j * 0.27 * Math.sin(a) + random() * 0.14);
      }
      c.stroke();
    }
    for (const [x, z, w, d] of q.houses) {
      c.shadowColor = '#110e0c';
      c.shadowBlur = 23;
      c.fillStyle = '#12130c';
      c.fillRect(x - w / 2, z - d / 2, w, d);
      c.shadowBlur = 0;
    }
    for (let i = 0; i < 7000; i++) {
      const x = random() * q.w + x0,
        z = random() * q.d + z0;
      c.fillStyle = i % 3 === 0 ? '#b785448a' : '#241e175c';
      c.fillRect(x, z, 0.02 + random() * 0.08, 0.023 + random() * 0.045);
    }
    // Worn rubber in the wheel tracks, linear drains and broken slab veins.
    let state = 151;
    const next = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
    for (const k of [-1, 1]) {
      for (let n = 0; n < 280; n++) {
        const z = z0 + n * 0.118;
        const x = q.x + k * 0.96 + 0.14 * Math.sin(n * 0.028);
        c.fillStyle = 'rgba(19,19,14,' + (0.025 + 0.13 * next()) + ')';
        c.fillRect(x - 0.095, z, 0.19, 0.073);
        c.fillRect(x - 0.062, z - 0.036, 0.061, 0.039);
      }
      for (let n = 0; n < q.d - 1; n += 4.05) {
        const x = q.x + k * 2.77,
          z = z0 + n + 0.75;
        c.fillStyle = '#322d24';
        c.fillRect(x - 0.18, z - 0.38, 0.36, 0.76);
        c.fillStyle = '#514d3b';
        c.fillRect(x - 0.155, z - 0.355, 0.31, 0.71);
        c.fillStyle = '#161c17';
        for (let g = 0; g < 10; g++) c.fillRect(x - 0.128, z - 0.323 + 0.068 * g, 0.256, 0.034);
      }
    }
    for (let i = 0; i < 5200; i++) {
      const x = x0 + next() * q.w,
        z = z0 + next() * q.d;
      const s = 0.009 + next() ** 4 * 0.052;
      c.beginPath();
      c.moveTo(x, z);
      c.lineTo(x + s, z + s * 0.62);
      c.lineTo(x - s * 0.54, z + s * 0.57);
      c.closePath();
      c.fillStyle = i % 3 ? '#2a211b89' : '#d1b6859d';
      c.fill();
    }
    // Texture-only noise uses its own seed so it cannot move world props.
    const img = c.getImageData(0, 0, w, h);
    for (let j = 0; j < img.data.length; j += 4) {
      const offset = (next() - 0.5) * 25;
      for (let h = 0; h < 3; h++) img.data[j + h] += offset;
    }
    c.putImageData(img, 0, 0);
  });
  const m = new T.MeshStandardMaterial({
    map,
    roughness: 0.76,
    bumpMap: detail,
    bumpScale: 0.036,
    metalness: 0.035,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.wetRoad = breeze.squall;
    sh.fragmentShader =
      'uniform float wetRoad;\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     vec3 grit=texture2D(bumpMap,vBumpMapUv).rgb;
     vec3 fine=texture2D(bumpMap,vBumpMapUv*3.47+grit.rb*.21).rgb;
     float wear=fract(sin(dot(floor(vBumpMapUv*490.),vec2(125.61,83.37)))*15807.);
     float puddle=smoothstep(.21,.38,.36-grit.g*.56+fine.r*.13+.16*wetRoad);
     float wetness = puddle*(.45+wetRoad*.55);
     diffuseColor.rgb*=mix(.65,1.42,fine.r)*mix(.82,1.19,wear)*(1.-.31*wetness);
     diffuseColor.rgb*=mix(.64,1.16,grit.r)*(1.-wetRoad*.32);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     roughnessFactor=mix(.83,.14,wetness);`,
        );
  };
  return m;
}

// A whole texture squeezed into each five-metre board reads as a stripe.
// Use metre-scale grain, varied cut offsets, dark joints and wet margins.
function dockBoards() {
  const m = surface(3, 0xe3d7bf, 0.77, 0.02, 0.012);
  const grain = m.map.clone();
  grain.wrapS = T.MirroredRepeatWrapping;
  grain.needsUpdate = true;
  m.map = m.bumpMap = grain;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.spray = breeze.squall;
    shader.vertexShader =
      'varying vec3 plank;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      float grainOffset=fract(dot(instanceMatrix[3].xz,vec2(.473,2.294)));
      plank = vec3(uv,grainOffset);
      vMapUv = uv*vec2(3.21,.19) + vec2(1.73,.77)*grainOffset;
      vBumpMapUv = vMapUv;
    `,
      );
    shader.fragmentShader =
      'uniform float spray; varying vec3 plank;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      float rim=abs(plank.x-.5);
      float joint=smoothstep(.428,.495,abs(plank.y-.5));
      float damp=clamp(.12+.62*spray+.51*smoothstep(.30,.50,rim)+.32*joint,0.,1.);
      diffuseColor.rgb *= (.84+plank.z*.42) * (1.-.51*joint)*(1.-.41*damp);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.24,.62,.14))),.36);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.24,damp);
    `,
        );
  };
  return m;
}

// Draw the damp fringe of each deposit into the ground map before the
// first upload. This pass uses the same metre coordinates as pavement().
function sediment(q, map, patches, solids) {
  const c = map.image.getContext('2d');
  let state = 10441;
  const next = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  function stain(x, z, r, color) {
    const gradient = c.createRadialGradient(x, z, 0, x, z, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, '#18140c00');
    c.fillStyle = gradient;
    c.fillRect(x - r, z - r, r * 2, r * 2);
  }
  for (const [x, z, r] of patches) {
    stain(x, z, r, '#262416ec');
    for (let i = 0; i < 37; i++) {
      const a = next() * 6.283,
        b = next() * r;
      const u = x + Math.cos(a) * b,
        v = z + Math.sin(a) * b;
      if (i < 4) stain(u, v, r * 0.45, '#40301a90');
      const w = 0.022 + next() * 0.087;
      c.fillStyle = ['#ab732ca8', '#5b5126bb', '#29251ad0', '#1e190eb0'][i % 4];
      c.beginPath();
      c.moveTo(u - w, v);
      c.lineTo(u + w, v + w * 0.58);
      c.lineTo(u + w * 0.37, v - w * 0.31);
      c.closePath();
      c.fill();
    }
  }
  for (const { x, z, w, d, bottom } of solids) {
    if (bottom !== level || Math.abs(x - q.x) > q.w * 0.5 || Math.abs(z - q.z) > q.d * 0.5) continue;
    // Sample along long footprints so a bench does not get a circular shadow.
    const n = Math.ceil(Math.max(w, d) * 2);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      const u = x + (w > d ? w * t : 0),
        v = z + (w > d ? 0 : d * t);
      stain(u, v, 0.63 + Math.min(w, d) * 0.62, '#131109ab');
    }
    c.shadowBlur = 11;
    c.shadowColor = '#18140c';
    c.fillStyle = '#241f15';
    if (Math.abs(w - d) < 0.02) {
      c.beginPath();
      c.arc(x, z, w * 0.471, 0, Math.PI * 2);
      c.fill();
    } else c.fillRect(x - w * 0.485, z - d * 0.485, w * 0.97, d * 0.97);
    c.shadowBlur = 0;
  }
}

function marquee(text, bg, ink) {
  const map = canvas(768, 160, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.strokeRect(9, 9, w - 18, h - 18);
    c.fillStyle = ink;
    c.font = '900 112px Arial';
    c.textAlign = 'center';
    c.fillText(text, w * 0.5, 119, w - 54);
    for (let i = 0; i < 800; i++) {
      c.fillStyle = i % 2 ? '#39220c60' : '#fbeda725';
      c.fillRect((i * 31.764) % w, (i * 59.89) % h, 1 + (i % 6), 1 + (i % 3));
    }
    weather(c, w, h, 28);
  });
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.53,
    metalness: 0.12,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.5,
  });
}

// Tapered bent strips sharing one wind field and one draw call per island.
function grasses(random) {
  const pos = [],
    uv = [],
    indices = [],
    colors = [];
  for (let i = 0; i < 24; i++) {
    const a = random() * 6.28,
      x = random() - 0.5,
      z = random() - 0.5,
      r = 0.009 + random() * 0.015,
      H = 0.104 + random() * 0.32;
    const col = new T.Color([0xdab465, 0xabab60, 0xc6b773, 0x8d8547][i % 4]);
    const k = pos.length / 3;
    for (let j = 0; j < 3; j++) {
      const t = j * 0.5;
      for (let s of [-1, 1]) {
        const u = s * r * (1 - t * 0.99),
          b = t * t * 0.175;
        pos.push(x + u * Math.cos(a) - b * Math.sin(a), t * H, z + u * Math.sin(a) + b * Math.cos(a));
        uv.push(s * 0.5 + 0.5, t);
        colors.push(
          ...col
            .clone()
            .multiplyScalar(0.35 + t * 0.77)
            .toArray(),
        );
      }
    }
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4, k + 4, k + 3, k + 5);
  }
  const geo = new T.BufferGeometry();
  for (const [n, d, s] of [
    ['position', pos, 3],
    ['color', colors, 3],
    ['uv', uv, 2],
  ])
    geo.setAttribute(n, new T.Float32BufferAttribute(d, s));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = foliageMotion(
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.91 }),
  );
  // Thin dry blades transmit sunlight even on the side facing away from the sun.
  mat.emissive.setHex(0x483a18);
  mat.emissiveIntensity = 0.56;
  return { geo, mat };
}

export function islands(scene) {
  // Local seeded variation keeps cover and scenery stable between runs.
  let seed = 235771;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const blocks = [],
    solids = [],
    trees = [],
    details = [];
  const solid = (x, z, w, d, bottom, top) => solids.push({ x, z, w, d, bottom, top });
  const stone = surface(1, 0xb7b1a0, 0.87, 0.04, 0.07),
    slab = surface(1, 0x848778, 0.84, 0.03, 0.089),
    steel = surface(2, 0xccccca, 0.57, 0.48),
    rope = surface(3, 0xb5a289, 0.88, 0.03),
    black = surface(2, 0x393f41, 0.58, 0.27),
    sienna = surface(0, 0xcea17d, 0.7, 0.12),
    wood = surface(3, 0xefcca0, 0.64, 0.08),
    cratePaint = surface(1, 0x5f705b, 0.72, 0.1),
    white = surface(1, 0xece6d4, 0.52, 0.27),
    ochre = surface(1, 0xffb934, 0.51, 0.27),
    bark = surface(1, 0xaa9a83, 0.86, 0.05, 0.078),
    light = basic(0xffdfa0),
    red = basic(0xff401c);
  const groundMap = photo('surfaces', 1).clone();
  groundMap.wrapS = groundMap.wrapT = T.MirroredRepeatWrapping;
  groundMap.repeat.set(11, 9);
  groundMap.needsUpdate = true;
  const boards = dockBoards();
  const clump = grasses(random);
  const stoneGeo = new T.IcosahedronGeometry(0.5, 0);
  const tireGeo = new T.TorusGeometry(0.284, 0.113, 8, 24);
  const branchPlane = new T.PlaneGeometry(1, 1, 7, 12);
  const birch = [0xe9c482, 0xb9bb7b, 0xf6df9c].map((color) =>
    foliageMotion(
      new T.MeshStandardMaterial({
        color,
        map: photo('birch'),
        side: T.DoubleSide,
        alphaTest: 0.42,
        roughness: 0.9,
      }),
    ),
  );
  const signal = group(scene, 30, 26.68, -70);
  cyl(signal, red, 0, 0, 0, 0.165, 0.29);
  halo(signal, 0, 0, 0, 6, 0xff3916, 0.84);
  const led = group(scene, 34, 2.71, -65.81);
  cyl(led, light, 0, 0, 0, 0.063, 0.14);
  halo(led, 0, 0, 0, 0.65, 0xffad3a, 0.59);
  const yard = group(scene);
  const floorGeo = new T.PlaneGeometry(1, 1);
  const billboard = new T.PlaneGeometry(1, 1, 15, 5);
  const pennant = surface(3, 0xff6233, 0.92, 0, 0.003, 'field');
  const rescue = surface(1, 0xff5015, 0.68, 0.025);
  // Flags share the wind with nearby trees. Local x=0 is fixed to the pole.
  billboard.translate(0.5, 0, 0);
  const pos = billboard.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i);
    pos.setX(i, x - x ** 6 * (0.04 + 0.16 * (1 - Math.abs(2 * y)) + 0.07 * Math.sin(i * 32)));
    pos.setY(i, y - 0.16 * x * x + 0.023 * x * Math.sin(12 * x));
    pos.setZ(i, x * 0.093 * Math.cos(13 * x + 2 * y));
  }
  billboard.computeVertexNormals();
  pennant.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { waveTime: breeze.time, wind: breeze.gust });
    shader.vertexShader =
      'uniform float waveTime,wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=uv.x*11.-waveTime*4.8+uv.y*.85;
      transformed.y+=uv.x*(sin(phase*.63)*.052+.067)*wind;
      transformed.z+=uv.x*(sin(phase)*.112 + cos(phase*2.1)*.039)*wind;
    `,
      );
  };
  pennant.side = T.DoubleSide;

  function land(q, detail, patches) {
    const { x, z, w, d, side } = q;
    blocks.push({ x, z, w, d });
    solid(x, z, w, d, -3, level);
    box(yard, slab, x, -0.595, z, w - 0.08, 3.45, d - 0.08);
    const floor = mesh(yard, floorGeo, pavement(q, random, groundMap), x, level, z, w, d);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    for (let wall = 0; wall < 4; wall++) {
      const edge = group(yard, x, 0, z);
      edge.rotation.y = (wall * Math.PI) / 2;
      const len = wall % 2 ? d : w,
        depth = (wall % 2 ? w : d) / 2,
        count = Math.round(len / 2.4),
        stride = len / count;
      for (let i = 0; i < count; i++) {
        let u = (i + 0.5) * stride - len / 2;
        box(edge, i % 4 === 2 ? slab : stone, u, 0.56, depth - 0.12, stride - 0.017, 1.362, 0.24);
        box(edge, slab, u, 0.06, depth - 0.09, stride - 0.021, 0.38, 0.227);
        box(edge, stone, u, 1.14, depth - 0.12, stride - 0.009, 0.202, 0.292);
        if ((wall === 0 || wall === 2) && Math.abs(u) < 3.35) continue;
        if (i % 5 === 1) {
          mesh(edge, tireGeo, black, u, 0.59, depth + 0.091);
          rod(edge, rope, [u, 1.22, depth], [u, 0.817, depth + 0.182], 0.029);
        }
        for (let j = 0; j < 5; j++) {
          const r = 0.14 + random() * 0.49;
          const o = mesh(
            edge,
            stoneGeo,
            j % 2 ? slab : steel,
            u + (random() - 0.5) * 1.79,
            random() * 0.36 - 0.13,
            depth + 0.043,
            r * 1.42,
            r * 0.94,
            r * 0.65,
          );
          o.rotation.set(random() * 0.5, random(), random() * 1.3);
        }
        if (i === 3 || i === count - 3) {
          for (let s of [-1, 1]) cyl(edge, sienna, u + s * 0.31, 0.55, depth + 0.142, 0.042, 1.72);
          for (let j = 0; j < 6; j++)
            rod(edge, steel, [u - 0.31, j * 0.26, depth + 0.142], [u + 0.31, j * 0.26, depth + 0.142], 0.027);
        }
      }
    }
    // Randomise the verge while keeping all thresholds and the path clear.
    for (let i = 0; i < 305; i++) {
      let u = x + (random() - 0.5) * (w - 1),
        v = z + (random() - 0.5) * (d - 1);
      if (
        Math.abs(u - x) < 2.9 ||
        q.houses.some(([a, b, c, e]) => Math.abs(u - a) < c / 2 + 1.54 && Math.abs(v - b) < e / 2 + 1.54)
      )
        continue;
      if (x === 0 && u < 0 && u > -9 && v < 55) continue;
      const s = 0.33 + random() * 0.78;
      patches.push([u, v, s * 0.87]);
      mesh(detail, clump.geo, clump.mat, u, level + 0.001, v, s, s, s).rotation.y = random() * 6.28;
      for (let j = 0; j < 3; j++) {
        const r = 0.052 + random() * 0.146;
        mesh(
          detail,
          stoneGeo,
          slab,
          u + random() - 0.5,
          level,
          v + random() - 0.5,
          r,
          r * 0.54,
          r * 0.82,
        ).rotation.y = random() * 6.28;
      }
    }

    const start = z + (side * d) / 2,
      mid = start + side * 5;
    blocks.push({ x, z: mid, w: 5, d: 10 });
    solid(x, mid, 5, 10, -1.1, 0.7);
    for (let j = 0; j < 36; j++) {
      const zz = start + (side * (j + 0.5) * 10) / 36;
      box(yard, boards, x, 0.604, zz, 5, 0.192, 0.269);
      if (j % 2 === 0)
        for (let s of [-1, 1])
          for (let a of [0, 1])
            box(detail, steel, x + s * 2.26, 0.704, zz + (a - 0.5) * 0.144, 0.027, 0.013, 0.027);
    }
    for (let s of [-1, 1]) {
      box(yard, black, x + s * 1.83, 0.362, mid, 0.292, 0.357, 9.94);
      for (let j = 0; j < 5; j++) {
        const zz = start + side * (0.5 + j * 2.27);
        cyl(yard, rope, x + s * 2.31, -0.29, zz, 0.181, 1.57);
        cyl(yard, steel, x + s * 2.31, 0.35, zz, 0.194, 0.149);
        mesh(yard, tireGeo, black, x + s * 2.48, 0.261, zz).rotation.y = Math.PI * 0.5;
      }
      for (const j of [1.37, 9.48]) {
        const u = x + s * 2.36,
          v = start + side * j;
        box(yard, black, u, 0.732, v, 0.28, 0.064, 0.395);
        cyl(yard, steel, u, 0.853, v, 0.102, 0.19);
        cyl(yard, ochre, u, 0.958, v, 0.141, 0.05);
        solid(u, v, 0.28, 0.38, 0.7, 0.983);
      }
      // Low coil of hawser at the landward cleat, away from the boarding point.
      if (s < 0) {
        const u = x + s * 2.07,
          v = start + side * 1.94;
        for (let j = 0; j < 5; j++) {
          const r = 0.63 + j * 0.153;
          mesh(detail, tireGeo, rope, u, 0.727, v, r, r, 0.226).rotation.x = -Math.PI * 0.5;
        }
        rod(detail, rope, [u, 0.728, v], [x + s * 2.36, 0.811, start + side * 1.37], 0.026);
      }
      for (let j of [2, 7]) box(yard, ochre, x + s * 2.24, 0.705, start + side * j, 0.145, 0.012, 1.35);
    }
    for (let j = 0; j < 3; j++) {
      const zz = start + side * (j + 0.5) * 0.36,
        h = level - (j + 1) * 0.1375;
      box(yard, boards, x, (h + 0.7) / 2, zz, 4.98, h - 0.7, 0.357);
      box(yard, steel, x, h - 0.018, zz + side * 0.15, 4.96, 0.049, 0.069);
      solid(x, zz, 5, 0.36, 0.7, h);
    }
    return floor.material.map;
  }

  function tree(x, z, h, detail) {
    trees.push(v(x, level + h * 0.71, z));
    const r = h * 0.013;
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4 + x,
        ux = Math.cos(a),
        uz = Math.sin(a);
      const stone = mesh(
        detail,
        stoneGeo,
        rope,
        x + ux * 0.36,
        level,
        z + uz * 0.36,
        0.81,
        0.12 + j * 0.024,
        0.65,
      );
      stone.rotation.y = -a;
      rod(detail, bark, [x, level + 0.28, z], [x + 0.69 * ux, level - 0.026, z + 0.69 * uz], r * 0.53);
    }
    cyl(yard, bark, x, level + h * 0.232, z, r, h * 0.464);
    solid(x, z, r * 2, r * 2, level, level + h * 0.46);
    for (let j = 0; j < 10; j++) {
      const a = j * 2.4,
        y = level + h * (0.22 + j * 0.024);
      rod(
        yard,
        bark,
        [x, y, z],
        [x + h * 0.083 * Math.cos(a), y + h * 0.188, z + h * 0.076 * Math.sin(a)],
        r * 0.29,
      );
      const spot = mesh(
        detail,
        stoneGeo,
        black,
        x + r * 0.932 * Math.cos(a),
        level + h * j * 0.028 + 0.27,
        z + r * 0.932 * Math.sin(a),
        r * 1.24,
        0.064,
        r * 0.35,
      );
      spot.rotation.y = Math.PI * 0.5 - a;
    }
    const a = random() * 3,
      mat = birch[Math.floor(random() * 3)];
    for (let j = 0; j < 3; j++) {
      const card = mesh(yard, branchPlane, mat, x, level + h * 0.5, z, h * 0.676, h, h * 0.44);
      card.rotation.y = a + (j * Math.PI) / 3;
    }
    for (let j = 0; j < 11; j++) {
      const a = j * 2.4;
      mesh(
        detail,
        clump.geo,
        clump.mat,
        x + Math.cos(a) * 0.54,
        level,
        z + Math.sin(a) * 0.54,
        1,
        1.13,
        1,
      ).rotation.y = a;
    }
  }
  function cable(a, b, sag, r = 0.021) {
    let prev = a;
    for (let i = 1; i <= 12; i++) {
      const f = i / 12;
      const curr = [
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f - 4 * sag * f * (1 - f),
        a[2] + (b[2] - a[2]) * f,
      ];
      rod(yard, black, prev, curr, r);
      prev = curr;
    }
  }
  function lamps(q) {
    const { x, z, d, side } = q;
    const near = z + side * (d / 2 - 1.15),
      far = z - side * (d / 2 - 1.65);
    for (let s of [-1, 1]) {
      const u = x + s * 3.55;
      for (let v of [near, far]) {
        const pole = group(yard, u, level, v);
        solid(u, v, 0.29, 0.29, level, level + 5.3);
        cyl(pole, steel, 0, 2.65, 0, 0.089, 5.3);
        cyl(pole, slab, 0, 0.537, 0, 0.151, 1.074);
        for (let j = 1; j < 4; j++) cyl(pole, j % 2 ? ochre : black, 0, 1 + 0.12 * j, 0, 0.097, 0.12);
        box(pole, rope, 0, 4.86, 0, 1.45, 0.095, 0.132);
        for (let j of [-1, 1]) {
          rod(pole, steel, [0, 4.42, 0], [j * 0.536, 4.86, 0], 0.021);
          cyl(pole, white, 0.58 * j, 4.98, 0, 0.068, 0.158);
        }
        rod(pole, steel, [0, 3.74, 0], [-s * 1.54, 4.17, 0], 0.058);
        rod(pole, steel, [0, 3.12, 0], [-s * 1.18, 4.065, 0], 0.03);
        box(pole, black, -s * 1.48, 4.091, 0, 0.694, 0.151, 0.344);
        box(pole, light, -s * 1.48, 3.997, 0, 0.593, 0.064, 0.28);
        if (v === near) {
          halo(pole, -s * 1.48, 3.984, 0, 1.87, 0xffb248, 0.64);
          mesh(pole, billboard, pennant, s * 0.063, 4.36, 0.033, 1.13, 0.66, 1).rotation.y =
            s < 0 ? Math.PI : 0;
          if (s === 1) {
            const ring = group(pole, 0, 1.29, -side * 0.245);
            mesh(ring, tireGeo, rescue, 0, 0, 0, 1, 1, 0.76);
            for (let k = 0; k < 4; k++) {
              const band = group(ring);
              band.rotation.z = (k + 0.5) * Math.PI * 0.5;
              cyl(band, white, 0.284, 0, 0, 0.116, 0.154).scale.z = 0.09;
            }
            box(pole, steel, 0, 1.49, -side * 0.197, 0.073, 0.063, 0.39);
          }
        }
      }
      cable([u - s * 0.58, 5.06 + level, near], [u - s * 0.58, 5.06 + level, far], 1.13);
      cable([u + s * 0.58, 5.06 + level, near], [u + s * 0.58, 5.06 + level, far], 1.53);
    }
    cable([x - 3.55, 6.48, near], [x + 3.55, 6.48, near], 0.61, 0.019);
    cable([x - 3.55, 6.48, near], [x + 3.55, 6.48, near], 0.82, 0.012);
  }
  function cover(x, z, tall = false) {
    const count = tall ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const cr = group(yard, x, level + i * 0.86, z);
      box(cr, cratePaint, 0, 0.43, 0, 1.36, 0.82, 0.962);
      for (let s of [-1, 1]) {
        box(cr, black, 0, 0.844, 0.315 * s, 1.36, 0.011, 0.019);
        box(cr, steel, 0.345 * s, 0.848, 0, 0.043, 0.019, 0.964);
        box(cr, white, -0.343 * s, 0.59, 0.483 * s, 0.224, 0.129, 0.009);
        for (let j = 0; j < 3; j++)
          box(cr, black, -0.34 * s, 0.627 - 0.036 * j, 0.489 * s, 0.171 - j * 0.03, 0.013, 0.006);
      }
      for (let a of [-1, 1]) {
        box(cr, wood, 0.58 * a, 0.429, 0, 0.091, 0.855, 1.015);
        box(cr, wood, 0, 0.429, 0.47 * a, 1.281, 0.083, 0.051).rotation.z = a * 0.52;
        for (let h of [0.072, 0.78]) box(cr, rope, 0, h, 0.481 * a, 1.352, 0.099, 0.052);
        for (let b of [-1, 1]) box(cr, steel, b * 0.591, 0.441, 0.512 * a, 0.074, 0.83, 0.038);
      }
    }
    solid(x, z, 1.365, 1.056, level, level + count * 0.86);
  }
  function drum(x, z) {
    const h = level + 0.49;
    cyl(yard, sienna, x, h, z, 0.335, 0.98);
    cyl(yard, steel, x, h + 0.485, z, 0.31, 0.024);
    cyl(yard, black, x - 0.213, h + 0.51, z, 0.052, 0.028);
    for (let a of [-0.48, -0.2, 0.2, 0.48]) cyl(yard, steel, x, h + a, z, 0.348, 0.039);
    cyl(yard, white, x, h, z, 0.339, 0.121);
    solid(x, z, 0.675, 0.675, level, h + 0.508);
  }

  // Enamel ferry stops on reused lamp brackets, legible from land and
  // from either vessel. Three colours and both faces use a single draw.
  function ferryStops() {
    const names = ['НИЖНИЙ РЫНОК', 'СУДОВЕРФЬ', 'МАЯК'];
    const panels = canvas(768, 528, (c, w) => {
      for (const [i, name] of names.entries()) {
        const offset = i * 176;
        c.fillStyle = ['#154d43', '#6c2d1b', '#1f415c'][i];
        c.fillRect(0, offset, w, 176);
        c.strokeStyle = '#e7d6ad';
        c.lineWidth = 4;
        c.strokeRect(9, offset + 9, w - 18, 158);
        c.fillStyle = '#ebd9b1';
        c.fillRect(15, offset + 15, 146, 146);
        c.font = '900 97px Arial';
        c.textAlign = 'center';
        c.fillStyle = ['#154d43', '#6c2d1b', '#1f415c'][i];
        c.fillText('0' + (i + 1), 87, offset + 120);
        c.fillStyle = '#eee2c2';
        c.font = 'bold 31px Arial';
        c.fillText('П  Е  Р  Е  П  Р  А  В  А', 453, offset + 57);
        c.font = '900 76px Arial';
        c.fillText(name, 455, offset + 137, 530);
      }
      for (let i = 0; i < 2880; i++) {
        c.fillStyle = i % 3 ? '#40271965' : '#f6bb7242';
        c.fillRect((i * 71.33) % 763, (i * 32.29) % 521, 2 + (i % 4), 1 + (i % 3));
      }
    });
    const mat = new T.MeshStandardMaterial({
      map: panels,
      emissiveMap: panels,
      emissive: 0x675036,
      roughness: 0.72,
    });
    const pos = [],
      uv = [],
      indices = [];
    for (const [i, q] of quays.entries()) {
      const x = q.x + 4.79,
        z = q.z + q.side * (q.d / 2 - 1.15),
        y = level + 2.827;
      box(yard, steel, x, y, z, 2.202, 0.541, 0.089);
      for (const k of [-1, 1]) box(yard, steel, x - 1.127, y + 0.209 * k, z, 0.261, 0.061, 0.085);
      rod(yard, steel, [x - 1.24, y + 0.918, z], [x + 0.657, y + 0.261, z], 0.024);
      for (const side of [-1, 1]) {
        const j = pos.length / 3;
        for (const [a, b] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          pos.push(x + side * (a - 0.5) * 2.151, y + (b - 0.5) * 0.502, z + side * 0.051);
          uv.push(a, 1 - (i + 0.993 - b * 0.986) / 3);
        }
        indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    mesh(yard, g, mat, 0, 0, 0);
  }

  function market() {
    const m = group(yard, -6, level, 53);
    // Armourer's bench, corrugated back panel, bolt-on canvas awning.
    box(m, wood, 0, 0.52, 0, 4.25, 1.04, 0.628);
    box(m, steel, 0, 1.06, 0, 4.35, 0.075, 0.702);
    solid(-6, 53, 4.35, 0.7, level, level + 1.1);
    box(m, cratePaint, 0, 1.325, -2.4, 4.31, 2.65, 0.139);
    solid(-6, 50.6, 4.31, 0.14, level, level + 2.65);
    for (let j = -16; j <= 16; j++) {
      box(m, cratePaint, 0.128 * j, 1.324, -2.31, 0.063, 2.65, 0.055);
    }
    for (let s of [-1, 1]) {
      for (let z of [-2.27, 0]) {
        cyl(m, steel, 2.087 * s, 1.52, z, 0.065, 3.04);
        solid(-6 + 2.087 * s, 53 + z, 0.14, 0.14, level, level + 3.04);
      }
      rod(m, steel, [2.087 * s, 1.735, 0], [2.087 * s, 2.66, -0.989], 0.033);
      box(m, steel, 1.9 * s, 0.53, 0.331, 0.133, 1.06, 0.062);
      box(m, steel, 0, 0.535 + 0.386 * s, 0.331, 4.28, 0.104, 0.061);
    }
    box(m, sienna, 0, 2.908, -1, 4.73, 0.139, 3.653).rotation.x = 0.173;
    for (let j = -11; j <= 11; j++)
      box(m, sienna, j * 0.204, 2.984, -1, 0.079, 0.072, 3.68).rotation.x = 0.173;
    for (let j = -7; j <= 7; j++) {
      box(m, j % 2 ? sienna : white, j * 0.308, 2.495, 0.77, 0.308, 0.19, 0.044);
    }
    solid(-6, 52, 4.73, 3.65, level + 2.59, level + 3.28);
    box(m, black, 0, 2.99, 0.828, 4.12, 0.919, 0.12);
    const sign = marquee('О Р У Ж И Е', '#612713', '#ffe5a6');
    mesh(m, floorGeo, sign, 0, 2.99, 0.893, 4.02, 0.84);
    // A projecting sign is visible from the road as well as from the counter.
    const bracket = group(m, 2.179, 2.18, 0.156);
    bracket.rotation.y = 0.93;
    rod(m, steel, [2.087, 2.454, 0], [2.48, 2.454, -0.247], 0.046);
    box(bracket, black, 0, 0, 0, 1.357, 0.363, 0.054);
    mesh(bracket, floorGeo, sign, 0, 0, 0.031, 1.286, 0.307);
    for (let x of [-1.62, 1.62]) {
      cyl(m, steel, x, 2.96, 0.964, 0.12, 0.128);
      cyl(m, light, x, 2.849, 0.964, 0.071, 0.123);
      halo(m, x, 2.809, 0.969, 1.18, 0xffb454, 0.66);
    }
    box(m, light, 0, 2.55, -0.14, 1.93, 0.058, 0.062);
    box(m, black, 0, 1.561, -2.214, 3.915, 1.85, 0.129);
    for (let j = 0; j < 5; j++) box(m, steel, 0, 0.805 + j * 0.35, -2.133, 3.811, 0.042, 0.056);
    const display = group(m);
    for (let i = -1; i <= 1; i++) {
      const rack = group(display, i * 1.15, 1.6, -2.031);
      rack.rotation.z = i === 0 ? -0.23 : 0.28;
      const stock = group(rack, i === 0 ? -0.17 : -0.21, 0.02, 0);
      stock.rotation.y = -Math.PI / 2;
      [rifle, shotgun, rifle][i + 1](stock, steel, i > 0 ? black : wood, black, steel);
      for (const x of [-0.3, 0.28]) rod(rack, steel, [x, 0, -0.09], [x, 0, 0.049], 0.009);
      if (i !== 0) {
        const sidearm = group(display, i * 1.15, 1.108, -2.036);
        sidearm.rotation.y = -Math.PI * 0.5;
        pistol(sidearm, steel, wood, black, steel);
      }
    }
    freezeDisplay(display);
    for (let x of [-1.5, -0.98, 1.33]) {
      box(m, cratePaint, x, 1.239, 0, 0.43, 0.274, 0.368);
      box(m, steel, x, 1.38, 0, 0.463, 0.045, 0.392);
      for (let s of [-1, 1]) box(m, black, x + s * 0.145, 1.323, 0.197, 0.052, 0.12, 0.024);
    }
    for (let j = 0; j < 12; j++) cyl(m, ochre, 0.35 + j * 0.042, 1.149, 0.12, 0.017, 0.099);
    for (let j = 0; j < 3; j++)
      box(m, j === 2 ? white : cratePaint, -0.42, 1.132 + j * 0.07, -0.108, 0.421, 0.068, 0.212).rotation.y =
        0.19 * j;
    const lamp = new T.PointLight(0xffb265, 3.1, 4.6, 1.75);
    lamp.position.set(0, 2.385, -0.29);
    m.add(lamp);
    cable([-3.91, 4.239, 53], [-3.55, 6.4, 49.15], 0.64, 0.02);
    cable([-8.087, 3.734, 53], [-3.913, 3.734, 53], 0.259, 0.011);
    for (let i = 1; i < 8; i++) {
      const t = i / 8,
        x = 4.174 * (t - 0.5),
        y = 2.484 - 4 * 0.259 * t * (1 - t);
      cyl(m, black, x, y - 0.049, 0, 0.037, 0.109);
      mesh(m, stoneGeo, light, x, y - 0.142, 0, 0.117, 0.15, 0.117);
    }
    // A water level gauge on the road-facing post and a salvaged service panel.
    box(m, white, 2.151, 0.929, 0, 0.038, 1.833, 0.129);
    for (let j = 0; j < 18; j++)
      box(m, j < 9 ? rescue : black, 2.174, 0.079 + j * 0.1, -0.016, 0.016, 0.037, j % 5 ? 0.054 : 0.109);
    box(m, steel, 2.139, 1.113, -2.192, 0.176, 0.627, 0.497);
    for (let j = 0; j < 7; j++) box(m, black, 2.229, 1.034 + j * 0.043, -2.192, 0.018, 0.022, 0.313);
    for (let j = 0; j < 2; j++)
      rod(m, black, [2.135, 0, -2.11 - j * 0.114], [2.135, 0.894, -2.11 - j * 0.114], 0.024);
  }

  function shipyard() {
    // An abandoned quayside derrick behind the workshops. Its cable hangs
    // above the power lines, well clear of the navigable street.
    const x = -50,
      z = -16.78;
    const derrick = group(yard, x, level, z);
    const arm = group(derrick, 0, 6.26, 0);
    box(derrick, slab, 0, 0.32, 0, 3.18, 0.64, 3.18);
    solid(x, z, 3.18, 3.18, level, level + 0.64);
    cyl(derrick, sienna, 0, 3.22, 0, 0.872, 5.23);
    solid(x, z, 1.78, 1.78, level + 0.64, level + 5.87);
    for (const y of [0.72, 1.68, 5.68]) cyl(derrick, steel, 0, y, 0, 0.936, 0.174);
    cyl(derrick, black, 0, 6, 0, 1.485, 0.392);
    box(arm, sienna, 0, 0, 0, 4.83, 0.38, 3.31);
    box(arm, slab, -2.21, 0.98, 0, 1.743, 1.68, 3.16);
    box(arm, ochre, 0.036, 0.818, 0.955, 1.81, 1.29, 1.196);
    box(arm, black, 0.071, 1.811, 0.955, 1.735, 0.71, 1.167);
    box(arm, steel, 0.071, 2.221, 0.955, 1.948, 0.121, 1.343);
    for (let k = -1; k <= 1; k++) box(arm, ochre, 0.071 + k * 0.824, 1.801, 1.545, 0.064, 0.766, 0.05);
    for (const s of [-1, 1]) {
      rod(arm, sienna, [-1.58, 0.17, s * 0.94], [-0.99, 4.34, s * 0.58], 0.121);
      rod(arm, sienna, [1.36, 0.17, s * 0.89], [-0.99, 4.34, s * 0.58], 0.109);
      rod(arm, black, [-0.99, 4.34, s * 0.58], [10.4, 6.74, s * 0.55], 0.037);
      rod(arm, black, [-0.99, 4.34, s * 0.58], [-2.84, 1.74, s * 0.91], 0.047);
      for (let i = 0; i < 8; i++) {
        const x = 1.6 + i * 1.1,
          y = 0.49 + i * 0.678,
          z = s * 0.55;
        for (let h of [0, 0.83]) rod(arm, ochre, [x, y + h, z], [x + 1.1, y + h + 0.678, z], 0.072);
        rod(arm, sienna, [x, y, z], [x + 1.1, y + 1.508, z], 0.049);
        rod(arm, steel, [x, y, z], [x, y + 0.83, z], 0.04);
        if (s === 1) rod(arm, sienna, [x, y + 0.83, -0.55], [x, y + 0.83, 0.55], 0.046);
      }
      rod(arm, black, [10.4, 6.13, s * 0.29], [10.4, 0.96, s * 0.121], 0.026);
    }
    cyl(arm, black, 10.4, 6.316, 0, 0.528, 1.21).rotation.x = Math.PI / 2;
    box(arm, ochre, 10.4, 1.017, 0, 0.561, 0.719, 0.398);
    mesh(arm, tireGeo, steel, 10.4, 0.436, 0, 0.86, 0.86, 0.7);
    cyl(arm, red, -0.99, 4.511, 0.58, 0.11, 0.185);
    solid(x, z, 4.83, 3.31, level + 5.87, level + 6.46);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.318;
      box(derrick, ochre, Math.cos(a) * 0.878, 1.138, Math.sin(a) * 0.878, 0.042, 0.18, 0.278).rotation.y =
        -a;
    }
  }

  function radio() {
    const mast = group(yard, 30, level, -70);
    box(mast, slab, 0, 0.14, 0, 2.78, 0.28, 2.78);
    solid(30, -70, 2.78, 2.78, level, level + 0.28);
    const corners = (j) => {
      const r = 1.32 - j * 0.091;
      return [
        [r, r],
        [-r, r],
        [-r, -r],
        [r, -r],
      ].map(([x, z]) => [x, 0.28 + j * 2, z]);
    };
    for (let j = 0; j < 12; j++) {
      const col = j % 4 < 2 ? sienna : white;
      const A = corners(j),
        B = corners(j + 1);
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        rod(mast, col, A[k], B[k], 0.074);
        rod(mast, col, A[k], A[n], 0.06);
        rod(mast, col, A[k], B[n], 0.042);
        rod(mast, col, A[n], B[k], 0.042);
      }
    }
    solid(30, -70, 2.62, 2.62, level + 0.28, level + 24.28);
    for (let j of [7.12, 13.1, 19.12]) {
      box(mast, steel, 0, j, 0, 3.32, 0.119, 3.3);
      for (let side of [-1, 1]) {
        cyl(mast, white, side * 1.368, j + 1, 1.036, 0.144, 1.91);
        rod(mast, black, [0, j + 0.35, 0], [side * 2.323, j + 0.887, 0], 0.057);
        cyl(mast, steel, side * 2.323, j + 0.887, 0, 0.044, 2.745);
      }
    }
    cyl(mast, steel, 0, 24.8, 0, 0.084, 1.62);
    for (let z of [-0.22, 0.22]) cable([30 + z, 14.48, -68.62], [34 + z, level + 1.12, -66.28], 0.86, 0.031);
    // Standalone field radio and hand microphone at the water rescue frequency.
    const r = group(yard, 34, level, -66.11);
    box(r, cratePaint, 0, 0.56, 0, 1.59, 1.12, 0.69);
    box(r, steel, 0, 1.115, 0, 1.65, 0.076, 0.76);
    box(r, black, 0, 1.423, 0, 1.005, 0.52, 0.472);
    mesh(r, floorGeo, marquee('СВЯЗЬ   •   16', '#1b3e39', '#c5ffe3'), 0, 1.47, 0.246, 0.731, 0.171);
    mesh(r, floorGeo, marquee('МЧС', '#913016', '#ffe6bc'), 0, 0.747, 0.349, 0.851, 0.227);
    for (let i = -3; i <= 3; i++)
      cyl(r, steel, i * 0.107, 1.287, 0.281, 0.034, 0.074).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) box(r, black, 0, 0.184 + i * 0.027, 0.35, 0.629, 0.015, 0.04);
    cyl(r, steel, -0.459, 2.31, 0, 0.015, 1.572);
    cyl(r, black, -0.459, 1.766, 0, 0.045, 0.245);
    box(r, black, 0.577, 1.284, 0.121, 0.11, 0.258, 0.078).rotation.z = 0.15;
    // A logbook, stub pencil and the operator's coiled microphone lead.
    box(r, wood, -0.648, 1.168, 0.149, 0.264, 0.024, 0.361);
    box(r, white, -0.648, 1.193, 0.149, 0.247, 0.026, 0.343);
    for (let j = 0; j < 9; j++)
      box(r, black, -0.635, 1.208, 0.027 + 0.032 * j, 0.147 + (j % 3) * 0.021, 0.003, 0.004);
    box(r, ochre, -0.741, 1.214, 0.177, 0.012, 0.013, 0.195).rotation.y = -0.08;
    let last = [0.59, 1.198, 0.134];
    for (let j = 1; j <= 24; j++) {
      const t = j / 24;
      const point = [
        0.59 - 0.28 * t + 0.026 * Math.sin(t * 31.4),
        1.198 - 0.038 * Math.sin(t * 3.142) + 0.035 * t,
        0.134 + 0.131 * t + 0.023 * Math.cos(t * 31.4),
      ];
      rod(r, black, last, point, 0.008);
      last = point;
    }
    solid(34, -66.11, 1.65, 0.76, level, level + 1.687);
  }

  // Static frames, beams and props share meshes. Split the fine debris and
  // grasses by island so far shores do not submit geometry no one can see.
  const woods = [
    [
      [8.22, 50.2, 9.2],
      [15.8, 52.28, 6.6],
      [-13.2, 51.22, 9.7],
      [-17.3, 53.58, 6.1],
      [-7, 69.32, 6.18],
      [10, 70, 8.4],
    ],
    [
      [-58, 6, 7.6],
      [-51, 10, 9.1],
      [-59, -15.3, 10.3],
      [-37, 8.58, 7.55],
      [-28, 6.22, 9.78],
      [-41, -16.7, 6.37],
    ],
    [
      [15.8, -55, 8.11],
      [22, -54, 10.4],
      [46, -53.2, 7.68],
      [50.71, -80, 10.56],
      [38, -76, 8.14],
      [21, -79.6, 7.95],
    ],
  ];
  quays.forEach((q, i) => {
    const detail = group(scene);
    const patches = woods[i].map(([x, z]) => [x, z, 1.95]);
    const map = land(q, detail, patches);
    lamps(q);
    for (const [x, z, h] of woods[i]) tree(x, z, h, detail);
    batch(detail);
    detail.traverse((o) => {
      if (o.isMesh) o.castShadow = !!o.material.alphaTest || o.material === clump.mat;
    });
    details.push({ detail, q, map, patches });
  });
  ferryStops();
  market();
  shipyard();
  radio();
  for (const [x, z, tall] of [
    [-4.68, 60, 1],
    [-4.68, 61.13],
    [4.5, 63],
    [4.5, 64.24, 1],
    [6.73, 52],
    [-11, 52.93],
    [-48.3, 7],
    [-49.71, 7, 1],
    [-39, 6, 1],
    [-37.56, 6],
    [-34.22, 9],
    [-51.8, -12.2],
    [-50.35, -12.2, 1],
    [30.1, -56, 1],
    [28.5, -56],
    [39.18, -52],
    [40.62, -52, 1],
    [45, -77, 1],
    [46.45, -77],
  ])
    cover(x, z, tall);
  for (const [x, z] of [
    [5.413, 51.756],
    [6.19, 51.17],
    [-10, 52.8],
    [-10.58, 53.893],
    [-4.437, 62.56],
    [4.12, 61.7],
    [-52.127, 7.17],
    [-50.784, 7.38],
    [-38.777, 6.971],
    [-31.1, 4.45],
    [-54.2, -15],
    [28.33, -54.84],
    [29.09, -54.95],
    [41.91, -52],
    [22, -56.73],
    [18.54, -78.71],
    [44.235, -75.95],
  ])
    drum(x, z);
  for (const { q, map, patches } of details) sediment(q, map, patches, solids);
  batch(yard);
  // batch() moves shared meshes out of their construction frames. Preserve
  // groups anchoring halos, the light and unmerged geometry.
  function prune(parent) {
    for (let i = parent.children.length - 1; i >= 0; i--) {
      const child = parent.children[i];
      if (!child.isGroup) continue;
      prune(child);
      if (!child.children.length) parent.remove(child);
    }
  }
  prune(yard);
  return {
    blocks,
    solids,
    trees,
    tick(t, dt, player) {
      signal.visible = t % 1.8 < 0.19 || (t % 1.8 > 0.36 && t % 1.8 < 0.55);
      led.visible = Math.sin(t * 5.71) > -0.71;
      for (const { detail, q } of details) {
        detail.visible = (player.x - q.x) ** 2 + (player.z - q.z) ** 2 < 54 * 54;
      }
    },
  };
}
