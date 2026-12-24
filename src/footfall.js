import { supportPlane } from './slope.js';
import { onRoad } from './geography.js';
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
    if (geo.relief && Math.abs(y - geo.relief(x, z)) < 0.005) {
      const plane = supportPlane(geo.relief, { x, z, yaw: -yaw }, d * 0.36, w * 0.36);
      obj.rotation.set(plane.pitch, yaw, plane.roll, 'YXZ');
    } else obj.rotation.set(0, yaw, 0);
    obj.scale.set(w, 1, d);
    obj.updateMatrix();
    prints.setMatrixAt(prints.count++, obj.matrix);
  }
  const tracks = wetTracks(scene, geo);
  return (cam, p, t, wet) => {
    tracks(p, characters[0], t, wet);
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

// One pool for the last pairs of heel strikes. Stamp only after support
// transfers to the other side, and retain the imprint as the foot lifts.
function wetTracks(scene, geo) {
  const capacity = 36;
  const tread = canvas(84, 172, (c) => {
    c.translate(42, 86);
    c.beginPath();
    c.moveTo(0, -80);
    c.bezierCurveTo(61, -80, 28, -6, 26, 58);
    c.bezierCurveTo(27, 90, -29, 89, -29, 61);
    c.bezierCurveTo(-21, 1, -63, -80, 0, -80);
    c.clip();
    c.fillStyle = '#18100a45';
    c.fillRect(-42, -86, 84, 172);
    c.fillStyle = '#090705de';
    for (let i = -74; i < 82; i += 13) {
      if (i === 17) continue;
      for (const sign of [-1, 1]) {
        c.save();
        c.translate(sign * 3, i);
        c.rotate(sign * (i > 15 ? 0.32 : -0.32));
        c.fillRect(0, -3, sign * 32, 9);
        c.restore();
      }
    }
  });
  const map = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: tread,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    capacity,
  );
  const alpha = new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage);
  map.geometry.setAttribute('strength', alpha);
  map.material.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute float strength; varying float stain;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstain=strength;');
    sh.fragmentShader =
      'varying float stain;\n' +
      sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        'diffuseColor.a*=stain;\n#include <opaque_fragment>',
      );
  };
  map.count = 0;
  map.frustumCulled = false;
  scene.add(map);
  const sites = new Array(capacity);
  const o = new T.Object3D(),
    v = new T.Vector3();
  let cursor = 0,
    step;
  return (p, root, t, wet) => {
    const next = Math.round(p.stepPhase / Math.PI);
    if (
      step !== undefined &&
      step !== next &&
      p.grounded &&
      !p.roll &&
      !p.low &&
      !p.driving &&
      !p.transition &&
      p.speed > 0.3 &&
      wet > 0.17
    ) {
      const sign = next % 2 ? -1 : 1;
      const yaw = root.visible ? root.rotation.y : -Math.atan2(p.vx, -p.vz);
      if (root.visible) root.getObjectByName(sign === 1 ? 'rFoot' : 'lFoot').getWorldPosition(v);
      else v.set(p.x + 0.122 * sign * Math.cos(yaw), p.y, p.z - 0.122 * sign * Math.sin(yaw));
      const x = v.x - 0.05 * Math.sin(yaw),
        z = v.z - 0.05 * Math.cos(yaw);
      const y = geo.floor(x, z, p.y + 0.19, 0);
      if (z >= 116 && Math.abs(y - geo.relief(x, z)) < 0.001 && !onRoad(x, z, 5.25)) {
        const { pitch, roll } = supportPlane(geo.relief, { x, z, yaw: -yaw }, 0.138, 0.061);
        o.position.set(x, y + 0.006, z);
        o.rotation.set(pitch, yaw, roll, 'YXZ');
        o.scale.set(0.173, 1, 0.338);
        o.updateMatrix();
        map.setMatrixAt(cursor, o.matrix);
        map.instanceMatrix.needsUpdate = true;
        sites[cursor] = { time: t, wet };
        map.count = Math.min(capacity, map.count + 1);
        cursor = (cursor + 1) % capacity;
      }
    }
    step = next;
    map.visible = false;
    for (let i = 0; i < map.count; i++) {
      const site = sites[i],
        age = t - site.time;
      const f = site.wet * (1 - T.MathUtils.smoothstep(age, 5, 21));
      if (f > 0) map.visible = true;
      alpha.setX(i, f);
    }
    alpha.needsUpdate = map.visible;
  };
}
