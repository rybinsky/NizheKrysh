import * as T from 'three';
import { group, box, cyl, rod, mesh, label, batch, basic, ring, TAU } from './model.js';
import { halo, surface, photo } from './textures.js';
import { foliageMotion } from './weather.js';
import { grassTuft } from './upland.js';
import { sites, postSupply } from './campaign.js';
import { islandRects } from './frontier.js';
import { distance } from './route.js';

const deck = 1.25,
  iron = 0x383e40,
  white = 0xe5d9b8,
  ochre = 0xe99637,
  red = 0xb34126;
const signs = [-1, 1];

function dock(p, mat, s, solid) {
  for (const q of islandRects.filter((q) => q.site === s.id)) {
    const pier = q.top < 1,
      x = q.x - s.x,
      z = q.z - s.z;
    const ground = pier ? mat.pier : s.id === 'icebreaker' ? mat.deck : mat.stone;
    const tile = ground.clone();
    tile.map = ground.map.clone();
    tile.map.wrapS = tile.map.wrapT = T.RepeatWrapping;
    tile.map.repeat.set(q.w / 5, q.d / 5);
    tile.map.needsUpdate = true;
    tile.bumpMap = tile.map;
    tile.userData.roadSurface = true;
    box(p, mat.steel, x, q.top - deck - 1.42, z, q.w, 2.65, q.d);
    box(p, tile, x, q.top - deck - 0.052, z, q.w, 0.104, q.d);
  }
  for (const k of signs) {
    for (let i = 0; i < 5; i++) {
      const x = k * 2.25,
        z = 31.28 + i * 2.31;
      cyl(p, mat.pier, x, -0.77, z, 0.137, 1.8);
      cyl(p, i === 4 ? ochre : iron, x, 0.08, z, 0.148, 0.14);
      if (i > 0) ring(p, iron, x, -0.93, z, 0.31, 0.09).rotation.y = Math.PI / 2;
    }
    for (let i = 0; i < 5; i++) box(p, ochre, k * 1.85, -0.54, 32.1 + i * 1.88, 0.115, 0.02, 1.31);
    for (let i = 0; i < 12; i++) box(p, white, k * 1.42, 0.009, 2 + i * 2.5, 0.075, 0.016, 1.1);
    for (let i = 0; i < 7; i++) {
      const x = k * (s.id === 'icebreaker' ? 12.8 : 28.8);
      const z = 29.5 - 9.8 * i;
      if (i === 6 && s.id === 'icebreaker') continue;
      box(p, mat.steel, x, 0.15, z, 0.4, 0.3, 1);
      for (const off of [-0.24, 0.24]) cyl(p, iron, x, 0.34, z + off, 0.123, 0.4);
    }
  }
  for (let i = 0; i < 3; i++) {
    const z = 31.1 + i * 0.24,
      y = -0.09 - i * 0.18;
    box(p, mat.pier, 0, y - 0.08, z, 3.95, 0.16, 0.26);
    solid(0, z, 3.95, 0.26, y, -0.57);
  }
  for (const k of signs) {
    const x = k * 3.8;
    cyl(p, iron, x, 1.8, 29, 0.073, 3.6);
    const colour = k < 0 ? 0xff4922 : 0x45ffd8;
    cyl(p, basic(colour), x, 3.6, 29, 0.114, 0.32);
    halo(p, x, 3.65, 29, 1.42, colour, 0.65);
    solid(x, 29, 0.18, 0.18, 3.6);
  }
}

// An abandoned parabolic tracking dish, with a three-leg feed support.
function observatory(p, m, solid) {
  const base = group(p, 0, 0, -12);
  cyl(base, m.slab, 0, 2.1, 0, 5.4, 4.2);
  cyl(base, m.steel, 0, 4.28, 0, 5.75, 0.36);
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24,
      x = Math.sin(a) * 5.42,
      z = Math.cos(a) * 5.42;
    box(base, i % 4 ? m.glass : iron, x, 2.53, z, 1.31, 1.45, 0.1).rotation.y = a;
    cyl(base, iron, x, 4.92, z, 0.042, 1.12);
  }
  for (const y of [4.85, 5.42]) ring(base, iron, 0, y, 0, 5.42, 0.055).rotation.x = Math.PI / 2;
  solid(0, -12, 9.7, 9.7, 4.6);
  for (const k of signs) {
    for (const j of signs) rod(base, white, [k * 2.3, 4.4, j * 2.4], [k * 1.8, 9.4, 0], 0.34);
    cyl(base, red, k * 2, 9.4, 0, 0.92, 0.93).rotation.z = Math.PI / 2;
  }
  const mount = group(base, 0, 9.42, 0);
  const dish = group(mount);
  dish.rotation.x = 0.82;
  const line = Array.from({ length: 12 }, (_, i) => new T.Vector2(0.72 * i, 0.027 * i * i));
  const face = m.slab.clone();
  face.side = T.DoubleSide;
  face.color.setHex(0xeee2c8);
  mesh(dish, new T.LatheGeometry(line, 48), face, 0, 0, 0);
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24,
      x = Math.sin(a),
      z = Math.cos(a);
    rod(dish, m.steel, [x * 0.55, -0.58, z * 0.55], [x * 7.92, 3.25, z * 7.92], 0.073);
    if (i % 8 === 0) rod(dish, white, [x * 6.8, 2.41, z * 6.8], [0, 6, 0], 0.067);
  }
  ring(dish, white, 0, 3.25, 0, 7.92, 0.123).rotation.x = Math.PI / 2;
  cyl(dish, red, 0, 6.06, 0, 0.48, 1.14);
  batch(mount);
  return mount;
}

