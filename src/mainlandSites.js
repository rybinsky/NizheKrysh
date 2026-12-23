import * as T from 'three';
import { basic, group, mesh, box, cyl, batch, rod, canvas } from './model.js';
import { surface } from './textures.js';
import { sluices } from './spillway.js';
import { landSites } from './geography.js';

const base = 1.25;
const sides = [-1, 1];

function nameplate(name) {
  const map = canvas(768, 128, (c, w, h) => {
    c.fillStyle = '#183c39';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#dbceb4';
    c.lineWidth = 4;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#fff4ca';
    c.font = 'bold 85px Arial';
    c.textAlign = 'center';
    c.fillText(name.toUpperCase(), w / 2, 94, w - 42);
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = i % 2 ? '#10120d6f' : '#cd965c66';
      c.fillRect((i * 5537) % w, (i * i * 7 + i * 19) % h, 1 + (i % 4), 1);
    }
  });
  return new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0x453d28, roughness: 0.74 });
}

function yard(root, geo, [x, z, name], zone, m) {
  const g = group(root, x, base, z);
  g.name = name;
  zone(g, x, z, 390);
  const solid = (u, v, w, d, h, low = 0) =>
    geo.add({ x: x + u, z: z + v, w, d, bottom: base + low, top: base + low + h });
  const put = (mat, u, v, w, d, h, low = 0) => box(g, mat, u, low + h / 2, v, w, h, d);
  function wall(mat, u, v, w, d, h, low = 0) {
    solid(u, v, w, d, h, low);
    return put(mat, u, v, w, d, h, low);
  }
  const line = (mat, a, b, r = 0.053) => rod(g, mat, a, b, r);
  const pipe = (mat, u, v, r, h, low = 0) => cyl(g, mat, u, low + h / 2, v, r, h);
  const { wood, steel, paint, rust, light } = m;
  function plaque(u, v, angle) {
    const b = group(g, u, 0, v);
    b.rotation.y = angle;
    box(b, steel, 0, 2.92, 0, 6.25, 1.13, 0.11);
    mesh(b, new T.PlaneGeometry(6.17, 1.04), nameplate(name), 0, 2.92, 0.058);
    for (const s of sides) {
      box(b, wood, s * 2.61, 1.74, -0.12, 0.16, 3.48, 0.17);
      solid(
        u + s * 2.61 * Math.cos(angle) - 0.12 * Math.sin(angle),
        v - s * 2.61 * Math.sin(angle) - 0.12 * Math.cos(angle),
        0.18,
        0.18,
        3.48,
      );
    }
  }
  if (name === 'Карьер') plaque(-8, 8, -Math.PI / 2);
  else if (name === 'Теплицы') plaque(8, 8, Math.PI / 2);
  else plaque(name === 'Радиоцентр' ? 8 : -8, -7.1, Math.PI);

  // Walk-through timber frames, sheet-metal siding, clerestory and trusses.
  function shed(u, v, w, d, h) {
    const low = h * 0.72;
    for (const s of sides) {
      const e = u + s * w * 0.5;
      wall(paint, e, v, 0.2, d, low);
      for (let i = 0; i <= 6; i++) {
        const a = v - d / 2 + (d * i) / 6;
        wall(wood, e, a, 0.39, 0.39, h);
        put(steel, u, a, w, 0.157, 0.19, h - 0.19);
        line(wood, [e, h, a], [u, h + w * 0.124, a], 0.116);
        line(wood, [e, h - 1, a], [e - s * 1.4, h, a], 0.086);
      }
      put(rust, u + s * w * 0.25, v, w * 0.55, d + 1, 0.22, h + w * 0.062).rotation.z = -s * 0.24;
      solid(u + s * w * 0.25, v, w * 0.53, d + 1, 0.22, h + w * 0.062);
      for (let j = 0; j < 8; j++) put(steel, e, v - d / 2 + (j * d) / 7, 0.24, 0.14, low);
      for (const j of sides) put(light, e - s * 0.43, v + j * d * 0.22, 0.195, 1.2, 0.082, h - 0.42);
    }
  }
  return { g, solid, put, wall, line, pipe, shed, ...m };
}

