import * as T from 'three';
import { group, box, mesh, cyl, rod, canvas, basic, batch, v } from './model.js';
import { photo, surface } from './textures.js';
import { breeze, foliageMotion } from './weather.js';

const hill = 1.25;
const sides = [-1, 1];
const shoulder = (x, z) =>
  Math.abs(z - 90) < 5.7 ||
  Math.abs(x) < 6.9 ||
  (Math.abs(x) < 13 && z > 88 && z < 104) ||
  Math.hypot(Math.abs(x) - 99, z - 90) < 10.4 ||
  (x > 69 && x < 90 && z >= 94 && z < 105);
const harbor = (x, z) => x >= 38 && x <= 58 && z < 81;

// A continuous atlas across all three collision slabs. Texture coordinates
// are in metres so expansion joints and tyre ruts meet at the harbour seam.
function groundMaterial(random, solids) {
  const map = canvas(4096, 1024, (c, w, h) => {
    c.scale(w / 220, h / 44);
    c.translate(110, -72);
    c.fillStyle = '#73664c';
    c.fillRect(-110, 72, 220, 44);
    function disc(x, z, r, color) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, z, r, 0, Math.PI * 2);
      c.fill();
    }
    function stain(x, z, r, color) {
      const g = c.createRadialGradient(x, z, 0, x, z, r);
      g.addColorStop(0, color);
      g.addColorStop(1, '#221c0b00');
      c.fillStyle = g;
      c.fillRect(x - r, z - r, r * 2, r * 2);
    }
    for (let i = 0; i < 670; i++) {
      const x = random() * 220 - 110,
        z = 72 + random() * 44;
      stain(x, z, 1 + random() * 10, i % 4 ? '#364423bc' : '#b69563cf');
    }
    // Gravel verge, old asphalt and arrival aprons.
    for (const border of [1, 0]) {
      const col = border ? '#908474' : '#535552';
      c.fillStyle = col;
      c.fillRect(-110, 85 - border, 220, 10 + 2 * border);
      c.fillRect(-5 - border, 72, 10 + 2 * border, 44);
      c.fillRect(70 - border, 93, 19 + 2 * border, 11 + border);
      c.fillRect(-89 - border, 93, 20 + 2 * border, 15 + border);
      c.fillRect(-54 - border, 93, 22 + 2 * border, 20 + border);
      for (let s of sides) disc(s * 99, 90, 9.8 + border, col);
    }
    for (let i = 0; i < 180; i++)
      stain(
        -106 + random() * 212,
        84 + random() * 12,
        random() * 5.7 + 0.38,
        i % 3 ? '#16161162' : '#b8a89445',
      );
    for (let i = 0; i < 5800; i++) {
      const x = random() * 178 - 89,
        z = 90 + (i % 2 ? 1 : -1) * (4.9 + random() * 1.5);
      c.fillStyle = i % 3 ? '#332f247e' : '#d3c29a87';
      c.fillRect(x, z, 0.04 + random() * 0.27, 0.04 + random() * 0.11);
    }
    c.fillStyle = '#d8cfad9a';
    for (const s of sides) {
      c.fillRect(s * 4.65, 72, 0.133, 12.94);
      c.fillRect(s * 4.65, 95, 0.133, 21);
      for (let i = 0; i < 2; i++) c.fillRect(i ? 5 : -110, 90 + s * 4.59, 105, 0.136);
    }
    c.fillStyle = '#eadbb0aa';
    for (let j = -27; j <= 27; j++) if (Math.abs(j) > 1) c.fillRect(j * 4 - 0.92, 89.91, 1.84, 0.16);
    for (let i = 0; i < 8; i++) c.fillRect(70.37 + i * 2.57, 98.94, 0.132, 4.8);
    c.fillRect(70.37, 103.65, 18.08, 0.122);
    c.fillRect(-4.63, 84.32, 4.65, 0.26);
    for (let j = 0; j < 3; j++) c.fillRect(-0.075, 72.2 + j * 4, 0.15, 1.85);
    for (let i = 0; i < 10; i++) c.fillRect(-4.43 + i * 0.927, 82.17, 0.419, 1.36);
    for (let i = 0; i < 12; i++) c.fillRect(-87.85 + i * 1.4, 96, 0.68, 0.29);
    // Paired dark tracks with a little steering drift. Turning circles retain
    // the crescent marks of trailers swinging around on the wet apron.
    for (const s of sides)
      for (const k of sides) {
        for (let j = 0; j < 920; j++) {
          const x = -110 + j * 0.24,
            z = 90 + s * 2.35 + k * 0.84 + 0.19 * Math.sin(x * 0.27);
          c.fillStyle = 'rgba(19,16,13,' + (0.049 + random() * 0.135) + ')';
          c.fillRect(x, z, 0.21, 0.194);
          c.fillRect(x, z - 0.036, 0.073, 0.264);
        }
        for (let j = 0; j < 94; j++) {
          const z = 72 + j * 0.468,
            x = s * 2.32 + k * 0.8 + 0.11 * Math.cos(z);
          c.fillRect(x, z, 0.17, 0.174);
          c.fillRect(x - 0.045, z, 0.26, 0.061);
        }
        c.lineWidth = 0.213;
        c.strokeStyle = '#1715113f';
        c.beginPath();
        c.arc(s * 99, 90, 6 + k * 0.82, -2.13 + s, 2.047 + s);
        c.stroke();
      }
    for (let j = 0; j < 132; j++) {
      let x = random() * 208 - 104,
        z = 84 + random() * 13;
      c.strokeStyle = '#151c17a8';
      c.lineWidth = 0.021 + random() * 0.05;
      c.beginPath();
      c.moveTo(x, z);
      for (let k = 0; k < 12; k++) {
        x += (random() - 0.39) * 0.71;
        z += random() * 0.52;
        c.lineTo(x, z);
      }
      c.stroke();
    }
    for (let j = 0; j < 17500; j++) {
      c.fillStyle = j % 3 ? '#10131055' : '#e5c0874a';
      c.fillRect(
        random() * 220 - 110,
        72 + 44 * random(),
        0.025 + random() * 0.146,
        0.025 + random() * 0.066,
      );
    }
    for (const b of solids)
      if (b.bottom === hill) {
        const count = Math.ceil(Math.max(b.w, b.d));
        for (let i = 0; i < count; i++) {
          const u = (i + 0.5) / count - 0.5;
          stain(
            b.x + (b.w > b.d ? u * b.w : 0),
            b.z + (b.w > b.d ? 0 : u * b.d),
            0.91 + Math.min(b.w, b.d) * 0.59,
            '#16130ed9',
          );
        }
      }
    const pixels = c.getImageData(0, 0, w, h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const s = (random() - 0.5) * 34;
      for (let k = 0; k < 3; k++) pixels.data[i + k] += s;
    }
    c.putImageData(pixels, 0, 0);
  });
  return gravel(map, 94, 19);
}

