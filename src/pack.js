import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { group, box, cyl, mesh, canvas, weather, rod, ring } from './model.js';
import { wire, surface, photo } from './textures.js';

// Many rounded panels and curved seams, one draw per material. All transforms
// are relative to the attachment, so the result still follows its bone.
export function stitch(root) {
  const panels = new Map();
  for (const child of root.children) {
    if (!child.isMesh) continue;
    if (!panels.has(child.material)) panels.set(child.material, []);
    panels.get(child.material).push(child);
  }
  for (const [material, parts] of panels) {
    if (parts.length === 1) continue;
    const pieces = parts.map((part) => {
      part.updateMatrix();
      const shape = part.geometry;
      return (shape.index ? shape.toNonIndexed() : shape.clone()).applyMatrix4(part.matrix);
    });
    const combined = mergeGeometries(pieces);
    if (!combined) continue;
    root.remove(...parts);
    mesh(root, combined, material, 0, 0, 0);
  }
}

// Canvas rescue pack. Mesh is authored in metres in the bind pose.
export function pack(root, chest) {
  const g = group(root, 0, 1.247, 0.212);
  g.name = 'Спасательный рюкзак';
  const map = photo('field', 3);
  const panels = [];
  const cloth = (color) => {
    const m = new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.024, color, roughness: 0.74 });
    m.color.multiplyScalar(3.05);
    panels.push([m, m.color.clone()]);
    return m;
  };
  const canvasMat = cloth(0x81735d),
    edging = cloth(0x383833),
    ochre = cloth(0xea7620),
    webbing = cloth(0x585740);
  const steel = surface(2, 0xb0b2ae, 0.36, 0.69, 0.001);
  function soft(m, x, y, z, w, h, d, r) {
    return mesh(g, new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z);
  }
  soft(edging, 0, 0, -0.034, 0.371, 0.516, 0.191, 0.062);
  soft(canvasMat, 0, 0.004, 0.003, 0.362, 0.506, 0.19, 0.055);
  soft(ochre, 0, 0.14, 0.049, 0.371, 0.189, 0.16, 0.047);
  soft(edging, 0, -0.089, 0.069, 0.292, 0.247, 0.1, 0.038);
  soft(canvasMat, 0, -0.098, 0.085, 0.288, 0.23, 0.102, 0.04);
  for (let i = 0; i < 4; i++) {
    const y = -0.182 + i * 0.043;
    box(g, webbing, 0, y, 0.138, 0.242, 0.028, 0.007);
    for (let j = -2; j <= 2; j++) box(g, edging, j * 0.046, y, 0.142, 0.004, 0.028, 0.002);
  }
  const badge = canvas(256, 100, (c, w, h) => {
    c.fillStyle = '#172629';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ab8964';
    c.lineWidth = 4;
    c.setLineDash([5, 3]);
    c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#f7d184';
    c.fillRect(26, 40, 59, 19);
    c.fillRect(46, 20, 19, 59);
    c.font = 'bold 62px Arial';
    c.fillText('07', 122, 73);
    weather(c, w, h, 31);
  });
  mesh(g, new T.PlaneGeometry(0.144, 0.056), new T.MeshStandardMaterial({ map: badge }), 0, 0.135, 0.131);
  for (const s of [-1, 1]) {
    const x = s * 0.116;
    soft(edging, x, 0.128, 0.121, 0.032, 0.2, 0.024, 0.008);
    box(g, webbing, x, 0.092, 0.139, 0.026, 0.189, 0.006);
    soft(0x1e2021, x, 0.056, 0.147, 0.051, 0.062, 0.018, 0.008);
    box(g, steel, x, 0.066, 0.157, 0.034, 0.013, 0.004);
    for (const k of [-1, 1]) box(g, 0x494945, x + k * 0.014, 0.039, 0.157, 0.009, 0.021, 0.005);
    wire(
      g,
      edging,
      [
        [s * 0.12, 0.2, 0.03],
        [s * 0.135, 0.276, -0.11],
        [s * 0.142, 0.285, -0.27],
        [s * 0.147, 0.134, -0.343],
      ],
      0.022,
    );
    soft(webbing, s * 0.174, -0.094, 0.012, 0.093, 0.209, 0.14, 0.035);
    soft(edging, s * 0.178, -0.041, 0.035, 0.099, 0.056, 0.125, 0.023);
  }
  wire(
    g,
    edging,
    [
      [-0.087, 0.209, 0.01],
      [-0.053, 0.28, 0.02],
      [0.053, 0.28, 0.02],
      [0.087, 0.209, 0.01],
    ],
    0.013,
  );
  // A raised welt follows the flap. Zipper pulls hang from the ends and
  // a shock cord loops behind the webbing on the lower pocket.
  wire(
    g,
    edging,
    [
      [-0.167, 0.062, 0.113],
      [-0.17, 0.161, 0.117],
      [-0.145, 0.207, 0.123],
      [-0.083, 0.218, 0.125],
      [0, 0.22, 0.125],
      [0.106, 0.218, 0.125],
      [0.151, 0.207, 0.123],
      [0.169, 0.171, 0.115],
      [0.169, 0.066, 0.113],
    ],
    0.005,
  );
  wire(
    g,
    edging,
    [
      [-0.135, -0.166, 0.121],
      [-0.132, -0.054, 0.122],
      [-0.112, -0.009, 0.127],
      [0, -0.006, 0.131],
      [0.114, -0.009, 0.127],
      [0.134, -0.054, 0.122],
      [0.134, -0.166, 0.121],
    ],
    0.0046,
  );
  for (const x of [-0.133, 0.133]) {
    const y = x < 0 ? -0.036 : -0.113;
    ring(g, steel, x, y, 0.132, 0.007, 0.0028).scale.y = 1.44;
    wire(
      g,
      ochre,
      [
        [x, y - 0.008, 0.134],
        [x - 0.006, y - 0.046, 0.144],
        [x + 0.003, y - 0.052, 0.144],
        [x + 0.004, y - 0.009, 0.135],
      ],
      0.0025,
    );
    soft(edging, x, y - 0.042, 0.145, 0.015, 0.021, 0.007, 0.003);
  }
  for (const side of [-1, 1]) {
    const route = [];
    for (let k = 0; k < 4; k++) {
      const x = (k % 2 ? side : -side) * 0.081,
        y = -0.053 - 0.043 * k;
      route.push([x, y + 0.02, 0.15], [x, y, 0.14], [x, y - 0.02, 0.15]);
    }
    wire(g, edging, route, 0.0037);
    for (let n = 0; n < 8; n++)
      box(g, canvasMat, side * 0.109, 0.102 + 0.01 * n, 0.143, 0.002, 0.006, 0.0016);
  }
  ring(g, steel, 0.083, -0.158, 0.157, 0.022, 0.004).scale.y = 1.48;
  rod(g, ochre, [0.104, -0.177, 0.157], [0.104, -0.151, 0.157], 0.0065);
  // Rescue cord tied in a butterfly coil around the outer webbing.
  // Wind it in 3D so the loose end and the crossings cast real shadows.
  for (let n = 0; n < 5; n++) {
    const x = 0.165 + n * 0.003,
      r = 0.021 + 0.003 * n;
    const y = -0.096 - 0.004 * n,
      z = 0.117 + 0.006 * n;
    wire(
      g,
      n === 2 ? canvasMat : ochre,
      [
        [x, y, 0.143],
        [x - r, y + 0.062, z],
        [x - 0.011, y + 0.091, z - 0.008],
        [x + 0.012, y + 0.093, z - 0.008],
        [x + r, y + 0.063, z],
        [x, y, 0.139],
        [x - r, y - 0.062, z + 0.003],
        [x - 0.011, y - 0.099, z - 0.003],
        [x + 0.012, y - 0.101, z - 0.004],
        [x + r, y - 0.058, z + 0.005],
        [x, y, 0.143],
      ],
      0.0054,
    );
  }
  soft(webbing, 0.168, -0.099, 0.119, 0.078, 0.032, 0.086, 0.014);
  box(g, steel, 0.17, -0.098, 0.163, 0.03, 0.018, 0.004);
  box(g, edging, 0.17, -0.098, 0.166, 0.019, 0.009, 0.003);
  wire(
    g,
    ochre,
    [
      [0.167, -0.09, 0.129],
      [0.197, -0.069, 0.114],
      [0.21, -0.045, 0.084],
      [0.211, -0.02, 0.046],
    ],
    0.005,
  );
  stitch(g);
  // Keep expedition hardware in its own batch so it can be unequipped.
  const cargo = group(g);
  cargo.name = 'Походное снаряжение';
  mesh(cargo, new RoundedBoxGeometry(0.072, 0.148, 0.076, 3, 0.011), 0x242931, -0.185, 0.04, 0.03);
  cyl(cargo, 0x111318, -0.197, 0.131, 0.03, 0.012, 0.048);
  rod(cargo, 0x212125, [-0.197, 0.15, 0.03], [-0.239, 0.468, 0.03], 0.0046);
  wire(
    cargo,
    edging,
    [
      [-0.2, 0.09, 0.03],
      [-0.25, 0.24, -0.06],
      [-0.17, 0.246, -0.17],
    ],
    0.006,
  );
  cyl(cargo, steel, 0.177, 0.006, 0.01, 0.042, 0.11);
  cyl(cargo, edging, 0.177, 0.075, 0.01, 0.029, 0.032);
  const roll = cyl(cargo, webbing, 0, -0.246, 0.048, 0.073, 0.405);
  roll.rotation.z = Math.PI / 2;
  for (const x of [-0.132, 0.132])
    cyl(cargo, edging, x, -0.246, 0.048, 0.077, 0.033).rotation.z = Math.PI / 2;
  stitch(cargo);

  const vest = group(root, 0, 1.295, 0.016);
  vest.name = 'Бронежилет';
  const plate = cloth(0x45504a);
  const front = new RoundedBoxGeometry(0.328, 0.32, 0.077, 3, 0.034);
  const guard = new RoundedBoxGeometry(0.089, 0.147, 0.243, 3, 0.035);
  const shoulder = new RoundedBoxGeometry(0.089, 0.042, 0.242, 2, 0.018);
  for (const s of [-1, 1]) {
    mesh(vest, front, plate, 0, -0.012, s * 0.152);
    mesh(vest, guard, plate, s * 0.178, -0.064, 0);
    mesh(vest, shoulder, webbing, s * 0.142, 0.21, 0).rotation.z = -s * 0.23;
    for (const k of [-1, 1]) {
      box(vest, edging, s * 0.13, 0.135, k * 0.142, 0.068, 0.177, 0.028).rotation.x = -k * 0.4;
      box(vest, steel, s * 0.13, 0.083, k * 0.19, 0.062, 0.029, 0.012);
      box(vest, webbing, s * 0.22, -0.062 + k * 0.032, 0, 0.012, 0.035, 0.199);
    }
    box(vest, ochre, s * 0.143, 0.223, 0, 0.089, 0.019, 0.043).rotation.z = -s * 0.23;
  }
  for (let i = 0; i < 3; i++) {
    const y = -0.115 + 0.047 * i;
    box(vest, webbing, 0, y, -0.193, 0.285, 0.028, 0.008);
    for (let n = -2; n <= 2; n++) box(vest, edging, n * 0.05, y, -0.198, 0.005, 0.029, 0.003);
  }
  box(vest, edging, 0, 0.067, -0.193, 0.107, 0.068, 0.009);
  for (const angle of [0, Math.PI / 2])
    box(vest, ochre, 0, 0.067, -0.2, 0.014, 0.047, 0.004).rotation.z = angle;
  stitch(vest);
  chest.attach(vest);
  chest.attach(g);
  const dry = g.position.clone(),
    wet = new T.Vector3(0, -0.077, -0.023).applyQuaternion(g.quaternion),
    compact = new T.Vector3(0, 0.037, -0.01).applyQuaternion(g.quaternion);
  const rest = g.quaternion.clone(),
    up = new T.Vector3(0, 1, 0).applyQuaternion(rest),
    tilt = new T.Quaternion(),
    angles = new T.Euler();
  let bounce = 0,
    velocity = 0,
    sway = 0,
    previousVy = 0;
  return (p, swimming, dt, moisture) => {
    g.visible = !p.inCar;
    cargo.visible = !!p.gear?.pack;
    vest.visible = p.gear?.armor > 0;
    if (cargo.visible) g.scale.setScalar(1);
    else g.scale.set(0.8, 0.81, 0.78);
    g.position.copy(dry).addScaledVector(wet, swimming);
    if (!cargo.visible) g.position.add(compact);
    for (const [mat, base] of panels) {
      mat.color.copy(base).multiplyScalar(1 - 0.33 * moisture);
      mat.roughness = 0.74 - 0.34 * moisture;
    }
    // The straps briefly stretch on landing. Analytic critical damping
    // bounds the response even if one render frame takes several steps.
    const stride =
      p.grounded && !p.roll && swimming < 0.03 && !p.inCar ? T.MathUtils.smoothstep(p.speed, 0, 5.9) : 0;
    const phase = p.stepPhase;
    const target = -stride * (cargo.visible ? 0.018 : 0.012) * Math.cos(2 * phase);
    if (p.grounded && previousVy < -1.6) velocity -= Math.min(1.02, -previousVy * 0.14);
    previousVy = p.grounded || p.swimming || p.transition ? 0 : p.vy;
    const rate = cargo.visible ? 24 : 32;
    const error = bounce - target;
    const impulse = (velocity + rate * error) * dt;
    const decay = Math.exp(-rate * dt);
    bounce = target + (error + impulse) * decay;
    velocity = (velocity - rate * impulse) * decay;
    sway += (stride * 0.047 * Math.sin(phase) - sway) * (1 - Math.exp(-dt * 17));
    g.position.addScaledVector(up, bounce);
    angles.set(-bounce * 1.4, sway * 0.6, sway);
    g.quaternion.copy(rest).multiply(tilt.setFromEuler(angles));
  };
}