function sawmill({ g, solid, put, wall, pipe, shed, wood, steel, rust, paint }) {
  shed(0, 17, 15, 20, 5.6);
  for (const sign of sides) {
    const u = sign * 7.49;
    put(steel, u, 6.72, 0.61, 0.33, 1.8);
    for (let j = 0; j < 4; j++) put(paint, u, 6.49, 0.53, 0.12, 0.124, 0.36 + j * 0.37).rotation.z = 0.44;
    put(steel, u, 7, 0.198, 0.29, 2.2, 5.51);
    put(steel, u, 17, 0.194, 20, 0.24, 5.58);
  }
  for (const x of [-15, 14, 21]) {
    const d = x === 14 ? 3 : 5;
    for (let i = 0; i < d; i++)
      for (let j = 0; j < d - i; j++) {
        const u = x + (j - (d - 1 - i) / 2) * 0.76;
        const len = 8 + 0.39 * ((i * 7 + j) % 6);
        const log = cyl(g, wood, u, 0.38 + i * 0.67, 7, 0.38, len);
        log.rotation.x = Math.PI / 2;
        for (const r of [0.34, 0.235, 0.14]) {
          const knot = cyl(
            g,
            r === 0.235 ? wood : 0xc39760,
            u,
            0.38 + i * 0.67,
            7 - len * 0.5 - 0.01 / r,
            r,
            0.024,
          );
          knot.rotation.x = Math.PI / 2;
        }
      }
    solid(x, 7, d * 0.73, 9.4, d * 0.64);
  }
  for (const x of [-4, 4]) {
    wall(steel, x, 15, 2.6, 9, 0.84);
    for (let i = 0; i < 12; i++) cyl(g, rust, x, 0.93, 11 + i * 0.71, 0.12, 2.6).rotation.z = Math.PI / 2;
    wall(paint, x, 16, 0.32, 1.1, 1.35, 0.85);
  }
  for (const x of [-18, -13]) {
    const h = x === -18 ? 21 : 16;
    pipe(rust, x, 21, 0.96, h);
    solid(x, 21, 1.92, 1.92, h);
    for (let i = 0; i < 5; i++) pipe(i % 2 ? rust : paint, x, 21, 1, h * 0.077, h * (0.615 + i * 0.077));
    pipe(steel, x, 21, 1.16, 0.44, h);
  }
}

function depot({ g, wall, put, solid, pipe, shed, paint, steel, rust, wood, signal }) {
  shed(18, 12, 20, 27, 6.72);
  for (const x of [0, 12, 24]) {
    const z = 24;
    for (const s of sides) {
      put(steel, x + s * 0.85, z, 0.101, 38, 0.129);
      put(rust, x + s * 0.85, z, 0.21, 38, 0.047);
    }
    for (let i = 0; i < 50; i++) put(wood, x, z - 18.6 + i * 0.75, 2.86, 0.253, 0.085);
    const trainZ = x === 12 ? 24 : 12;
    const body = x === 0 ? rust : paint;
    wall(steel, x, trainZ, 3.1, 14, 0.41, 0.85);
    solid(x, trainZ, 2.3, 12, 0.92);
    for (const s of sides)
      for (const t of sides) {
        for (const k of [-0.67, 0.67]) {
          const v = trainZ + t * 4.66 + k;
          cyl(g, steel, x + s * 0.88, 0.526, v, 0.436, 0.32).rotation.z = Math.PI / 2;
          cyl(g, rust, x + s * 1.11, 0.526, v, 0.215, 0.17).rotation.z = Math.PI / 2;
        }
      }
    if (x) {
      cyl(g, body, x, 2.72, trainZ, 1.46, 13).rotation.x = Math.PI / 2;
      solid(x, trainZ, 2.84, 13, 2.88, 1.3);
      for (let k = -2; k <= 2; k++)
        cyl(g, steel, x, 2.72, trainZ + 2.71 * k, 1.49, 0.187).rotation.x = Math.PI / 2;
      pipe(steel, x, trainZ, 0.472, 0.431, 4.1);
    } else {
      wall(body, x, trainZ, 3.05, 13, 3.11, 1.27);
      for (const end of sides) {
        const face = trainZ + end * 6.55;
        for (let k = -3; k <= 3; k++) put(steel, x + k * 0.47, face, 0.089, 0.125, 3.18, 1.22);
        for (let k = 0; k < 4; k++) put(steel, x, face, 3.07, 0.137, 0.084, 1.34 + k * 0.96);
        for (const s of sides)
          cyl(g, steel, x + s * 1.03, 1.11, face + end * 0.47, 0.255, 0.58).rotation.x = Math.PI / 2;
        put(paint, x - 0.68, face + end * 0.09, 0.69, 0.046, 0.32, 3.66);
      }
      put(steel, x, trainZ, 3.18, 13.2, 0.24, 4.37);
      for (const s of sides) {
        for (let i = 0; i < 15; i++)
          put(steel, x + s * 1.53, trainZ - 6 + i * 0.86, 0.085, 0.092, 3.07, 1.27);
        put(paint, x + s * 1.55, trainZ, 0.087, 3.85, 2.98, 1.29);
        put(steel, x + s * 1.599, trainZ, 0.071, 0.21, 2.98, 1.29);
      }
    }
  }
  for (const x of [-5, 7]) {
    const z = 5;
    wall(steel, x, z, 0.22, 0.22, 5.94);
    put(steel, x, z - 0.13, 0.84, 0.33, 1.82, 4.48);
    for (const k of [0, 1])
      cyl(g, k ? signal : steel, x, 5 + k * 0.78, z - 0.38, 0.275, 0.31).rotation.x = Math.PI / 2;
  }
}