function clinic(p, m, solid) {
  // Walk-through ward with narrow beds, a privacy screen and covered arcade.
  function wall(x, z, w, d, h, material = m.slab, base = 0) {
    box(p, material, x, base + h / 2, z, w, h, d);
    solid(x, z, w, d, h + base, base);
  }
  wall(0, -18, 31, 0.34, 4.8);
  wall(0, -10, 32, 17, 0.49, m.steel, 4.8);
  wall(-11, -4, 9, 0.27, 1);
  wall(11, -4, 9, 0.27, 1);
  for (const k of signs) {
    wall(k * 15.39, -11, 0.27, 14, 4.8);
    for (let j = 0; j < 4; j++) {
      const x = k * (3 + 4 * j);
      wall(x, -2.1, 0.34, 0.34, 4.8);
      wall(x, -4.1, 0.22, 0.22, 4.8, m.pier);
      wall(x, -14, 1.55, 3, 0.66, iron);
      box(p, 0x81948a, x, 0.78, -14, 1.58, 0.23, 3);
      box(p, white, x, 0.98, -15.11, 1.11, 0.16, 0.56);
      for (const h of [0.27, 1.22]) box(p, white, x, h, -12.49, 1.65, 0.073, 0.064);
      for (const dx of [-0.77, 0.77]) cyl(p, white, x + dx, 0.62, -12.49, 0.042, 1.26);
      if (j === 2) wall(x + 1.63, -14, 0.086, 3.2, 2.2, 0x6f9684);
      box(p, m.glass, x, 2.95, -17.78, 3.63, 2.7, 0.14);
      for (let q = -1; q <= 1; q++) box(p, white, x + q * 1.26, 2.95, -17.64, 0.061, 2.7, 0.07);
      box(p, m.lamp, x, 4.71, -11, 1.85, 0.09, 0.19);
    }
  }
  wall(0, -3, 31, 0.29, 0.92, m.pier, 3.88);
  box(p, label('САНАТОРИЙ   •   ПРИЁМНЫЙ ПОКОЙ', '#205859'), 0, 4.34, -1.73, 10.4, 0.85, 0.1);
  for (const k of signs) box(p, red, -10, 6.45, -3, k > 0 ? 0.64 : 2.65, k > 0 ? 2.65 : 0.64, 0.36);
}

