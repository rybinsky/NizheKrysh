import * as T from 'three';
import { sequence } from './botany.js';
import { autumnLeaf } from './weather.js';
import { stoneSurface } from './banks.js';
import { onRoad } from './geography.js';

// Reuse the same three batches across cell changes. Generate each small
// cluster from its own seed, so moving the window never displaces debris.
export function forestFloor(root, geo) {
  const obj = new T.Object3D(),
    color = new T.Color();
  const make = (g, m, cap) => {
    const mesh = new T.InstancedMesh(g, m, cap);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  };
  const litter = make(
    autumnLeaf().rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.88 }),
    3400,
  );
  const stones = make(new T.DodecahedronGeometry(1, 0), stoneSurface(), 1250);
  const wood = make(
    new T.CylinderGeometry(0.64, 1, 1, 6).rotateX(Math.PI / 2),
    new T.MeshStandardMaterial({ roughness: 0.92 }),
    420,
  );
  const hues = [0xaf6938, 0x884722, 0xc49139, 0x74512b, 0x72512c, 0xbf692a, 0x997627];
  let oldX, oldZ, oldBuild, oldCount;
  function scatter(i, j) {
    const random = sequence((i + 250) * 38565 + (j + 170) * 3761);
    for (let k = 0; k < 72; k++) {
      const x = (i + random()) * 12,
        z = (j + random()) * 12;
      const drift = Math.sin(0.78 * x + 0.38 * z) + Math.cos(0.31 * x - 0.73 * z);
      const type = random(),
        length = 1 + Math.floor(random() * 6);
      const center = geo.relief(x, z);
      if ((z < 116 && Math.abs(x) < 110) || geo.floor(x, z, center + 0.04, 0) !== center) continue;
      const roadside = onRoad(x, z, 6.75);
      if (onRoad(x, z, 4.96) || (!roadside && drift < -0.1 && k % 4)) continue;
      const group = type < (roadside ? 0.71 : 0.24) ? stones : type < 0.86 ? litter : wood;
      const rng = sequence((i + 250) * 10531 + (j + 170) * 56937 + k * 911);
      for (let n = 0; n < (group === wood ? 1 : length); n++) {
        const u = x + (rng() - 0.5) * 1.05,
          v = z + (rng() - 0.5) * 0.86;
        const y = geo.relief(u, v),
          size = rng(),
          yaw = rng() * 6.283;
        const tint = rng();
        if (
          group.count >= group.instanceMatrix.count ||
          geo.floor(u, v, y + 0.23, 0) !== y ||
          !geo.clear(u, y, v, 0.035)
        )
          continue;
        const slopeX = (geo.relief(u + 0.07, v) - geo.relief(u - 0.07, v)) / 0.14;
        const slopeZ = (geo.relief(u, v + 0.07) - geo.relief(u, v - 0.07)) / 0.14;
        obj.rotation.set(-Math.atan(slopeZ), yaw, Math.atan(slopeX), 'ZXY');
        obj.position.set(u, y, v);
        if (group === stones) {
          const r = 0.016 + 0.072 * size ** 3;
          obj.scale.set(r, r * (0.29 + tint * 0.29), r * 0.64);
          color.setRGB(0.71 + tint, 0.66 + tint, 0.62 + tint);
        } else if (group === litter) {
          obj.scale.setScalar(0.063 + 0.081 * size);
          color.setHex(hues[Math.floor(tint * hues.length)]);
        } else {
          const radius = 0.005 + 0.011 * size;
          obj.position.y += radius * 0.62;
          obj.scale.set(radius, radius, 0.14 + 0.39 * size);
          color.setHex(0x69452e).multiplyScalar(0.55 + tint);
        }
        obj.updateMatrix();
        group.setColorAt(group.count, color);
        group.setMatrixAt(group.count++, obj.matrix);
      }
    }
  }
  return (p) => {
    const i = Math.floor(p.x / 12),
      j = Math.floor(p.z / 12),
      last = p.builds?.at(-1);
    if (i === oldX && j === oldZ && oldBuild === last && oldCount === p.builds?.length) return;
    oldX = i;
    oldZ = j;
    oldBuild = last;
    oldCount = p.builds?.length;
    litter.count = stones.count = wood.count = 0;
    for (let x = i - 2; x <= i + 2; x++) for (let z = j - 2; z <= j + 2; z++) scatter(x, z);
    for (const g of [litter, stones, wood]) {
      g.visible = g.count > 0;
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
    }
  };
}