function quarry({ g, wall, solid, put, line, steel, rust, stone, paint, yellow }) {
  for (let n = 0; n < 4; n++) {
    const h = 3.7 + n * 3.8;
    wall(stone, 26 + n * 5, 5, 5.4, 51, h);
    wall(stone, 13 + n, 30 + n * 5, 41, 5.3, h);
  }
  const rock = new T.DodecahedronGeometry(0.62, 1);
  const vein = surface(1, 0x716657, 0.97, 0.03);
  // Exposed strata overlap the quarry benches. Keep the collision footprint
  // inside the quarry cut, leaving the survey pad and the conveyor clear.
  for (let i = 0; i < 106; i++) {
    const tier = i % 4,
      high = tier * 3.8 + 1.55;
    const slope = 23.9 + tier * 5;
    const along = -17 + ((i * 18.21) % 43);
    const w = 2.75 + Math.cos(i * 1.7),
      d = 3.5 + Math.sin(i * 0.812) * 1.2;
    const x = i % 8 < 4 ? slope : along + 10,
      z = i % 8 < 4 ? along : slope + 3.8;
    mesh(g, rock, i % 5 ? vein : stone, x, high, z, w, 4.7 + 0.9 * Math.sin(i), d).rotation.set(
      i * 0.17,
      i * 0.87,
      i * 0.054,
    );
    if (!tier) solid(x, z, w, d, 3.45);
  }
  for (let i = 0; i < 57; i++) {
    const k = i % 4;
    const h = 2.5 + 1.72 * Math.sin(i * 127.6);
    const a = 24.7 + k * 5,
      b = -4 + ((i * 35.617) % 32);
    const x = i % 2 ? a : b,
      z = i % 2 ? b : a + 4;
    mesh(g, rock, i % 3 ? stone : 0x867965, x, k * 3.7, z, h * 2, h * 2.2, h * 2).rotation.y = i;
    if (!k) solid(x, z, h * 1.5, h * 1.5, h);
  }
  for (const s of sides)
    for (const t of sides) {
      wall(steel, s * 3, 14 + t * 3, 0.34, 0.34, 9.2);
      line(yellow, [s * 3, 0.4, 14 + t * 3], [s * 3, 6, 14 - t * 3], 0.142);
    }
  for (let i = 0; i < 8; i++) {
    const w = 3 + i * 0.81;
    wall(i === 6 ? yellow : rust, 0, 14, w, w, 0.52, 6 + i * 0.52);
  }
  put(steel, 12, 14, 24, 2.2, 0.47, 7.8).rotation.z = 0.264;
  for (const s of sides) {
    put(yellow, 12, 14 + s * 0.94, 24, 0.18, 0.33, 8.24).rotation.z = 0.264;
    wall(steel, 14, 14 + s * 0.94, 0.26, 0.26, 8.48);
  }
  wall(paint, 0, 14, 2, 2, 0.62, 5.4);
}

