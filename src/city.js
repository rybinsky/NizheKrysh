import { moorSkiff } from './skiffs.js';
import { tenement, detailStation } from './architecture.js';
import { clearSight } from './camera.js';
import { environment, foliageMotion, breeze } from './weather.js';
import { height } from './hydrodynamics.js';
import { moored, tether } from './contact.js';
import * as T from 'three';
import {
  group,
  box,
  cyl,
  ball,
  rod,
  ring,
  basic,
  batch,
  canvas,
  weather,
  label,
  roll,
  TAU,
  mesh,
} from './model.js';
import { sites, opened } from './route.js';
import { surface, photo, wire, halo } from './textures.js';
function wall(tint) {
  const map = photo('facade');
  const m = new T.MeshStandardMaterial({ map, color: tint, roughness: 0.86, bumpMap: map, bumpScale: 0.096 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying float elevation;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        `
 #include <project_vertex>
 vec4 local=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 local=instanceMatrix*local;
 #endif
 elevation=(modelMatrix*local).y;`,
      );
    Object.assign(sh.uniforms, { dusk: breeze.darkness, seconds: breeze.time });
    sh.fragmentShader =
      'uniform float dusk,seconds;varying float elevation;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
 #include <map_fragment>
 float litWindow=smoothstep(.31,.61,diffuseColor.r-diffuseColor.b);
 float drift=.92+.08*sin(seconds*.73+floor(elevation*.32)*8.);
 totalEmissiveRadiance+=vec3(1.16,.403,.073)*litWindow*(.19+1.96*dusk)*drift;
 diffuseColor.rgb*=mix(vec3(.125,.21,.16),vec3(1.),smoothstep(.02,1.42,elevation+.093*sin(vMapUv.x*219.)));
 `,
      );
  };
  return m;
}
export function district(s) {
  const facade = tenement();
  const rects = [],
    p = group(s),
    walls = ['#ffedce', '#dbd1c3', '#bfd2ce', '#e8b997'].map(wall);
  const stone = surface(1, 0xc1b09a, 0.86, 0.02, 0.056),
    tar = surface(2, 0xa3a8ad, 0.58, 0.24),
    rust = surface(0, 0xab907a, 0.73, 0.1),
    wood = surface(3, 0xc7b697, 0.53, 0.06),
    slate = surface(2, 0x9cc3c7, 0.56, 0.08),
    warm = basic(0xffca78),
    scarlet = surface(0, 0xff9475, 0.52);
  const thin = new T.PlaneGeometry(1, 1, 13, 22),
    seeds = [];
  const foliage = [0xffe2b5, 0xeca05e, 0xa7b871].map(
    (color) =>
      new T.MeshStandardMaterial({
        map: photo('birch'),
        color,
        emissive: color,
        emissiveMap: photo('birch'),
        emissiveIntensity: 0.073,
        side: T.DoubleSide,
        alphaTest: 0.4,
        roughness: 0.91,
      }),
  );
  foliage.forEach(foliageMotion);
  function tree(b, x, h, z, H) {
    b.updateWorldMatrix(true, false);
    seeds.push(new T.Vector3(x, h + H * 0.69, z).applyMatrix4(b.matrixWorld));
    let mat = foliage[Math.floor(roll() * 3)];
    let a = roll() * 2;
    for (let i = 0; i < 2; i++) {
      const crown = mesh(b, thin, mat, x, h + H * 0.475, z, H * 0.69, H, 1);
      crown.rotation.y = a + (i * Math.PI) / 2;
    }
  }
  const bar = surface(2, 0xa09a8d, 0.47, 0.33);
  const rail = (p, x, y, z, w, h) => {
    for (let k = 0; k <= 9; k++) box(p, bar, x - w * 0.5 + (w * k) / 9, y + h * 0.5, z, 0.047, h, 0.047);
    box(p, bar, x, y + h, z, w + 0.09, 0.062, 0.063);
  };

  const block = (x, z, w, d, gate = false) => rects.push({ x, z, w, d, gate });
  function house(x, z, f = 4, rot = false, home = false) {
    let b = group(p, x, 0, z);
    if (rot) b.rotation.y = Math.PI / 2;
    const h = f * 3.15,
      w = 29,
      depth = 13;

    const mat = walls[Math.floor(roll() * 4)];
    if (Math.abs(x) < 105 && Math.abs(z) < 105) {
      mesh(b, facade, mat, 0, h, 0, 1, Math.max(1, (h + 1) / 19.15), 1);
      for (let k of [-1, 1]) {
        const strip = group(b);
        strip.rotation.y = k < 0 ? Math.PI : 0;
        for (let j = 0; j < f; j++) {
          const y = h - j * 3.15 - 0.27;
          box(strip, stone, 0, y, 6.58, 28.94, 0.105, 0.177);
        }
        for (let x0 of [-13.82, 13.82]) {
          for (let j = 0; j < f; j++) {
            cyl(strip, bar, x0, j * 3.15 + 0.88, 6.76, 0.114, 0.225);
          }
          rod(strip, bar, [x0, 0.22, 6.73], [x0, h, 6.73], 0.086);
        }
      }
      if (f < 5) {
        for (let u of [2.4, 3.26]) cyl(b, tar, u, h * 0.5, 7.04, 0.048, h + 1.1);
        for (let j = 0; j < h + 0.56; j += 0.377) rod(b, bar, [2.4, j, 7.04], [3.26, j, 7.04], 0.031);
      }
    } else box(b, mat, 0, h - 10.85, 0, w, 21.7, depth);
    block(x, z, rot ? depth : w, rot ? w : depth);
    box(b, tar, 0, h, 0, w + 0.55, 0.43, depth + 0.6);
    box(b, stone, 0, h + 1, -2, 6, 2, 4);
    box(b, tar, 0, h + 2.07, -2, 6.3, 0.24, 4.3);
    for (let k of [-1, 1]) {
      let x = 10 * k;
      rod(b, tar, [x, h, 1], [x, h + 3.7, 1], 0.061);
      rod(b, tar, [x - 1, h + 3.4, 1], [x + 1, h + 3.4, 1], 0.051);
      for (let j = 0; j < 4; j++)
        rod(b, tar, [x - 0.9 + j * 0.5, h + 3.4, 0.5], [x - 0.9 + j * 0.5, h + 3.4, 1.5], 0.035);
      for (let a of [-1, 1]) {
        for (let j = 0; j < f; j++) {
          let y = h - (j + 1) * 3.15;
          let col = home && k === 1 ? scarlet : j % 3 === 0 ? slate : stone;
          box(b, tar, x, y, a * 7.1, 4.17, 0.19, 1.6);

          const open = (j + k + f) % 3 === 0;
          if (!open) box(b, col, x, y + 0.41, a * 7.85, 4.18, 0.78, 0.12);
          if (f <= 5) rail(b, x, y + (open ? 0.1 : 0.78), a * 7.85, 4.1, open ? 1.04 : 0.36);
          if (roll() < 0.25 && f <= 5) {
            box(b, slate, x, y + 2.1, a * 7.73, 4, 0.065, 0.09);
            for (let u of [-1.95, -0.975, 0, 0.975, 1.95])
              box(b, stone, x + u, y + 2.1, a * 7.73, 0.081, 1.95, 0.091);
            box(b, tar, x, y + 3.05, a * 7.73, 4.1, 0.17, 0.18);
          }

          box(b, tar, x, y + 1.14, a * 7.85, 4.2, 0.065, 0.135);
          for (let u of [-2, 2]) box(b, col, x + u, y + 0.55, a * 7.14, 0.13, 1.07, 1.48);
          if (roll() < 0.5) box(b, 0xc0b9a4, x * 0.58, y + 1.1, a * 6.74, 1.1, 0.67, 0.59);
        }
        cyl(b, slate, k * 14, h * 0.5, a * 6.53, 0.093, h);
      }
    }
    if (home) {
      box(b, label('47', '#9b381e'), 10, 4.3, 7.99, 3.5, 1.88, 0.17);
      box(b, scarlet, 10, 1.25, 7.25, 6, 1.57, 0.22);
      for (let i of [-1, 1]) box(b, warm, 10 + i * 2.4, 2.3, 7.25, 0.24, 0.39, 0.25);
    }

    for (let i = 0; i < (f > 4 ? 2 : 4); i++) {
      if (roll() > 0.21) tree(b, roll() * 25 - 12, h, roll() * 11 - 5, 2.5 + roll() * 6.4);
    }
    if (f <= 4) {
      for (let i of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          let u = roll() * 22 - 11;
          tree(b, u, -1, i * 7.03, 1.4 + roll() * 3.2);
        }
      }
    }
  }
  house(-13, -25, 3, false, true);
  for (let k of [-1, 1]) {
    house(k < 0 ? -23 : 30, 43, k < 0 ? 5 : 3, true);
    house(29 * k, -51, k < 0 ? 3 : 4, true);
    house(31 * k, 90, 3);
    house(93 * k, 34, 6, true);
    house(95 * k, -35, 4, true);
    house(61 * k, -84, 5);
    house(17 * k, -97, 2, true);
    house(90 * k, 95, 7);
    for (let j = -4; j <= 4; j++) {
      house(j * 32, 134 * k, 1 + Math.floor(roll() * 4));
      if (Math.abs(j) < 4) house(137 * k, j * 32, 2 + Math.floor(roll() * 6), true);
    }
  }
  function dock(x, z) {
    block(x, z, 12, 3);
    for (let i = -5; i < 6; i++) box(p, i % 2 ? wood : 0x8e6748, x + i * 1.07, 0.37, z, 1.044, 0.37, 3.1);
    for (let i of [-1, 1]) {
      cyl(p, tar, x + 5 * i, 0.6, z + 0.88, 0.24, 2.4);
      cyl(p, warm, x + 5 * i, 1.81, z + 0.88, 0.234, 0.18);
      for (let k = 1; k <= 3; k++) ring(p, tar, x + i * k * 1.47, 0.31, z + 1.57, 0.36, 0.119);
    }
  }
  dock(-3, -15.2);
  dock(47, -7);
  dock(-62, -7);
  block(-62, -16, 31, 14);
  box(p, rust, -62, 3, -16, 31, 9, 14);
  for (let j = 0; j < 3; j++) {
    let x = -72 + j * 10;
    box(p, tar, x, 3, -8.9, 8, 6, 0.24);
    for (let i = 0; i < 9; i++) box(p, slate, x, i * 0.54, -8.7, 7.85, 0.51, 0.3);
    for (let i = 0; i < 6; i++)
      box(p, i % 3 ? 0x486368 : warm, x - 3.2 + i * 1.28, 5.57, -8.7, 1.2, 1.03, 0.3);
  }
  box(p, tar, -62, 7.48, -16, 32, 0.46, 15);
  box(p, label('Д Е П О', '#852b14'), -62, 8.92, -9, 12, 2.53, 0.33);
  for (let i of [-1, 1]) {
    cyl(p, rust, -62 + i * 11, 10, -19, 1.35, 22);
    for (let j = 0; j < 3; j++) cyl(p, stone, -62 + i * 11, 20 - j * 2, -19, 1.37, 0.94);
  }
  rects.push({ x: 47, z: -18, w: 17, d: 17, radius: 8.6 });
  cyl(p, stone, 47, 6, -18, 8.55, 14);
  cyl(p, slate, 47, 14, -18, 11, 5);
  for (let i = 0; i < 36; i++) {
    let a = (i * TAU) / 36;
    box(p, stone, 47 + Math.cos(a) * 11, 14, -18 + Math.sin(a) * 11, 0.77, 5, 0.77);
  }
  cyl(p, tar, 47, 16.6, -18, 11.4, 0.66);
  box(p, label('А Т С'), 47, 7, -9.43, 8, 2.6, 0.5);
  for (let j = 0; j < 7; j++) {
    let y = 17 + j * 2.1,
      r = 2.65 - j * 0.34,
      r2 = r - 0.34;
    for (let k of [-1, 1]) {
      rod(p, j % 2 ? stone : scarlet, [47 + k * r, y, -18], [47 + k * r2, y + 2.1, -18], 0.17);
      rod(p, scarlet, [47 + k * r, y, -18], [47 - k * r2, y + 2.1, -18], 0.08);
    }
  }
  detailStation(p, { stone, bar, tar, scarlet, warm });
  const lamp = ball(s, basic(0xff3412), 47, 31.85, -18, 0.48);
  // The flood boom moves after the call or after collecting the hydraulic cutter.
  const boom = group(s, 31, 0, 0);
  block(31, 0, 1.2, 22, true);
  for (let i = -10; i <= 10; i++) box(boom, i % 2 ? scarlet : 0xffdd97, 0, 0.72, i, 1.12, 1.27, 1);
  for (let i of [-11, 11]) {
    block(31, i, 2, 2);
    cyl(p, slate, 31, 1, i, 1, 4);
    ball(p, warm, 31, 3, i, 0.27);
  }
  const buoys = [];
  for (let site of sites.slice(3)) {
    let b = group(s, site.x, 0, site.z),
      body = moored(site.x, site.z);
    rects.push(body);
    buoys.push({ b, body });
    ring(b, tar, 0, 0.21, 0, 0.777, 0.082).rotation.x = 1.571;
    halo(b, 0, 2.31, 0, 2.74, 0xff8533, 0.79);
    for (let k of [-1, 1]) rod(b, scarlet, [k * 0.6, 0.89, 0], [0, 2.22, 0], 0.044);
    cyl(b, scarlet, 0, 0.42, 0, 0.77, 1.3);
    cyl(b, 0xe4daba, 0, 1, 0, 0.66, 0.35);
    cyl(b, tar, 0, 1.6, 0, 0.13, 1.4);
    ball(b, warm, 0, 2.3, 0, 0.22);
  }

  const skiffs = [];
  // Human-scale moorings, fishing lamps and the remains of trolleybus lines.
  for (let side of [-1, 1]) {
    const x = side < 0 ? -13.1 : 20.15,
      z = 34;
    const wharf = group(p, x, 0, z);
    const sx = x - side * 3.8,
      sz = side < 0 ? z : z + 4.62;
    block(sx, sz, 1.83, 4.86);
    skiffs.push(moorSkiff(s, sx, sz, side, { wood, bar, tar, warm }));
    block(x, z, 4.4, 14.8);
    box(wharf, tar, 0, 0.46, 0, 4.6, 0.24, 15);
    for (let i = -18; i <= 18; i++) box(wharf, wood, 0, 0.63, 0.4 * i, 4.52, 0.134, 0.382);
    for (let j = -3; j <= 3; j++)
      for (let k of [-1, 1]) {
        cyl(wharf, wood, 2.12 * k, 0.45, j * 2.31, 0.134, 2.78);
        cyl(wharf, tar, 2.12 * k, 1.52, j * 2.31, 0.142, 0.139);
        if (j % 2 === 0) ring(wharf, tar, 2.32 * k, 0.54, 2.31 * j, 0.385, 0.118).rotation.y = Math.PI / 2;
      }
    for (let j of [-5.8, 0, 5.8]) {
      cyl(wharf, wood, -side * 1.93, 2.4, j, 0.098, 3.9);
      rod(wharf, bar, [-side * 1.93, 3.84, j], [side * 4, 5.36, j], 0.082);
      cyl(wharf, warm, -side * 1.93, 3.32, j, 0.115, 0.34);
      halo(wharf, -side * 2.09, 3.32, j, 2.95, 0xff933a, 0.73);
      cyl(wharf, bar, -side * 1.93, 3.55, j, 0.23, 0.118);
    }
    for (let j of [-2.9, 2.9]) box(wharf, rust, 0.94, 4.58, j, 6.15, 0.072, 5.84).rotation.z = side * 0.25;
    for (let j = 0; j < 12; j++)
      box(wharf, wood, roll() * 2 - 1, 0.97, roll() * 11 - 5, 0.93, 0.7, 0.87).rotation.y = roll();
    for (let j of [-1, 1]) tree(wharf, side * 1.8, 0.72, j * 6.5, 8.3 + roll() * 6);
    for (let j of [0, 12, 22]) {
      const u = x - side * 2.6;
      rects.push({ x: u, z: 27 + j, w: 0.31, d: 0.31, radius: 0.155 });
      cyl(p, bar, u, 3.16, 27 + j, 0.132, 7.75);
      rod(p, bar, [u, 6.5, 27 + j], [u - side * 3, 6.5, 27 + j], 0.066);
      rod(p, bar, [u, 5.2, 27 + j], [u - side * 2.3, 6.5, 27 + j], 0.057);
    }
    for (let k of [1.4, 2.7]) {
      let u = x - side * (2.6 + k);
      wire(
        p,
        bar,
        [
          [u, 6.5, 49],
          [u, 5.77, 44],
          [u, 6.5, 39],
          [u, 5.6, 33],
          [u, 6.5, 27],
          [u + side * 1.4, 5.4, 19],
          [side * 18, 8.82, -18],
        ],
        0.027,
      );
    }
  }
  for (let j = 0; j < 3; j++)
    wire(
      p,
      tar,
      [
        [-16, 12, 35 + j * 0.9],
        [-10, 8.8, 34 + j * 0.9],
        [2, 7.09, 32 + j * 0.9],
        [17, 8.1, 34 + j * 0.9],
        [23.6, 9, 35 + j * 0.9],
      ],
      0.025,
    );
  for (let x of [47, -62, -3]) {
    const z = x === -3 ? -14.2 : -6;
    for (let side of [-1, 1]) halo(p, x + side * 5, 1.88, z, 3.6, 0xff9737, 0.8);
  }
  const beacon = halo(s, 47, 31.85, -18, 5.9, 0xff330b, 0.86);
  batch(p);
  batch(boom);
  const outdoors = environment(s, seeds);
  return {
    rects,
    sight: clearSight([p, boom]),
    tick(t, b, dt) {
      outdoors(t, dt, b);
      for (const ride of skiffs) ride(t, dt, b);
      for (let { b: obj, body: o } of buoys) {
        if (t < dt * 1.1) Object.assign(o, moored(o.x, o.z));
        tether(o, dt);
        let x = o.x + o.dx,
          z = o.z + o.dz;
        obj.position.set(x, height(x, z, t), z);
        obj.rotation.z =
          (height(x + 0.4, z, t) - height(x - 0.4, z, t)) / 0.8 + 0.074 * o.vx + o.swing * Math.sin(t * 10);
        obj.rotation.x = (height(x, z - 0.4, t) - height(x, z + 0.4, t)) / 0.8 - 0.074 * o.vz;
      }
      lamp.visible = Math.sin(t * 4) > -0.1;
      beacon.visible = lamp.visible;
      boom.position.y = opened(b) ? -3 : 0;
    },
  };
}
