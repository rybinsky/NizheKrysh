import * as T from 'three';

const N = 100,
  cell = 320,
  count = 3,
  tau = 2 * Math.PI;
const clamp = T.MathUtils.clamp;

// Three variations per impact type. All scars share one material and draw.
// The pattern is seeded separately so a restored wall keeps the same marks.
function atlas() {
  const c = globalThis.document?.createElement?.('canvas');
  if (!c) return null;
  c.width = c.height = cell * count;
  const g = c.getContext?.('2d');
  if (!g?.save || !g?.stroke || !g?.arc) return null;
  let seed = 41391;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const jitter = () => random() - 0.5;
  const spot = (x, y, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.fill();
  };
  function chip(path, color, dy) {
    g.fillStyle = color;
    g.beginPath();
    for (const [x, y] of path) g.lineTo(x, y + dy);
    g.closePath();
    g.fill();
  }
  function fracture(x, y, heading, length, weight, branch) {
    let turn = heading;
    const steps = Math.ceil(length / 5);
    for (let i = 0; i < steps; i++) {
      const a = turn + jitter() * 1.8,
        d = length / steps;
      const u = x + Math.cos(a) * d,
        v = y + Math.sin(a) * d;
      if (Math.hypot(u, v) > 148) break;
      const thick = weight * (1 - i / steps) ** 0.67 * (0.62 + random());
      for (let k = 1; k >= 0; k--) {
        const offset = thick * k * 0.63;
        g.lineWidth = Math.max(0.4, thick);
        g.strokeStyle = k ? 'rgba(231,212,176,.59)' : 'rgba(21,17,15,.89)';
        g.beginPath();
        g.moveTo(x + offset, y + offset);
        g.lineTo(u + offset, v + offset);
        g.stroke();
      }
      if (branch && i > 3 && random() < 0.16)
        fracture(
          x,
          y,
          turn + (random() < 0.5 ? -1 : 1) * 0.89,
          length * (0.18 + random() * 0.28),
          weight * 0.45,
          false,
        );
      x = u;
      y = v;
      turn += jitter() * 0.43;
    }
  }
  g.lineCap = 'round';
  for (let type = 0; type < 3; type++)
    for (let variant = 0; variant < count; variant++) {
      const axe = type === 1,
        bullet = type === 2;
      g.save();
      g.translate((variant + 0.5) * cell, (type + 0.5) * cell);
      g.rotate(axe ? [-0.23, 0.113, 0.45][variant] : variant * 0.52);
      const haze = g.createRadialGradient(0, 0, 3, 0, 0, 110);
      haze.addColorStop(0, 'rgba(19,14,10,.85)');
      haze.addColorStop(0.43, 'rgba(46,35,26,.25)');
      haze.addColorStop(1, 'rgba(56,44,29,0)');
      g.fillStyle = haze;
      g.fillRect(-114, -114, 228, 228);
      for (let j = 0; j < 970; j++) {
        const a = random() * tau,
          r = 9 + random() ** 2 * 123;
        spot(
          Math.sin(a) * r,
          Math.cos(a) * r,
          (1 - r / 150) * 3.5 * random() + 0.16,
          j % 3 ? 'rgba(20,16,14,.41)' : 'rgba(222,203,177,.56)',
        );
      }
      const n = axe ? 9 : bullet ? 12 : 5;
      for (let j = 0; j < n; j++) {
        const a = ((j + jitter() * 0.64) / n) * tau;
        fracture(0, axe ? jitter() * 84 : 0, a, 56 + random() * 94, 1.5 + random() * 3, true);
      }
      const rx = axe ? 17 : bullet ? 38 : 31,
        ry = axe ? 69 : bullet ? 37 : 24;
      const lip = [];
      for (let j = 0; j < 45; j++) {
        const a = (j / 45) * tau;
        const r = 1 + jitter() * 0.54;
        lip.push([Math.cos(a) * rx * r, Math.sin(a) * ry * r]);
      }
      chip(lip, 'rgba(240,216,180,.87)', 4);
      chip(lip, '#3d332d', -2);
      chip(lip, '#958778', 1);
      for (let j = 0; j < 380; j++) {
        const a = random() * tau,
          r = Math.sqrt(random());
        spot(
          Math.cos(a) * rx * r,
          Math.sin(a) * ry * r,
          0.35 + random() * 2.76,
          j % 2 ? 'rgba(213,195,168,.61)' : 'rgba(54,44,34,.65)',
        );
      }
      const pit = lip.map(([x, y]) => [x * (axe ? 0.5 : 0.64), y * (axe ? 0.95 : 0.63)]);
      chip(pit, '#61564c', -1);
      chip(pit, bullet ? '#100f0f' : axe ? '#251b17' : '#4a4137', -5);
      for (let i = 0; i < 80; i++) {
        const a = random() * tau,
          r = 0.6 + random() * 0.23;
        spot(
          Math.cos(a) * rx * r,
          Math.sin(a) * ry * r,
          0.16 + random() * 1.44,
          i % 2 ? '#403329' : '#907f6c',
        );
      }
      g.restore();
    }
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Return the incoming slab face. A ray starting inside a collision hull has
// no entry face, so no floating decal should be created.
function faceOf(point, dir, o) {
  if (!o) return null;
  let face = null,
    closest = 0.001;
  const min = [o.x - o.w / 2, o.bottom, o.z - o.d / 2],
    max = [o.x + o.w / 2, o.top, o.z + o.d / 2];
  for (let i = 0; i < 3; i++) {
    const sign = -Math.sign(dir.getComponent(i));
    if (!sign) continue;
    const gap = Math.abs(point.getComponent(i) - (sign > 0 ? max[i] : min[i]));
    if (gap < closest) {
      closest = gap;
      const n = new T.Vector3().setComponent(i, sign);
      const up = i === 1 ? new T.Vector3(0, 0, -1) : new T.Vector3(0, 1, 0);
      const right = new T.Vector3().crossVectors(up, n);
      face = { n, up, right, min, max };
    }
  }
  return face;
}
function fragments(scene, ray) {
  const capacity = 112;
  const mesh = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 0.93 }),
    capacity,
  );
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const chunks = [],
    temp = new T.Object3D(),
    color = new T.Color(),
    delta = new T.Vector3();
  let next = 0;
  function burst(point, n, mode, level) {
    const size = mode === 1 ? 0.028 : mode === 2 ? 0.012 : 0.016;
    const total = mode === 1 ? 15 + level : mode === 2 ? 5 : 7;
    for (let j = 0; j < total; j++) {
      const k = next++ % capacity,
        q = (chunks[k] ??= { velocity: new T.Vector3(), p: new T.Vector3() });
      q.velocity.randomDirection().multiplyScalar(0.67 + Math.random() * 2.17);
      q.velocity.y += 1.12;
      q.velocity.addScaledVector(n, Math.max(0, -q.velocity.dot(n)) + 0.24 + Math.random() * 1.72);
      q.p.copy(point).addScaledVector(n, 0.025);
      q.size = size * (0.38 + Math.random() * 0.8);
      q.life = 0.46 + Math.random() * 0.69;
      q.bounces = 0;
      q.tilt = Math.random() * tau;
      q.hue = [0xd0b799, 0x92806b, 0x635947, 0x504738][j % 4];
    }
  }
  function tick(dt) {
    let i = 0;
    for (const q of chunks) {
      if ((q.life -= dt) <= 0) continue;
      q.velocity.y -= 9.81 * dt;
      delta.copy(q.velocity);
      const len = delta.length() * dt;
      const hit = q.bounces < 2 && len > 0.0001 ? ray(q.p, delta.normalize(), len) : null;
      if (hit) {
        q.p.addScaledVector(delta, hit.distance);
        const face = faceOf(q.p, delta, hit.solid);
        if (!face) {
          q.life = 0;
          continue;
        }
        q.p.addScaledVector(face.n, 0.015);
        q.velocity.reflect(face.n).multiplyScalar(0.36);
        if (++q.bounces === 2) q.velocity.set(0, 0, 0);
      } else if (q.bounces < 2) q.p.addScaledVector(q.velocity, dt);
      const size = q.size * Math.min(1, 6 * q.life);
      temp.position.copy(q.p);
      temp.scale.set(size, 0.46 * size, 0.84 * size);
      temp.rotation.set(q.tilt + q.life * 11, q.tilt * 5, q.life * 19);
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
      mesh.setColorAt(i++, color.set(q.hue));
    }
    mesh.count = i;
    mesh.visible = i > 0;
    if (i) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
  return {
    tick,
    burst,
    clear() {
      chunks.length = next = 0;
      mesh.visible = false;
    },
  };
}
export function scars(scene, ray) {
  const records = [],
    chips = fragments(scene, ray);
  const map = atlas();
  const geo = new T.BufferGeometry(),
    data = {};
  for (const [key, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['uv', 2],
  ]) {
    data[key] = new T.BufferAttribute(new Float32Array(N * 6 * size), size).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(key, data[key]);
  }
  const mat = new T.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.96,
    vertexColors: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    alphaTest: 0.016,
    bumpMap: map,
    bumpScale: 0.019,
  });
  const marks = new T.Mesh(geo, mat);
  scene.add(marks);
  marks.frustumCulled = false;
  marks.visible = false;
  marks.receiveShadow = true;
  const p = new T.Vector3();
  let dirty = false;
  function rebuild() {
    let j = 0;
    for (const r of records) {
      if (r.solid.open) continue;
      const { point, face, level, mode, variant } = r;
      const { up, right, n, min, max } = face;
      const width = [0.25, 0.57, 0.228][mode] * (1 + 0.164 * (level - 1));
      // Clip against the actual slab edges while preserving the texture
      // coordinates, so that a crack never continues across an open window.
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        p.copy(point)
          .addScaledVector(right, x * width * 0.5)
          .addScaledVector(up, y * width * 0.5);
        p.set(clamp(p.x, min[0], max[0]), clamp(p.y, min[1], max[1]), clamp(p.z, min[2], max[2]));
        const u = (p.dot(right) - point.dot(right)) / width + 0.5;
        const v = (p.dot(up) - point.dot(up)) / width + 0.5;
        p.addScaledVector(n, 0.0035);
        data.position.setXYZ(j, p.x, p.y, p.z);
        data.normal.setXYZ(j, n.x, n.y, n.z);
        // Repeated impacts expose darker aggregate under the outer plaster.
        const shade = 1 - (level - 1) * 0.106;
        data.color.setXYZ(j, shade, shade, shade);
        data.uv.setXY(j++, (variant + u) / count, (2 - mode + v) / count);
      }
    }
    for (const key in data) data[key].needsUpdate = true;
    geo.setDrawRange(0, j);
    marks.visible = !!map && j > 0;
    dirty = false;
  }
  function hit(point, dir, solid, tool) {
    if (!solid || solid.open || solid.pane) return;
    const face = faceOf(point, dir, solid);
    if (!face) return;
    const mode = tool === 'axe' ? 1 : tool === 'fists' ? 0 : 2;
    const i = records.findIndex(
      (r) =>
        r.solid === solid &&
        r.face.n.equals(face.n) &&
        r.point.distanceTo(point) < (mode === 2 ? 0.024 : 0.106),
    );
    let record;
    if (i < 0) {
      record = {
        point: point.clone(),
        face,
        solid,
        mode,
        variant: Math.floor(Math.random() * count),
        level: 1,
      };
    } else {
      record = records.splice(i, 1)[0];
      record.level = Math.min(6, record.level + 1);
      if (mode === 1) record.mode = 1;
    }
    records.push(record);
    if (records.length > N) records.shift();
    chips.burst(point, face.n, mode, record.level);
    dirty = true;
  }
  function tick(dt) {
    chips.tick(dt);
    for (const r of records)
      if (r.open !== r.solid.open) {
        r.open = r.solid.open;
        dirty = true;
      }
    if (dirty) rebuild();
  }
  function save() {
    return records.map((r) => [...r.point.toArray(), ...r.face.n.toArray(), r.mode, r.variant, r.level]);
  }
  function restore(data) {
    records.length = 0;
    chips.clear();
    if (Array.isArray(data))
      for (const a of data.slice(-N)) {
        if (!Array.isArray(a) || a.length !== 9 || !a.every(Number.isFinite)) continue;
        const [x, y, z, nx, ny, nz, mode, variant, level] = a;
        if (![0, 1, 2].includes(mode) || ![0, 1, 2].includes(variant) || level < 1 || level > 6) continue;
        const point = new T.Vector3(x, y, z),
          n = new T.Vector3(nx, ny, nz);
        if (![nx, ny, nz].every(Number.isInteger) || n.lengthSq() !== 1) continue;
        const dir = n.clone().negate();
        const solid = ray(point.clone().addScaledVector(n, 0.008), dir, 0.016)?.solid;
        const face = solid && !solid.pane && faceOf(point, dir, solid);
        if (face && face.n.equals(n)) records.push({ solid, point, face, mode, variant, level });
      }
    rebuild();
  }
  return { hit, tick, save, restore };
}