function garden({ wall, line, put, pipe, solid, paint, glass, steel, wood, moss }) {
  for (const u of [-24, -12, 0]) {
    for (const s of sides) {
      wall(glass, u + s * 4.8, 16, 0.101, 21, 3.8);
      put(glass, u + s * 2.42, 16, 5.19, 21, 0.13, 4.66).rotation.z = -s * 0.36;
      solid(u + s * 2.42, 16, 5.12, 21, 0.13, 4.66);
      wall(wood, u + s * 2.8, 16, 2, 18, 0.67);
      put(moss, u + s * 2.8, 16, 1.86, 17.9, 0.3, 0.66);
      for (let i = 0; i < 11; i++) {
        const z = 5.5 + i * 2.1;
        const x = u + s * 4.8;
        put(paint, x, z, 0.134, 0.121, 3.8);
        line(paint, [x, 3.8, z], [u, 5.61, z], 0.093);
        put(steel, u, z, 9.67, 0.087, 0.089, 3.71);
      }
    }
  }
  for (const z of [17, 23]) {
    pipe(paint, 8, z, 2.18, 4.32);
    solid(8, z, 4.22, 4.22, 4.32);
    for (const j of [0, 1, 2, 3]) pipe(steel, 8, z, 2.23, 0.128, 0.09 + j * 1.35);
  }
}

