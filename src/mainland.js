import * as T from 'three';
import { canvas, group, mesh, box, batch } from './model.js';
import { photo, surface } from './textures.js';
import { foliageMotion } from './weather.js';
import { gravel, grassTuft } from './upland.js';
import { landRects, landSites, sites, roads, onRoad } from './geography.js';
import { landmarks } from './mainlandSites.js';

const level = 1.25;
function noise(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// One low-frequency satellite layer plus the same metre-scale aggregate
// as the port. Paint every approach before painting the junction markings.
function terrainMap(trees) {
  const random = noise(452);
  return canvas(2560, 1408, (c, w, h) => {
    c.scale(w / 1280, h / 704);
    c.translate(640, 0);
    c.fillStyle = '#7e784e';
    c.fillRect(-640, 0, 1280, 704);
    function stain(x, z, r, tint) {
      const g = c.createRadialGradient(x, z, 0, x, z, r);
      g.addColorStop(0, tint);
      g.addColorStop(1, '#211f1800');
      c.fillStyle = g;
      c.fillRect(x - r, z - r, r * 2, r * 2);
    }
    for (let i = 0; i < 2700; i++) {
      const x = random() * 1280 - 640,
        z = random() * 704;
      stain(x, z, 2 + random() ** 2 * 52, i % 4 ? '#46513080' : '#d5ad7698');
    }
    // Strip fields and vegetable beds around the eastern farming cooperative.
    for (const [x, z, d] of [
      [330, 371, 73],
      [363, 374, 91],
      [322, 464, 83],
      [368, 472, 84],
      [85, 124, 92],
      [132, 124, 83],
    ]) {
      c.fillStyle = '#94653ba6';
      c.fillRect(x, z, 30, d);
      for (let i = 0; i < 19; i++) {
        c.fillStyle = i % 2 ? '#677331c7' : '#575c319d';
        c.fillRect(x + 1.58 * i, z + 1, 1.03, d - random() * 5 - 1);
      }
    }
    for (const [x, z] of trees) {
      stain(x, z, 4.8, '#182a1292');
      stain(x, z, 1.9, '#15180dd5');
    }
    for (const [i, [x, z]] of sites.entries()) {
      stain(x, z, 59, '#bdab8cdd');
      c.fillStyle = '#937e65';
      c.fillRect(x - 27, z - 9, 54, 41);
      c.fillStyle = '#6a665e';
      if (i === 2 || i === 3) c.fillRect(x - 16, z - 7, 32, 7);
      else c.fillRect(x - 7, z - 16, 14, 16);
      // Oil slicks and converging ruts around the loading apron.
      stain(x, z, 2.7, '#171710b5');
      for (const sign of [-1, 1]) {
        stroke([x + sign * 3, z - 8], [x + sign * 3, z + 23], '#e1cd98a8', 0.32);
        stroke([x + sign * 1.2, z - 11], [x + sign * 1.2, z + 20], '#28181351', 0.52);
        for (let j = 0; j < 7; j++)
          stroke([x + sign * 4, z + 1 + j * 2.4], [x + sign * 8, z + 1 + j * 2.4], '#dbbc7b9c', 0.24);
      }
      for (let k = 0; k < 140; k++)
        stain(
          x - 27 + 54 * random(),
          z - 10 + 42 * random(),
          random() * 6,
          k % 3 ? '#28211d61' : '#ddb5856d',
        );
    }
    function stroke(a, b, line, width) {
      c.strokeStyle = line;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(...a);
      c.lineTo(...b);
      c.stroke();
    }
    c.lineCap = 'round';
    for (const [width, color] of [
      [13, '#927f62'],
      [11.1, '#73695a'],
      [10, '#555656'],
    ])
      for (const [x, z, u, v] of roads) stroke([x, z], [u, v], color, width);
    for (const [x, z, u, v] of roads) {
      const l = Math.hypot(u - x, v - z);
      for (let i = 0; i < l / 1.9; i++) {
        const a = random();
        stain(
          x + (u - x) * a + random() * 10 - 5,
          z + (v - z) * a + random() * 10 - 5,
          random() * 3.4,
          '#22191567',
        );
      }
      for (const side of [-1, 1]) {
        for (const d of [1.6, 3.1]) {
          const dx = ((v - z) * d * side) / l,
            dz = ((x - u) * d * side) / l;
          stroke([x + dx, z + dz], [u + dx, v + dz], '#16131043', 0.41);
        }
      }
    }
    for (const [x, z] of [
      [-476, 322],
      [466, 322],
      [-16, 322],
      [22, 614],
    ]) {
      c.fillStyle = '#515253';
      c.fillRect(x - 5, z - 5, 10, 10);
    }
  });
}

function terrain(root, trees) {
  const sides = surface(1, 0x85745d, 0.96, 0.01),
    bank = group(root);
  const pos = [],
    uv = [],
    idx = [];
  for (const b of landRects) {
    const start = pos.length / 3;
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ]) {
      const x = b.x + (sx * b.w) / 2,
        z = b.z + (sz * b.d) / 2;
      pos.push(x, level, z);
      uv.push(0.5 + x / 1280, 1 - z / 704);
    }
    idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
    box(bank, sides, b.x, -0.91, b.z, b.w, 4.25, b.d).castShadow = false;
  }
  batch(bank);
  const ground = new T.BufferGeometry();
  ground.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  ground.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  ground.setIndex(idx);
  ground.computeVertexNormals();
  mesh(root, ground, gravel(terrainMap(trees), 548, 301), 0, 0, 0).castShadow = false;
}