export function gravel(map, tilesX, tilesZ) {
  const grit = photo('surfaces', 1).clone();
  grit.wrapS = grit.wrapT = T.MirroredRepeatWrapping;
  grit.repeat.set(tilesX, tilesZ);
  grit.needsUpdate = true;
  const maps = ['leaves_diff', 'leaves_nor_gl', 'leaves_rough'].map((id) => {
    const q = photo(id);
    q.wrapS = q.wrapT = T.RepeatWrapping;
    if (id !== 'leaves_diff') q.colorSpace = T.NoColorSpace;
    return { value: q };
  });
  const m = new T.MeshStandardMaterial({ map, bumpMap: grit, bumpScale: 0.038, roughness: 0.93 });
  m.userData.roadSurface = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rainLevel = breeze.squall;
    [sh.uniforms.forestColor, sh.uniforms.forestNormal, sh.uniforms.forestRough] = maps;
    sh.fragmentShader =
      'uniform sampler2D forestColor,forestNormal,forestRough; uniform float rainLevel;\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     vec3 dirt=texture2D(bumpMap,vBumpMapUv).rgb;
     vec3 dust=texture2D(bumpMap,vBumpMapUv*3.65+dirt.gb*.09).rgb;
     float tint=diffuseColor.g-diffuseColor.b;
     float organic=smoothstep(.008,.05,tint)*(1.-smoothstep(30.,78.,length(vViewPosition)));
     vec2 forestUV=vBumpMapUv*.8+vec2(dirt.g,dirt.r)*.016;
     vec3 leaf=texture2D(forestColor,forestUV).rgb;
     float variation=texture2D(forestRough,forestUV).g;
     float wet=rainLevel*(1.-smoothstep(.24,.57,dirt.g*.61+dust.r*.26));
     diffuseColor.rgb*=mix(.57,1.35,dirt.r)*mix(.65,1.33,dust.r)*(1.-.39*wet);
     diffuseColor.rgb=mix(diffuseColor.rgb,leaf*vec3(.78,.89,.72)*(.53+3.1*diffuseColor.g)*(1.-.42*rainLevel),.8*organic);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     roughnessFactor=mix(mix(.92,.19,wet),variation*(1.-rainLevel*.4),organic);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     #include <normal_fragment_maps>
     vec2 tilt=(texture2D(forestNormal,forestUV).xy*2.-1.)*.73*organic;
     normal=normalize(normal+mat3(viewMatrix)*vec3(tilt.x,0.,-tilt.y));
   `,
        );
  };
  return m;
}

// Curved, root-anchored ribbons. Each tuft shares a gust yet bends outwards
// from separate crowns. Keep the same 90 random draws as the original tuft
// so the road's seeded tree trunks remain in the same places on old saves.
export function grassTuft(random, bloom = false) {
  const xyz = [],
    uv = [],
    colors = [],
    indices = [];
  function point(x, y, z, u, v, r, g, b) {
    xyz.push(x, y, z);
    uv.push(u, v);
    colors.push(r, g, b);
  }
  for (let i = 0; i < 18; i++) {
    const cx = (random() - 0.5) * 1.6,
      cz = (random() - 0.5) * 1.6;
    const growth = 0.14 + random() * 0.31,
      hue = random(),
      az = random() * Math.PI * 2;
    for (let k = 0; k < 2; k++) {
      const a = az + k * 2.25,
        dx = Math.cos(a),
        dz = Math.sin(a);
      const stem = i % 8 === 1 && !k,
        h = growth * (stem ? 1.52 : k ? 0.78 : 1);
      const w = stem ? 0.006 : 0.011 + hue * 0.005;
      const reach = h * (stem ? 0.24 : 0.53 + hue * 0.37);
      const start = xyz.length / 3;
      for (const side of [-1, 1])
        point(cx + side * w * dz, 0, cz - side * w * dx, side * 0.5 + 0.5, 0, 0.042, 0.048, 0.012);
      for (const side of [-1, 1])
        point(
          cx + dx * reach * 0.26 + side * w * 0.68 * dz,
          h * 0.64,
          cz + dz * reach * 0.26 - side * w * 0.68 * dx,
          side * 0.5 + 0.5,
          h * 0.64,
          0.19 + 0.14 * hue,
          0.238 + 0.069 * hue,
          0.052,
        );
      const x = cx + dx * reach,
        z = cz + dz * reach;
      point(x, h, z, 0.5, h, 0.51 + 0.28 * hue, 0.56 + 0.11 * hue, 0.175);
      indices.push(
        start,
        start + 1,
        start + 2,
        start + 2,
        start + 1,
        start + 3,
        start + 2,
        start + 3,
        start + 4,
      );
      if (!stem) continue;
      const n = start + 5,
        head = bloom ? [1, 0.47, 0.054] : [0.75, 0.54, 0.205];
      const r = bloom ? 0.034 : 0.012;
      for (let l = 0; l < 2; l++) {
        const u = l ? 0 : r,
          v = l ? r : 0;
        point(x - u, h + 0.024, z - v, 0.4, h, ...head);
        point(x + u, h + 0.024, z + v, 0.6, h, ...head);
        point(x + dx * 0.039, h + (bloom ? 0.045 : 0.093), z + dz * 0.039, 0.5, h + 0.03, ...head);
        indices.push(n + l * 3, n + l * 3 + 1, n + l * 3 + 2, n + l * 3 + 1, n + l * 3, start + 4);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [k, a, n] of [
    ['position', xyz, 3],
    ['uv', uv, 2],
    ['color', colors, 3],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(a, n));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function upland(scene) {
  let seed = 52892;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const root = group(scene),
    yard = group(root),
    trees = [],
    solids = [];
  root.name = 'Южный берег';
  const solid = (x, z, w, d, h, low = 0) =>
    solids.push({ x, z, w, d, bottom: hill + low, top: hill + low + h });
  const blocks = [
    { x: 0, z: 98.5, w: 220, d: 35 },
    { x: -36, z: 76.5, w: 148, d: 9 },
    { x: 84, z: 76.5, w: 52, d: 9 },
  ];
  const stone = surface(1, 0xa39a86, 0.91, 0.01, 0.048),
    steel = surface(2, 0xa4a5a0, 0.56, 0.54),
    wood = surface(3, 0xc49c68, 0.83, 0.06),
    rust = surface(0, 0xe39863, 0.84, 0.24),
    white = surface(1, 0xffefd6, 0.71, 0.1),
    green = surface(1, 0x618077, 0.87, 0.1),
    yellow = surface(1, 0xffb831, 0.65, 0.11),
    lit = basic(0xffd590);
  const plane = new T.BufferGeometry(),
    pos = [],
    uv = [],
    indices = [];
  for (const b of blocks) {
    solids.push({ ...b, bottom: -3, top: hill });
    box(yard, stone, b.x, -0.891, b.z, b.w, 4.25, b.d);
    const start = pos.length / 3;
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ]) {
      const x = b.x + sx * b.w * 0.5,
        z = b.z + sz * b.d * 0.5;
      pos.push(x, hill, z);
      uv.push((x + 110) / 220, (116 - z) / 44);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  plane.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  plane.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  plane.setIndex(indices);
  plane.computeVertexNormals();
  const rock = new T.IcosahedronGeometry(0.5, 0);
  for (let i = 0; i < 188; i++) {
    const x = -109 + random() * 218,
      z = i % 3 ? 115.92 : 72.11;
    if (z > 114 || (z < 74 && (Math.abs(x) < 21 || harbor(x, z)))) continue;
    const r = 0.33 + random() * 1.35;
    mesh(yard, rock, stone, x, 0.29, z, r * 1.86, r, r * 1.19).rotation.y = random() * 6;
  }

  // Open loading bay with a broken saw-tooth roof and fuel tanks.
  const put = (m, x, z, w, h, d, low = 0) => box(yard, m, x, hill + low + h / 2, z, w, h, d);
  function wall(m, x, z, w, h, d, low = 0) {
    put(m, x, z, w, h, d, low);
    solid(x, z, w, d, h, low);
  }
  wall(stone, -43, 114, 22, 5.82, 0.44);
  for (const s of sides) {
    wall(steel, -43 + s * 10.87, 108, 0.37, 5.83, 12);
    wall(green, -43 + s * 7.57, 102, 6.82, 5.48, 0.35);
    for (let k = -12; k <= 12; k++) put(steel, -43 + s * 7.57 + k * 0.262, 101.79, 0.066, 5.5, 0.065);
    put(stone, -43 + s * 7.57, 101.84, 6.85, 0.73, 0.28);
    put(rust, -43 + s * 4.19, 101.88, 0.22, 5.67, 0.23);
    for (let i = 0; i < 5; i++) {
      const x = -43 + s * (5.24 + i * 1.13);
      put(steel, x, 101.724, 1.087, 1.29, 0.085, 3.38);
      put(green, x, 101.664, 0.97, 1.13, 0.065, 3.464);
      put(steel, x, 101.617, 0.059, 1.24, 0.066, 3.411);
    }
  }
  wall(steel, -43, 102, 8.2, 1.32, 0.31, 4.21);
  for (let j = 0; j < 7; j++) put(green, -43, 101.79, 8.19, 0.157, 0.105, 4.21 + j * 0.184);
  for (let i = 0; i < 7; i++) {
    const x = -52.45 + i * 3.15;
    put(steel, x, 108, 0.137, 0.252, 12.64, 5.56);
    if (i !== 2 && i !== 4) {
      put(i === 0 || i === 5 ? rust : green, x, 108, 3.17, 0.14, 12.61, 5.94).rotation.z = 0.22;
      solid(x, 108, 3.17, 12.61, 0.18, 5.91);
    }
  }
  for (const x of [-28, -21]) {
    const h = x === -28 ? 6.47 : 4.28;
    cyl(yard, white, x, hill + h * 0.5, 108, 2.38, h);
    solid(x, 108, 4.53, 4.53, h);
    for (let j = 0; j <= 4; j++)
      cyl(
        yard,
        j === 3 ? rust : steel,
        x,
        hill + 0.091 + (j * (h - 0.15)) / 4,
        108,
        2.419,
        j === 3 ? 0.47 : 0.117,
      );
    cyl(yard, steel, x, hill + h + 0.33, 108, 0.412, 0.71);
    for (let u of sides) put(steel, x + u * 0.31, 105.511, 0.056, h + 0.63, 0.062);
    for (let j = 0; j < Math.floor(h / 0.34); j++)
      put(steel, x, 105.51, 0.621, 0.047, 0.052, j * 0.34 + 0.23);
  }
  for (let k = 0; k < 2; k++) {
    const x = -58 - k * 3;
    const h = 14.6 - k * 3.5;
    cyl(yard, steel, x, hill + h / 2, 111, 0.73, h);
    solid(x, 111, 1.41, 1.41, h);
    for (let j = 0; j < 6; j++)
      cyl(yard, j % 2 ? rust : white, x, hill + h - 0.67 - j * 1.19, 111, 0.756, 1.18);
    cyl(yard, steel, x, hill + h, 111, 0.89, 0.26);
  }
  function crate(x, z, tall = false) {
    const n = tall ? 2 : 1;
    solid(x, z, 1.62, 1.2, n * 0.93);
    for (let j = 0; j < n; j++) {
      const low = j * 0.93;
      put(j ? wood : green, x, z, 1.54, 0.918, 1.09, low);
      for (const s of sides) {
        put(wood, x + s * 0.69, z, 0.123, 0.93, 1.22, low);
        put(steel, x + s * 0.48, z, 0.042, 0.941, 1.146, low);
        put(wood, x, z + s * 0.558, 1.51, 0.09, 0.072, low + 0.412).rotation.z = s * 0.54;
        put(white, x + 0.241 * s, z + s * 0.589, 0.31, 0.16, 0.016, low + 0.61);
      }
    }
  }
  for (const [x, z, tall] of [
    [-81.9, 98, 1],
    [-77, 102],
    [-71.3, 99, 1],
    [-86, 104],
    [-78, 106],
    [-72, 108, 1],
    [-50.4, 107, 1],
    [-48.7, 107],
    [-37.8, 110],
    [-27.3, 102],
    [87, 107],
    [88.71, 106.55, 1],
  ])
    crate(x, z, tall);
  // Checkpoint on the verge. Leave a wide gap in front of the open gate.
  for (const x of [-85.3, -74.7]) {
    wall(stone, x, 96.45, 5.64, 0.86, 0.64);
    for (let k = -4; k <= 4; k++)
      put(k % 2 ? yellow : steel, x + k * 0.59, 96.117, 0.486, 0.55, 0.051, 0.19).rotation.z = 0.33;
    wall(rust, x, 97.14, 0.18, 4.95, 0.18);
  }
  put(steel, -80, 97.14, 11.1, 0.177, 0.211, 4.66);
  solid(-80, 97.14, 11.1, 0.211, 0.177, 4.66);
  for (const x of [-85, -75]) put(lit, x, 96.936, 0.69, 0.09, 0.322, 4.56);
  wall(green, -84, 110.44, 5.43, 3.12, 3.13);
  put(rust, -84, 110.44, 5.91, 0.24, 3.44, 3.11);
  for (let i = -1; i <= 1; i++) put(steel, -84 + i * 1.46, 108.834, 1.333, 1.26, 0.147, 1.21);
  // Lakeside pull-off, picnic table and open-sided timber sunshade.
  for (const x of [73, 84]) for (const z of [106, 113]) wall(wood, x, z, 0.236, 3.35, 0.236);
  wall(green, 78.5, 109.5, 11.88, 0.173, 8.22, 3.29);
  for (let j = 0; j < 13; j++) put(wood, 73 + j * 0.91, 109.5, 0.084, 0.218, 8.32, 3.17);
  for (const x of [76, 81]) {
    wall(wood, x, 109.55, 2.38, 0.095, 0.93, 0.79);
    for (const s of sides) {
      put(steel, x + s * 0.92, 109.55, 0.086, 0.84, 0.88);
      wall(wood, x, 109.55 + s * 0.918, 2.38, 0.093, 0.418, 0.424);
      for (const k of sides) put(steel, x + k * 0.82, 109.55 + s * 0.918, 0.082, 0.427, 0.23);
    }
  }
  // Direction boards face traffic arriving from the north (+Z travel).
  const plaques = [
    [0, 106.54, 5.16, 13.9, 1.98, '← ДЕПО     ↑ РАДИОЦЕНТР     ЛЕСОПИЛКА →', '#164b48'],
    [-80, 97.01, 4.63, 7.8, 1.123, 'К П П    /    03', '#772f19'],
    [78.5, 105.41, 3.18, 5.45, 0.92, 'СТОЯНКА', '#194547'],
    [-43, 101.56, 5.16, 6.8, 0.902, 'С К Л А Д    12', '#304546'],
  ];
  const signs = canvas(1024, 640, (c, w) => {
    for (const [i, a] of plaques.entries()) {
      c.fillStyle = a[6];
      c.fillRect(0, 160 * i, w, 160);
      c.strokeStyle = '#e7dcc1';
      c.lineWidth = 4;
      c.strokeRect(10, 160 * i + 10, w - 20, 140);
      c.font = 'bold 91px Arial';
      c.fillStyle = '#fff0c9';
      c.textAlign = 'center';
      c.fillText(a[5], w / 2, i * 160 + 112, w - 57);
    }
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = i % 2 ? '#32180076' : '#ffc6975c';
      c.fillRect(random() * w, random() * 640, 1 + random() * 6, 1 + random() * 4);
    }
  });
  const signM = new T.MeshStandardMaterial({
    map: signs,
    emissiveMap: signs,
    emissive: 0x514737,
    roughness: 0.68,
  });
  const signPos = [],
    signUv = [],
    signIx = [];
  for (const [i, [x, z, y, w, h]] of plaques.entries()) {
    put(steel, x, z + 0.09, w + 0.097, h + 0.086, 0.138, y - h * 0.5 - 0.043);
    if (i === 0) {
      for (const s of sides) wall(steel, x + s * 6.76, z + 0.12, 0.155, 5.16, 0.155);
    }
    const j = signPos.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      signPos.push(x + (0.5 - u) * w, hill + y + (v - 0.5) * h, z);
      signUv.push(u, 1 - (i + 0.99 - 0.98 * v) / 4);
    }
    signIx.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.Float32BufferAttribute(signPos, 3));
  sg.setAttribute('uv', new T.Float32BufferAttribute(signUv, 2));
  sg.setIndex(signIx);
  sg.computeVertexNormals();
  mesh(yard, sg, signM, 0, 0, 0);

  // Telegraph line, patched lights and intermittent road barriers.
  for (const s of sides) {
    let last = null;
    for (let i = 0; i < 5; i++) {
      const x = s * (8 + 18 * i),
        z = 83;
      wall(wood, x, z, 0.218, 6.32, 0.218);
      put(steel, x, z, 1.224, 0.124, 0.121, 6.03);
      for (let k of sides) cyl(yard, white, x + k * 0.474, hill + 6.21, z, 0.088, 0.226);
      rod(yard, steel, [x, hill + 4.36, z], [x, hill + 5.08, z + 2.19], 0.061);
      put(steel, x, z + 2.19, 0.454, 0.18, 0.94, 4.942);
      put(lit, x, z + 2.19, 0.366, 0.054, 0.85, 4.912);
      for (let k = 0; k < 4; k++) put(k % 2 ? yellow : steel, x, z, 0.236, 0.163, 0.236, 0.213 * k + 0.34);
      if (last !== null) {
        let prev = [last, hill + 6.24, z];
        for (let k = 1; k <= 10; k++) {
          const t = k / 10;
          const point = [last + (x - last) * t, hill + 6.24 - 4 * t * (1 - t) * (1.24 + 0.09 * i), z];
          rod(yard, steel, prev, point, 0.019);
          prev = point;
        }
      }
      last = x;
    }
    for (let i = 0; i < 17; i++) {
      const x = s * (7.4 + 4.87 * i);
      if ((s > 0 && x > 36 && x < 62) || i % 4 === 0) continue;
      wall(white, x, 84.262, 0.142, 0.881, 0.142);
      put(steel, x, 84.262, 0.149, 0.188, 0.159, 0.544);
      put(yellow, x, 84.343, 0.11, 0.068, 0.018, 0.602);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 7;
      const x = s * (99 + 10.36 * Math.sin(a)),
        z = 90 + 10.36 * Math.cos(a);
      if (Math.abs(z - 90) < 6) continue;
      wall(steel, x, z, 0.256, 0.752, 0.256);
      put(white, x, z, 0.273, 0.271, 0.271, 0.354);
    }
  }
  const foliage = (tint) =>
    foliageMotion(
      new T.MeshStandardMaterial({
        map: photo('birch'),
        color: tint,
        side: T.DoubleSide,
        alphaTest: 0.42,
        roughness: 0.96,
      }),
    );
  const leaf = [foliage(0xc8ad67), foliage(0x849460), foliage(0xe1c592)];
  const branches = new T.PlaneGeometry(1, 1, 4, 7);
  const blades = grassTuft(random);
  const dry = foliageMotion(
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.95 }),
  );
  const clearLand = (x, z, r) =>
    !harbor(x, z) &&
    !shoulder(x, z) &&
    !solids.some(
      (o) => o.top > hill && Math.abs(o.x - x) < o.w * 0.5 + r && Math.abs(o.z - z) < o.d * 0.5 + r,
    );
  function tree(x, z, h) {
    if (!clearLand(x, z, 0.93)) return;
    const r = h * 0.013;
    trees.push(v(x, hill + h * 0.7, z));
    cyl(yard, wood, x, hill + h * 0.245, z, r, h * 0.49);
    solid(x, z, 2 * r, 2 * r, h * 0.49);
    for (let k = 0; k < 3; k++) {
      const a = random() * 6.28;
      rod(
        yard,
        wood,
        [x, hill + h * (0.22 + k * 0.061), z],
        [x + 0.12 * h * Math.cos(a), hill + 0.52 * h, z + 0.12 * h * Math.sin(a)],
        r * 0.37,
      );
    }
    const m = leaf[Math.floor(random() * 3)],
      a = random() * 3;
    for (let k = 0; k < 3; k++)
      mesh(yard, branches, m, x, hill + h * 0.5, z, h * 0.68, h, h * 0.34).rotation.y = a + (k * Math.PI) / 3;
  }
  for (const [x, z] of [
    [-9, 75],
    [10, 75],
    [17, 81],
    [-17, 77],
    [9, 99],
    [-8, 99],
    [68, 104],
    [70, 111],
    [93, 107],
    [100, 109],
    [94, 113],
    [87, 112],
    [-90, 110],
    [-98, 108],
    [-73, 113],
  ])
    tree(x, z, 6.8 + random() * 5);
  for (let i = 0; i < 59; i++) {
    const x = random() * 213 - 106;
    if (i % 2 && Math.abs(x) < 13) continue;
    tree(x, i % 2 ? 74 + random() * 6 : 110 + random() * 4.7, 5.84 + random() * 7.15);
  }
  // Four independent grass patches. A player at the docks cannot see or
  // submit fine gravel at both ends of the highway.
  const details = [];
  for (let n = 0; n < 4; n++) {
    const detail = group(root),
      cx = -82.5 + n * 55;
    for (let i = 0; i < 352; i++) {
      const x = cx + 54 * (random() - 0.5),
        z = 72.65 + random() * 42.7;
      if (!clearLand(x, z, 0.32)) continue;
      const size = 0.39 + random() * 1.04;
      const clump = mesh(detail, blades, dry, x, hill + 0.014, z, size, size, size);
      clump.rotation.y = random() * 6.28;
      clump.castShadow = false;
      for (let k = 0; k < 2; k++) {
        const r = 0.076 + random() * 0.243;
        mesh(
          detail,
          rock,
          stone,
          x + 0.36 * random(),
          hill,
          z - 0.42 * random(),
          r * 1.21,
          r * 0.564,
          r,
        ).castShadow = false;
      }
      if (i % 11 === 1 && (z > 108 || z < 81) && Math.abs(x) > 10) {
        for (let k = 0; k < 2; k++) {
          const shrub = mesh(detail, branches, leaf[1], x, hill + 0.51, z, 1.84, 1.292, 0.827);
          shrub.rotation.set(0, (k * Math.PI) / 2, 0.54 - k * 1.08);
          shrub.castShadow = false;
        }
      }
    }
    batch(detail);
    details.push({ cx, detail });
  }
  mesh(yard, plane, groundMaterial(random, solids), 0, 0, 0).castShadow = false;
  batch(yard);
  return {
    blocks,
    solids,
    trees,
    tick(t, dt, p) {
      for (const { cx, detail } of details) {
        detail.visible = (p.x - cx) ** 2 + (p.z - 94) ** 2 < 63 * 63;
      }
    },
  };
}