export function landmarks(root, geo, zone) {
  const m = {
    steel: surface(2, 0xa5a5a1, 0.63, 0.43),
    wood: surface(3, 0xe1b882, 0.88, 0.03),
    paint: surface(1, 0x90a8a0, 0.74, 0.12),
    rust: surface(0, 0x866c4f, 0.79, 0.18),
    yellow: surface(1, 0xf2ae41, 0.67, 0.11),
    stone: surface(1, 0x776956, 0.92, 0.02),
    moss: surface(3, 0x75b94b, 0.97, 0.01),
    glass: new T.MeshStandardMaterial({
      color: 0x84bab0,
      metalness: 0.17,
      roughness: 0.28,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    light: basic(0xffdda0),
    signal: basic(0xef471b),
  };
  const animations = [];
  for (const [id, build] of Object.entries({ mill: sawmill, depot, quarry, garden, radio, dam })) {
    const [name, x, z] = landSites[id];
    const patch = yard(root, geo, [x, z, name], zone, m);
    const moving = new T.Group();
    const tick = build(patch, moving);
    if (tick) animations.push(tick);
    batch(patch.g);
    if (moving.children.length) patch.g.add(moving);
  }
  return (t, p) => animations.forEach((tick) => tick(t, p));
}

// The mast is a navigation aid across the southern lakes. Its air warning
// lamps blink at low power until the operator reconnects the station.
function radio({ g, solid, wall, put, line, pipe, paint, steel, rust, light }) {
  const bulb = basic(0xff3319);
  const at = (k, s, t) => [s * (4.2 - k * 0.33), k * 5, 15 + t * (4.2 - k * 0.33)];
  for (let k = 0; k < 11; k++) {
    const frame = k % 4 < 2 ? paint : rust;
    for (const s of sides)
      for (const t of sides) {
        line(frame, at(k, s, t), at(k + 1, s, t), 0.178);
        line(frame, at(k, s, t), at(k + 1, -s, t), 0.063);
        line(frame, at(k, s, t), at(k + 1, s, -t), 0.063);
        line(frame, at(k, s, t), at(k, -s, t), 0.092);
        if (!k) wall(steel, s * 4.2, 15 + t * 4.2, 1.23, 1.23, 1.22);
      }
    if (k === 7 || k === 10) {
      put(steel, 0, 15, 7.77, 7.77, 0.26, k * 5);
      for (const s of sides) {
        pipe(bulb, s * 3.67, 15, 0.18, 0.56, k * 5 + 0.24);
        const disc = cyl(g, paint, s * 3.69, k * 5 + 2.1, 15, 1.5, 0.59);
        disc.rotation.z = Math.PI / 2;
      }
    }
  }
  solid(0, 15, 8.3, 8.3, 53);
  pipe(steel, 0, 15, 0.26, 7, 55);
  pipe(bulb, 0, 15, 0.31, 0.55, 62);
  for (const x of [14, 22]) {
    wall(paint, x, 14, 6.7, 15, 5.38);
    put(steel, x, 14, 7, 15.4, 0.28, 5.38);
    put(steel, x, 6.43, 2.78, 0.28, 3.01);
    for (const s of sides) {
      put(rust, x + s * 0.63, 6.26, 1.2, 0.17, 2.8);
      put(steel, x + s * 0.2, 6.141, 0.077, 0.11, 0.53, 1.1);
    }
    put(steel, x, 5.87, 3.26, 1.38, 0.154, 3.03);
    for (const s of sides) {
      put(steel, x + s * 1.58, 6.37, 2.96, 0.16, 1.13, 3.51);
      put(light, x + s * 1.58, 6.272, 2.49, 0.054, 0.83, 3.69);
    }
  }
  return (t, p) => {
    const live = !!p.campaign?.done.radio;
    bulb.color
      .setHex(live ? 0x64ffbe : 0xff251a)
      .multiplyScalar(0.35 + 2.1 * Math.max(0, Math.cos(t * 3.2)) ** 6);
  };
}

function dam({ g, wall, put, pipe, steel, stone, yellow, paint, rust, light }, moving) {
  const lift = sluices(moving, { steel, paint, rust });
  const pilots = [basic(0xff472b), basic(0xff472b)];
  wall(stone, 0, 30, 94, 7, 2.19);
  wall(steel, 0, 30, 89, 8, 0.42, 8.73);
  for (let i = -3; i <= 3; i++) {
    const x = i * 14;
    wall(stone, x, 30, 4.56, 12.3, 12.41);
    put(steel, x, 30, 5.19, 12.91, 0.38, 12.41);
    for (const s of sides) put(yellow, x + s * 1.79, 23.71, 0.29, 0.28, 11.9, 0.3);
    for (const side of sides) {
      put(steel, x + side * 0.47, 23.69, 0.09, 0.11, 12);
    }
    for (let k = 0; k < 29; k++) put(steel, x, 23.658, 0.96, 0.101, 0.074, 0.39 * k + 0.28);
    pipe(rust, x, 30, 1.55, 1.48, 12.77);
    pipe(steel, x, 30, 1.65, 0.13, 14.24);
    if (i === 3) continue;
    wall(steel, x + 7, 31.78, 9.55, 0.51, 8.73);
    put(steel, x + 7, 26.57, 9.5, 0.13, 0.29, 2.17);
    put(pilots[Number(i >= 0)], x + 7, 26, 1.37, 0.31, 0.39, 8.68);
  }
  for (const side of sides) {
    const x = side * 21;
    wall(steel, x, 12, 1.72, 1.72, 8.74);
    wall(paint, x, 12, 9.32, 6.9, 4.73, 8.74);
    put(steel, x, 12, 9.71, 7.35, 0.63, 13.35);
    for (let j = -3; j <= 3; j++) put(light, x + j * 1.21, 8.46, 1.03, 0.23, 1.32, 10.96);
    wall(yellow, x, 18, 3.5, 15, 0.36, 8.74);
    for (let k = 0; k < 5; k++) {
      const u = side * (5.7 + k * 3.4);
      wall(stone, u, 7.1, 2.74, 0.74, 0.86);
      put(rust, u, 6.72, 1.27, 0.063, 0.61, 0.107);
      put(paint, u, 6.68, 0.8, 0.044, 0.12, 0.34);
    }
  }
  return (t, p) => {
    if (!g.visible) return;
    lift(t, p, Math.hypot(p.x - g.position.x, p.z - g.position.z) < 165);
    const choice = p.campaign?.done.dam;
    for (const [i, lamp] of pilots.entries()) {
      const open = choice === 'joint' || choice === (i ? 'works' : 'people');
      lamp.color.setHex(open ? 0x57ffd6 : 0xff412a);
    }
  };
}
