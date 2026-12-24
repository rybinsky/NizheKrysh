import { stoneSurface } from './banks.js';
import * as T from 'three';
import { batch, group, mesh, box, rod, cyl, ring, basic, canvas } from './model.js';
import { flames } from './hearth.js';
import { fieldStand } from './fieldStand.js';
import { halo, surface, wire as curve } from './textures.js';
import { breeze } from './weather.js';
import { clearing, postOwner, districts } from './community.js';
import { station } from './campaign.js';

function banner(parent, x, y, z, material, length, width) {
  const shape = new T.PlaneGeometry(length, width, 11, 6);
  material.side = T.DoubleSide;
  mesh(parent, shape, material, x + length * 0.5, y, z);
  const v = shape.attributes.position;
  const uv = shape.attributes.uv;
  return (t) => {
    for (let i = 0; i < v.count; i++) {
      const u = uv.getX(i),
        q = uv.getY(i);
      const a = Math.sin(u * 9 - t * 3.6 + q * 0.4) * 0.125 + Math.sin(17 * u + 1.7 * q - t * 5.3) * 0.041;
      v.setZ(i, u * (breeze.gust.value * a + 0.095));
      v.setY(i, (q - 0.5) * width - u * (0.17 - 0.5 * a));
    }
    v.needsUpdate = true;
    shape.computeVertexNormals();
  };
}
// Convection lifts the embers and the same gust driving the canvas carries
// them sideways. One draw call, independent of the number of sparks.
function firepit(pit) {
  const stain = canvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 14, 64, 64, 64);
    g.addColorStop(0, '#100b05');
    g.addColorStop(0.45, '#190f0ae6');
    g.addColorStop(1, '#27130a00');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const charcoal = new T.MeshBasicMaterial({ map: stain, transparent: true, depthWrite: false });
  mesh(pit, new T.PlaneGeometry(2.6, 2.6), charcoal, 0, 0.009, 0).rotation.x = -Math.PI / 2;
  const sparks = new T.InstancedMesh(new T.SphereGeometry(1, 5, 3), basic(0xff923d), 34);
  sparks.boundingSphere = new T.Sphere(new T.Vector3(1.5, 1, 0), 2.7);
  pit.add(sparks);
  const o = new T.Object3D(),
    color = new T.Color();
  return (t) => {
    for (let i = 0; i < sparks.count; i++) {
      const u = (i * 0.618 + t * (0.41 + 0.18 * Math.sin(i * 4.92))) % 1;
      const a = 2.4 * i + 2.18 * u,
        r = 0.18 + u * 0.34,
        l = 0.0065 * (1 - u * u);
      o.position.set(
        Math.sin(a) * r + u * u * breeze.gust.value * 0.95,
        0.24 + u * (1.4 + 0.67 * Math.cos(i)) + 0.25 * Math.sin(3 * u),
        Math.cos(a) * r,
      );
      o.rotation.z = -u * 0.77;
      o.scale.set(l, l * (1 + u * 5), l);
      o.updateMatrix();
      sparks.setMatrixAt(i, o.matrix);
      sparks.setColorAt(i, color.setRGB(4 * (1 - u), 1.95 * (1 - u) ** 3, 0.63 * (1 - u) ** 4));
    }
    sparks.instanceMatrix.needsUpdate = sparks.instanceColor.needsUpdate = true;
  };
}

