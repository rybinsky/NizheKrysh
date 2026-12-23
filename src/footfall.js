import * as T from 'three';
import { canvas } from './model.js';

// One instanced pass for both the broad body shadow and the two changing
// contact patches. Fade each print separately as the boot leaves the floor.
export function footfall(scene, geo, characters) {
  const rigs = characters.map((root) => ({
    root,
    feet: ['lFoot', 'rFoot'].map((name) => root.getObjectByName(name)),
  }));
  const stamp = canvas(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#0b0906ec');
    g.addColorStop(0.36, '#151110a9');
    g.addColorStop(0.72, '#16130d3d');
    g.addColorStop(1, '#19130d00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const prints = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: stamp,
      transparent: true,
      opacity: 0.67,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    characters.length * 3,
  );
  prints.frustumCulled = false;
  prints.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(prints);
  const obj = new T.Object3D(),
    point = new T.Vector3();
  function imprint(x, y, z, yaw, w, d) {
    obj.position.set(x, y + 0.009, z);
    obj.rotation.y = yaw;
    obj.scale.set(w, 1, d);
    obj.updateMatrix();
    prints.setMatrixAt(prints.count++, obj.matrix);
  }
  return (cam) => {
    prints.count = 0;
    for (const { root, feet } of rigs) {
      if (!root.visible || root.position.y < 0.33 || root.position.distanceToSquared(cam.position) > 484)
        continue;
      const { x, y, z } = root.position,
        yaw = root.rotation.y;
      const ground = geo.floor(x, z, y + 0.2, 0.08);
      if (Math.abs(ground - y) > 0.28) continue;
      if (root.name !== 'Каскад 07') imprint(x, ground, z, yaw, 1.1, 0.77);
      if (root.position.distanceToSquared(cam.position) > 144) continue;
      for (const foot of feet) {
        foot.getWorldPosition(point);
        const level = geo.floor(point.x, point.z, ground + 0.18, 0.01);
        const f = 1 - T.MathUtils.smoothstep(point.y - level, 0.11, 0.32);
        if (f > 0.06)
          imprint(
            point.x - 0.043 * Math.sin(yaw),
            level,
            point.z - 0.043 * Math.cos(yaw),
            yaw,
            0.31 * f,
            0.5 * f,
          );
      }
    }
    prints.instanceMatrix.needsUpdate = true;
  };
}
