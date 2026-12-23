import * as T from 'three';
export const TAU = Math.PI * 2,
  v = (...a) => new T.Vector3(...a);
let seed = 321372;
export function roll() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function weather(ctx, w, h, n = 17) {
  const img = ctx.getImageData(0, 0, w, h),
    d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const u = (roll() - 0.5) * n;
    for (let j = 0; j < 3; j++) d[i + j] += u;
  }
  ctx.putImageData(img, 0, 0);
}
export function label(s, bg = '#184249', fg = '#f6dfaa', ratio = 4) {
  return basic(
    canvas(128 * ratio, 128, (p, w, h) => {
      p.fillStyle = bg;
      p.fillRect(0, 0, w, h);
      p.fillStyle = fg;
      p.font = 'bold 82px Arial';
      p.textAlign = 'center';
      p.fillText(s, w / 2, 94, w - 26);
      weather(p, w, h, 21);
    }),
  );
}
const materials = new Map();
function mat(m) {
  if (m.isMaterial) return m;
  if (!materials.has(m)) materials.set(m, new T.MeshStandardMaterial({ color: m, roughness: 0.84 }));
  return materials.get(m);
}
export const basic = (m) => new T.MeshBasicMaterial(m.isTexture ? { map: m } : { color: m });
export function put(p, o, x, y, z) {
  p.add(o);
  o.position.set(x, y, z);
  return o;
}
export const group = (p, x = 0, y = 0, z = 0) => put(p, new T.Group(), x, y, z);
const block = new T.BoxGeometry(),
  tube = new T.CylinderGeometry(1, 1, 1, 14),
  orb = new T.SphereGeometry(1, 14, 9);
export function mesh(p, g, m, x, y, z, w = 1, h = 1, d = 1) {
  const o = put(p, new T.Mesh(g, mat(m)), x, y, z);
  o.scale.set(w, h, d);
  o.castShadow = !o.material.isMeshBasicMaterial;
  o.receiveShadow = true;
  return o;
}
export const box = (p, m, x, y, z, w, h, d) => mesh(p, block, m, x, y, z, w, h, d);
export const cyl = (p, m, x, y, z, r, h) => mesh(p, tube, m, x, y, z, r, h, r);
export const ball = (p, m, x, y, z, w, h = w, d = w) => mesh(p, orb, m, x, y, z, w, h, d);
export const ring = (p, m, x, y, z, r, s) => mesh(p, new T.TorusGeometry(r, s, 9, 24), m, x, y, z);
export function rod(p, m, a, b, r = 0.04) {
  let A = v(...a),
    B = v(...b),
    c = A.clone().lerp(B, 0.5);
  let o = cyl(p, m, ...c.toArray(), r, A.distanceTo(B));
  o.quaternion.setFromUnitVectors(v(0, 1, 0), B.sub(A).normalize());
  return o;
}
// Combine repeated shapes, including all painted trim, into a handful of GPU calls.
export function batch(root) {
  const list = new Map();
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    let k = o.geometry.id + ':' + o.material.id;
    if (!list.has(k)) list.set(k, []);
    list.get(k).push(o);
  });
  for (let a of list.values()) {
    if (a.length < 2) continue;
    let s = a[0],
      b = new T.InstancedMesh(s.geometry, s.material, a.length);
    a.forEach((o, i) => {
      b.setMatrixAt(i, o.matrixWorld.clone().premultiply(inv));
      o.removeFromParent();
    });
    b.castShadow = s.castShadow;
    b.receiveShadow = true;
    root.add(b);
  }
}