// Keep all trunks in the collision index even beyond visual range. A tree is
// accepted only if the roots are fully on land and clear of a travel lane.
function woodland(geo) {
  const random = noise(28427);
  const trees = [];
  for (const b of landRects) {
    for (let i = 0; i < (b.w * b.d) / 95; i++) {
      const x = b.x + (random() - 0.5) * (b.w - 2),
        z = b.z + (random() - 0.5) * (b.d - 2);
      if (onRoad(x, z, 7.7) || sites.some(([sx, sz]) => Math.abs(x - sx) < 39 && Math.abs(z - sz) < 40))
        continue;
      if ((x > 310 && x < 403 && z > 367 && z < 562) || (x > 79 && x < 166 && z < 222)) continue;
      const patch =
        Math.sin(x * 0.035 + z * 0.012) + Math.cos(z * 0.079 - x * 0.014) + Math.cos(z * 0.036 + x * 0.019);
      if ((patch < -0.25 && random() < 0.84) || !geo.clear(x, level, z, 0.65)) continue;
      const h = 5.2 + random() * 6.6 + Math.max(0, patch) * 1.8;
      const w = h * 0.029;
      trees.push([x, z, h, random() * Math.PI, random()]);
      geo.add({ x, z, w, d: w, bottom: level, top: level + h * 0.59 });
    }
  }
  return trees;
}

function forest(root, trees, zone) {
  const crown = new T.PlaneGeometry(1, 1, 2, 4),
    leaves = foliageMotion(
      new T.MeshStandardMaterial({
        map: photo('birch'),
        side: T.DoubleSide,
        alphaTest: 0.45,
        roughness: 0.96,
      }),
    ),
    bark = new T.CylinderGeometry(0.36, 1, 1, 6, 1, true),
    wood = surface(3, 0x867555, 0.91, 0.04);
  // Three planes per canopy, batched by grove with per-tree autumn colour.
  const clusters = new Map();
  for (const tree of trees) {
    const id = Math.floor(tree[0] / 144) * 16 + Math.floor(tree[1] / 144);
    if (!clusters.has(id)) clusters.set(id, []);
    clusters.get(id).push(tree);
  }
  const obj = new T.Object3D();
  const palette = [0xa6c777, 0xeace9f, 0xc58763, 0x789666, 0xdba446].map((x) => new T.Color(x));
  for (const list of clusters.values()) {
    const canopies = new T.InstancedMesh(crown, leaves, list.length * 3);
    const trunks = new T.InstancedMesh(bark, wood, list.length);
    const g = group(root);
    g.add(canopies, trunks);
    canopies.receiveShadow = canopies.castShadow = trunks.castShadow = trunks.receiveShadow = true;
    for (const [i, [x, z, h, a, tint]] of list.entries()) {
      obj.position.set(x, level + h * 0.26, z);
      obj.scale.set(h * 0.016, h * 0.52, h * 0.016);
      obj.rotation.set(0, a, 0);
      obj.updateMatrix();
      trunks.setMatrixAt(i, obj.matrix);
      obj.position.y = level + h * 0.49;
      obj.scale.set(h * (0.57 + tint * 0.18), h, h * 0.31);
      for (let k = 0; k < 3; k++) {
        obj.rotation.y = a + (k * Math.PI) / 3;
        obj.updateMatrix();
        canopies.setMatrixAt(i * 3 + k, obj.matrix);
        canopies.setColorAt(i * 3 + k, palette[Math.floor(tint * palette.length)]);
      }
    }
    canopies.computeBoundingSphere();
    const { center, radius } = canopies.boundingSphere;
    zone(g, center.x, center.z, 345 + radius);
  }
}