export function encampment(scene, geo) {
  const root = group(scene, 0, 1.25, 0);
  const { pendant, yard } = fieldStand(root, geo, 38, 135);
  const mat = surface(3, 0x68503a),
    metal = surface(2, 0x453e36),
    wire = 0x242624;
  const pit = group(root, 34, 0, 140);
  geo.add({ x: 34, z: 140, w: 1.28, d: 1.28, bottom: 1.25, top: 2.26 });
  const embers = group(pit);
  const sparks = firepit(embers),
    burn = flames(embers);
  const stones = stoneSurface(),
    pebble = new T.DodecahedronGeometry(0.204, 1);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    mesh(
      pit,
      pebble,
      stones,
      Math.cos(a) * 0.67,
      0.063,
      Math.sin(a) * 0.67,
      1 + 0.14 * Math.cos(3 * i),
      0.78 + 0.19 * Math.sin(5 * i),
      0.94 + 0.11 * Math.cos(7 * i),
    ).rotation.set(0.26 * Math.cos(i), a, 0.31 * Math.sin(i));
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    rod(
      pit,
      mat,
      [Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5],
      [-0.13 * Math.cos(a), 0.31, -0.13 * Math.sin(a)],
      0.085,
    );
  }
  for (let i = 0; i < 3; i++)
    rod(pit, metal, [Math.sin(i * 2.094) * 0.64, 0, Math.cos(i * 2.094) * 0.64], [0, 1.62, 0], 0.026);
  const link = new T.TorusGeometry(0.031, 0.008, 6, 14);
  for (let i = 0; i < 9; i++) mesh(pit, link, metal, 0, 1.56 - i * 0.048, 0).rotation.y = (i * Math.PI) / 2;
  curve(
    pit,
    metal,
    [
      [-0.244, 0.93, 0],
      [-0.173, 1.093, 0],
      [0, 1.155, 0],
      [0.173, 1.093, 0],
      [0.244, 0.93, 0],
    ],
    0.012,
  );
  curve(
    pit,
    wire,
    [
      [-0.054, 0.984, 0],
      [-0.04, 1.035, 0],
      [0.04, 1.035, 0],
      [0.054, 0.984, 0],
    ],
    0.012,
  );
  for (const s of [-1, 1]) cyl(pit, wire, s * 0.247, 0.919, 0, 0.029, 0.04).rotation.z = Math.PI / 2;
  ring(pit, wire, 0, 0.951, 0, 0.24, 0.016).rotation.x = Math.PI / 2;
  cyl(pit, metal, 0, 0.81, 0, 0.25, 0.29);
  cyl(pit, wire, 0, 0.96, 0, 0.252, 0.05);
  for (const [x, z] of [
    [30, 137],
    [44, 141],
    [31, 152],
  ]) {
    cyl(root, mat, x, 2.1, z, 0.092, 4.2);
    geo.add({ x, z, w: 0.19, d: 0.19, bottom: 1.25, top: 5.47 });
  }
  const light = basic(0xffd386);
  light.color.multiplyScalar(2.5);
  const gold = halo(pit, 0, 0.4, 0, 2.42, 0xff6323, 0.8);
  // The two festoons share one billboard draw. Only the opacity changes.
  const glow = new T.MeshBasicMaterial({
    map: gold.material.map,
    color: 0xffba68,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity: 0.4,
  });
  glow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      vec4 mvPosition=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
      mvPosition.xy+=position.xy;
      gl_Position=projectionMatrix*mvPosition;
    `,
    );
  };
  const bulbs = new T.InstancedMesh(new T.PlaneGeometry(1.28, 1.28), glow, 20),
    glass = new T.SphereGeometry(0.071, 8, 7);
  bulbs.count = 0;
  root.add(bulbs);
  for (const [x, z, u, v] of [
    [30, 137, 44, 141],
    [30, 137, 31, 152],
  ]) {
    const loc = (i) => [
      x + ((u - x) * i) / 20,
      4.14 - 0.86 * Math.sin((Math.PI * i) / 20),
      z + ((v - z) * i) / 20,
    ];
    for (let i = 0; i < 20; i++) {
      rod(root, wire, loc(i), loc(i + 1), 0.014);
      if (i % 2) continue;
      const [a, y, b] = loc(i);
      cyl(root, wire, a, y - 0.061, b, 0.043, 0.13);
      mesh(root, glass, light, a, y - 0.17, b, 0.89, 1.21, 0.89);
      bulbs.setMatrixAt(bulbs.count++, new T.Matrix4().makeTranslation(a, y - 0.16, b));
    }
  }
  batch(root);
  const fire = new T.PointLight(0xff7f32, 9, 10, 1.5);
  fire.position.set(34, 1.75, 140);
  // Both lights stay in the scene to avoid GPU program changes at the cull radius.
  scene.add(fire, pendant);
  const cloth = surface(1, 0xc07a44);
  // A stencilled pine over water, visible from both sides of the camp.
  cloth.emissiveMap = canvas(512, 256, (c, w, h) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff3cb';
    c.strokeStyle = '#fff3cb';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(235, 123, 98, 0, Math.PI * 2);
    c.stroke();
    for (let j = 0; j < 3; j++) {
      const y = 45 + j * 26,
        half = 34 + j * 11;
      c.beginPath();
      c.moveTo(235, y);
      c.lineTo(235 - half, y + 53);
      c.lineTo(235 + half, y + 53);
      c.fill();
    }
    c.fillRect(228, 136, 14, 25);
    c.fillRect(176, 161, 118, 7);
    c.fillRect(198, 177, 74, 6);
    for (const y of [8, 244]) for (let x = 0; x < 512; x += 13) c.fillRect(x, y, 8, 2);
  });
  cloth.emissive.setHex(0xffedbd);
  cloth.emissiveIntensity = 0.57;
  const flag = banner(root, 44, 3.59, 141, cloth, 1.75, 0.91);
  const cargo = group(root, 39.78, 1.6, 135);
  const tarp = surface(1, 0x7c885e);
  for (const sign of [-1, 1]) {
    box(cargo, tarp, sign * 0.56, 0.21, 0, 1.06, 0.42, 0.75);
    for (const strap of [-0.32, 0.32]) box(cargo, wire, sign * 0.56 + strap, 0.22, 0, 0.058, 0.429, 0.76);
    box(cargo, 0xe7dfbf, sign * 0.56, 0.23, 0.38, 0.32, 0.17, 0.01);
  }
  batch(cargo);
  const sentries = districts.map((id) => {
    const s = station[id];
    const mat = surface(1, 0x777878);
    const out = group(scene, s.x, 1.25, s.z - 0.75);
    cyl(out, metal, 0, 2.9, 0, 0.044, 3);
    const flap = banner(out, 0, 3.92, 0, mat, 1.74, 0.82);
    return (p, t) => {
      out.visible = distanceTo(p, s) < 190;
      if (!out.visible) return;
      mat.color.setHex({ works: 0x448dc1, people: 0x56b890, ash: 0xb43620 }[postOwner(p, id)] || 0xa39472);
      flap(t + s.x);
    };
  });
  function distanceTo(p, q) {
    return Math.hypot(p.x - q.x, p.z - q.z);
  }
  return (p, t) => {
    for (const update of sentries) update(p, t);
    const distance = distanceTo(p, clearing);
    root.visible = distance < 195;
    embers.visible = distance <= 78;
    yard.visible = distance < 123;
    const sky = breeze.darkness.value;
    const heat = 1 - 0.43 * breeze.squall.value;
    fire.intensity = heat * (8 + sky * 6 + Math.cos(t * 21) * 1.8 + Math.sin(t * 13));
    if (!root.visible) return;
    cargo.visible = !!p.community.corridor;
    cloth.color.setHex({ works: 0x448dc1, people: 0x56b890 }[p.community.ally] || 0xc07a44);
    flag(t);
    if (!embers.visible) return;
    burn(t, heat);
    sparks(t);
    glow.opacity = 0.37 + sky * 0.42;
    gold.material.opacity = heat * (0.39 + 0.069 * Math.sin(18 * t));
  };
}