function icebreaker(p, m, solid) {
  // The bridge and stacks sit on the same deck as the boarding pontoon.
  for (const k of signs) {
    for (const y of [-0.89, -0.32]) box(p, y < -0.6 ? iron : red, k * 13, y, 2, 0.08, 0.58, 58);
    for (let i = 0; i < 20; i++) cyl(p, white, k * 12.7, 0.54, 30 - i * 2.96, 0.054, 1.08);
    for (const y of [0.48, 1.04]) box(p, white, k * 12.7, y, 2, 0.056, 0.056, 57);
    solid(k * 12.7, 2, 0.14, 57, 1.05);
    for (let i = 0; i < 4; i++) {
      const x = k * (4 + i * 2.12);
      box(p, i % 2 ? red : iron, x, -0.53, 31, 2.12, 1.02, 0.08);
    }
    cyl(p, iron, k * 4.9, 7, -19, 1.5, 14);
    cyl(p, red, k * 4.9, 12.12, -19, 1.53, 2.7);
    cyl(p, white, k * 4.9, 12.12, -19, 1.55, 0.58);
    solid(k * 4.9, -19, 2.9, 2.9, 14);
    for (let i = 0; i < 4; i++) {
      const z = 6 + i * 5;
      box(p, m.steel, k * 8, 0.76, z, 5, 1.52, 3.9);
      box(p, red, k * 8, 1.55, z, 5.2, 0.12, 4.08);
      for (let l = 0; l < 11; l++) box(p, iron, k * 8, 1.62, z - 1.84 + l * 0.366, 4.86, 0.024, 0.075);
      solid(k * 8, z, 5.2, 4.08, 1.64);
    }
  }
  for (let i = 0; i < 3; i++) {
    const y = 1.62 + i * 3.27,
      w = i === 2 ? 19 : 15;
    box(p, m.slab, 0, y, -10, w, 3.24, 9);
    box(p, m.steel, 0, y + 1.59, -10, w + 1.7, 0.22, 10.5);
    for (let k = -5; k <= 5; k++) {
      const x = (k * w) / 11;
      box(p, m.glass, x, y + 0.43, -5.43, w / 11 - 0.18, 1.62, 0.16).rotation.x = 0.076;
      box(p, white, x, y + 1.27, -5.23, w / 11, 0.08, 0.42);
    }
  }
  solid(0, -10, 15, 9, 10);
  box(p, label('В Е К Т О Р', '#933b22'), 0, 6.23, -4.58, 7.6, 1.04, 0.17);
  cyl(p, white, 0, 15, -11, 0.22, 11);
  for (const k of signs) rod(p, white, [k * 5.4, 9.74, -11], [0, 18, -11], 0.098);
  for (const y of [13, 16, 18]) box(p, iron, 0, y, -11, 6, 0.14, 0.28);
  halo(p, 0, 20.5, -11, 2, 0xff3919, 0.83);
}

// Shelter belt along the exposed side of the island. The open lane is
// kept clear of trunks, even where the wind bends branches over the path.
function grove(land, s, solid) {
  let seed = s.id === 'clinic' ? 874 : 3594;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const crown = new T.PlaneGeometry(1, 1, 2, 5);
  const bark = surface(3, 0x998479, 0.96);
  const foliage = foliageMotion(
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      map: photo('birch'),
      color: s.id === 'clinic' ? 0xe5b789 : 0x98ac82,
      roughness: 0.96,
      alphaTest: 0.41,
    }),
  );
  const tuft = grassTuft(random);
  const grass = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.98 });
  const crag = new T.DodecahedronGeometry(1, 1);
  const stones = surface(1, 0x686258, 0.91, 0.02);
  for (const k of signs) {
    for (let i = 0; i < 24; i++) {
      const x = k * (16.6 + random() * 10),
        z = -27 + random() * 55,
        h = 5 + random() * 8;
      const tree = group(land, x, 0, z);
      cyl(tree, bark, 0, h * 0.204, 0, h * 0.009, h * 0.42);
      solid(x, z, 0.2, 0.2, h * 0.48);
      for (let j = 0; j < 3; j++)
        mesh(tree, crown, foliage, 0, h * 0.498, 0, h * 0.64, h, 1).rotation.y = i * 2.14 + 1.047 * j;
    }
    for (let i = 0; i < 240; i++) {
      const x = k * (6 + random() * 21),
        z = 3 + random() * 26;
      const h = 0.32 + random() * 0.82;
      mesh(land, tuft, grass, x, 0, z, 1.36, h, 1.36).castShadow = false;
    }
    for (let i = 0; i < 12; i++) {
      const x = k * (30 + random() * 9),
        z = (k < 0 ? -6 : 6) + random() * 22 - 11;
      const h = (s.id === 'clinic' ? 1.8 : 3.6) + random() * 3;
      mesh(land, crag, stones, x, -0.67, z, 3.6, h, 3.2).rotation.y = i;
      solid(x, z, 5.8, 5.3, h - 0.92);
    }
  }
}