// Only the neighbouring grass cells are populated. Cells are seeded by
// their coordinates and recycled in a fixed pool as the camera travels.
function undergrowth(root, geo) {
  const blades = grassTuft(noise(4351));
  const mat = foliageMotion(
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.95 }),
  );
  const obj = new T.Object3D();
  const size = 46,
    used = new Map(),
    spare = [];
  let lx, lz;
  function place(i, j) {
    const random = noise((i + 66) * 51701 + (j + 23) * 1237);
    const batch = spare.pop() || new T.InstancedMesh(blades, mat, 620);
    if (!batch.parent) root.add(batch);
    batch.count = 0;
    for (let k = 0; k < 620; k++) {
      const x = (i + random()) * size,
        z = (j + random()) * size;
      if (onRoad(x, z, 5.74) || geo.floor(x, z, level + 0.02, 0) !== level || !geo.clear(x, level, z, 0.08))
        continue;
      if (
        (z < 116 && Math.abs(x) < 110) ||
        sites.some(([u, v]) => Math.abs(x - u) < 26 && Math.abs(z - v) < 29)
      )
        continue;
      const scale = 0.46 + random() * 0.95;
      obj.position.set(x, level, z);
      obj.scale.set(scale, scale, scale);
      obj.rotation.y = random() * Math.PI * 2;
      obj.updateMatrix();
      batch.setMatrixAt(batch.count++, obj.matrix);
    }
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
    batch.visible = !!batch.count;
    batch.receiveShadow = true;
    return batch;
  }
  return (p) => {
    const x = Math.floor(p.x / size),
      z = Math.floor(p.z / size);
    if (x === lx && z === lz) return;
    lx = x;
    lz = z;
    for (const [id, cell] of used) {
      if (Math.abs(cell.i - x) <= 1 && Math.abs(cell.j - z) <= 1) continue;
      cell.batch.visible = false;
      spare.push(cell.batch);
      used.delete(id);
    }
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        const id = i * 64 + j;
        if (
          used.has(id) ||
          !landRects.some(
            (b) =>
              Math.abs(b.x - (i + 0.5) * size) < (b.w + size) / 2 &&
              Math.abs(b.z - (j + 0.5) * size) < (b.d + size) / 2,
          )
        )
          continue;
        used.set(id, { i, j, batch: place(i, j) });
      }
  };
}

// Preserve thin lane markings at driving speed, independently of the
// terrain texture's pixel density. Leave gaps at crossing roads.
function markings(root, geo) {
  const stripe = surface(1, 0xe7d8ac, 0.78, 0.08);
  stripe.polygonOffset = true;
  stripe.polygonOffsetFactor = -1;
  stripe.polygonOffsetUnits = -1;
  stripe.userData.roadSurface = true;
  const line = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const verge = group(root),
    metal = surface(2, 0xaaaaaa),
    amber = surface(1, 0xf7bc5b);
  const crossed = (x, z) =>
    [
      [-476, 322],
      [466, 322],
      [-16, 322],
      [22, 614],
    ].some(([u, v]) => Math.abs(x - u) < 6 && Math.abs(z - v) < 6);
  for (const [a, b, c, d] of roads) {
    const length = Math.hypot(c - a, d - b);
    const dx = (c - a) / length,
      dz = (d - b) / length;
    const count = Math.max(1, Math.round(length / 5.7));
    const spacing = length / count;
    for (let i = 0; i < count; i++) {
      const x = a + dx * (i + 0.5) * spacing,
        z = b + dz * (i + 0.5) * spacing;
      if (crossed(x, z)) continue;
      for (const side of [-1, 0, 1]) {
        const u = x + side * dz * 4.58,
          v = z - side * dx * 4.58;
        const dash = mesh(
          verge,
          line,
          stripe,
          u,
          level + 0.004,
          v,
          side ? 0.127 : 0.175,
          1,
          spacing * (side ? 1.003 : 0.44),
        );
        dash.rotation.y = Math.atan2(dx, dz);
        dash.castShadow = false;
        if (!side || i % 4 || length < 16) continue;
        const px = x + side * dz * 6.62,
          pz = z - side * dx * 6.62;
        if (onRoad(px, pz, 5.92) || sites.some(([u, v]) => Math.hypot(px - u, pz - v) < 21)) continue;
        box(verge, stripe, px, level + 0.43, pz, 0.135, 0.86, 0.135);
        box(verge, metal, px, level + 0.59, pz, 0.147, 0.25, 0.147);
        box(verge, amber, px, level + 0.62, pz, 0.153, 0.074, 0.153);
        geo.add({ x: px, z: pz, w: 0.135, d: 0.135, bottom: level, top: level + 0.86 });
      }
    }
  }
  batch(verge);
}

export function mainland(scene, geo) {
  const root = group(scene);
  root.name = 'Южный край';
  for (const b of landRects) geo.add({ ...b, bottom: -3, top: level });
  const zones = [];
  const zone = (g, x, z, range) => zones.push({ g, x, z, r2: range * range });
  const animate = landmarks(root, geo, zone);
  markings(root, geo);
  const trees = woodland(geo);
  terrain(root, trees);
  forest(root, trees, zone);
  const grass = undergrowth(root, geo);
  return (p, t) => {
    for (const { g, x, z, r2 } of zones) g.visible = (p.x - x) ** 2 + (p.z - z) ** 2 < r2;
    grass(p);
    animate(t, p);
    if (!p.campaign?.done.dam) return 0;
    const [, x, z] = landSites.dam;
    const ramp = T.MathUtils.smoothstep(t - (p.campaign.damTime ?? 0), 0, 5);
    return (ramp * 3.2) / (1 + ((p.x - x) ** 2 + (p.z - z - 28) ** 2) / 720);
  };
}