function stationArt(scene, s, m, geo) {
  const hub = group(scene, s.x, deck, s.z);
  const solid = (x, z, w, d, top, bottom = 0) =>
    geo.add({ x: s.x + x, z: s.z + z, w, d, top: deck + top, bottom: deck + bottom });
  const panel = group(hub, 0, 0, -0.75);
  if (!s.island) panel.rotation.y = Math.PI;
  solid(0, -0.75, 1.54, 0.72, 1.55);
  box(panel, m.steel, 0, 0.78, 0, 1.5, 1.54, 0.68);
  box(panel, ochre, 0, 1.17, 0.33, 1.45, 0.67, 0.14);
  box(panel, iron, -0.25, 1.18, 0.41, 0.81, 0.49, 0.042);
  for (let j = 0; j < 3; j++) {
    box(panel, m.lamp, -0.35 + j * 0.07, 1.26 - j * 0.065, 0.44, 0.44, 0.01, 0.024);
    cyl(panel, j === 0 ? red : iron, 0.24 + j * 0.16, 1.13, 0.41, 0.058, 0.094).rotation.x = Math.PI / 2;
    box(panel, iron, -0.19, 0.39 + j * 0.09, 0.348, 0.85, 0.045, 0.018);
  }
  for (const k of signs) {
    cyl(panel, iron, k * 0.691, 1.13, -0.34, 0.05, 2.26);
    box(panel, m.pier, k * 0.58, 0.08, 0, 0.24, 0.16, 0.84);
  }
  box(panel, label(s.label.toUpperCase(), '#223b3a'), 0, 2, -0.317, 1.8, 0.4, 0.085);
  cyl(panel, iron, 0.57, 2.09, -0.15, 0.029, 2.15);
  const bulb = basic(0xff9f30);
  cyl(panel, bulb, 0, 2.39, -0.27, 0.098, 0.27);
  const glow = halo(panel, 0, 2.57, -0.27, 1.85, 0xff9f30, 0.71);
  const badge = group(hub, 0, 0.65, s.island ? -0.35 : -1.15);
  const aid = group(badge),
    parts = group(badge);
  for (const k of signs) box(aid, white, 0, 0, 0, k > 0 ? 0.32 : 0.1, k > 0 ? 0.1 : 0.32, 0.025);
  for (let i = 0; i < 3; i++) box(parts, ochre, (i - 1) * 0.15, 0, 0, 0.088, 0.23, 0.03);
  batch(panel);
  let mount;
  if (s.island) {
    const land = group(hub);
    dock(land, m, s, solid);
    if (s.id === 'observatory') mount = observatory(land, m, solid);
    if (s.id === 'clinic') clinic(land, m, solid);
    if (s.id === 'icebreaker') icebreaker(land, m, solid);
    else {
      const rock = new T.DodecahedronGeometry(1, 0);
      const stone = surface(1, 0x585453, 0.94);
      grove(land, s, solid);
      for (let i = 0; i < 60; i++) {
        const x = (i % 2 ? 1 : -1) * (21 + 6 * Math.sin(i * 2.357)),
          z = 27 * Math.cos(i * 0.73);
        const r = 0.4 + Math.sin(i * 1.42) ** 2 * 1.82;
        mesh(land, rock, stone, x, -0.32, z, r, r * 0.72, r * 0.87).rotation.y = i;
        if (r > 1.18) solid(x, z, 1.3 * r, 1.22 * r, r * 0.61 - 0.32);
      }
      for (const [x, z] of [
        [-13, 12],
        [-10, 12],
        [12, 17],
        [11, 14],
      ]) {
        box(land, m.pier, x, 0.64, z, 2.4, 1.28, 1.9);
        for (const k of signs) box(land, iron, x + k * 0.91, 0.65, z, 0.085, 1.32, 1.94);
        solid(x, z, 2.4, 1.3 + 0.6, 1.28);
      }
    }
    if (mount) hub.attach(mount);
    batch(land);
  }
  return (p, t) => {
    const d = distance(p, s);
    hub.visible = d < 430;
    if (!hub.visible) return;
    panel.visible = d < 109;
    const mode = p.campaign.done[s.id];
    badge.visible = !!mode && panel.visible;
    if (badge.visible) {
      const post = postSupply(p, s);
      aid.visible = post.clinic;
      parts.visible = post.stores;
      aid.position.x = post.stores ? -0.22 : 0;
      parts.position.x = post.clinic ? 0.22 : 0;
    }
    const lit = mode ? 0x61ffbd : 0xff9f30;
    glow.material.color.setHex(lit);
    bulb.color.setHex(lit);
    glow.material.opacity = mode ? 0.53 : 0.55 + 0.35 * Math.sin(4 * t);
    if (mount) mount.rotation.y = mode ? Math.sin(t * 0.13) * 1.22 : -0.71;
  };
}

export function outposts(scene, geo) {
  for (const o of islandRects) geo.add(o);
  const materials = {
    pier: surface(3, 0xbcb3a9, 0.73),
    slab: surface(1, 0xd3dbdd, 0.85),
    deck: surface(2, 0xa3b4b8, 0.68),
    stone: surface(1, 0x938d78, 0.97, 0.01),
    steel: surface(2, 0x536567, 0.49, 0.42),
    glass: new T.MeshStandardMaterial({ color: 0x25414e, metalness: 0.56, roughness: 0.21 }),
    lamp: basic(0xffdf9c),
  };
  const models = sites.map((s) => stationArt(scene, s, materials, geo));
  return (p, t) => {
    for (const update of models) update(p, t);
  };
}
