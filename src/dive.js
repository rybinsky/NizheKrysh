import { surface, wire, halo, photo } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from 'three';
import {
  group,
  box,
  cyl,
  ring,
  ball,
  rod,
  canvas,
  weather,
  label,
  batch,
  roll,
  v,
  put,
  mesh,
  TAU,
  basic,
} from './model.js';
export function apartment(probe) {
  const s = new T.Scene(),
    p = group(s);
  s.background = new T.Color(0x0c424b);
  s.fog = new T.FogExp2(0x063744, 0.091);
  s.add(new T.HemisphereLight(0x80ceda, 0x325267, 0.59));
  const lamp = put(s, new T.SpotLight(0xffe2ac, 50, 17, 0.56, 0.74, 1.32), 0, 0, 0);
  s.add(lamp.target);
  s.environment = probe;
  s.environmentIntensity = 0.255;
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 0.12;
  lamp.shadow.camera.far = 16;
  lamp.shadow.bias = -0.00025;
  lamp.shadow.normalBias = 0.012;
  put(s, new T.PointLight(0x78e9ff, 9, 11), -2, -1, 2);
  put(s, new T.PointLight(0xffab61, 2.3, 5), 0, -1.98, -2.35);

  const wall = surface(0, 0xb9d1cb, 0.95, 0, 0.049, 'interior'),
    wood = surface(3, 0x977765, 0.66, 0.02),
    oak = surface(3, 0xd4b595, 0.63, 0),
    trim = surface(1, 0xc5c1a2, 0.48),
    metal = surface(2, 0xa2b2b0, 0.32, 0.49, 0.012),
    gold = surface(1, 0xe3ba84, 0.26, 0.68, 0.007),
    red = new T.MeshPhysicalMaterial({
      color: 0xb62414,
      map: photo('surfaces', 1),
      roughness: 0.413,
      metalness: 0.11,
      clearcoat: 0.59,
      bumpMap: photo('surfaces', 1),
      bumpScale: 0.0081,
    }),
    rubber = surface(2, 0x404544, 0.63, 0.05, 0.006),
    tabletop = surface(3, 0xe0cbb9, 0.53, 0.03, 0.021, 'interior');
  const pelagic = surface(-1, 0x639bad, 0.82, 0.06, 0.034, 'facade');
  const round = (p, m, x, y, z, w, h, d, r) => mesh(p, new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z);
  for (let i of [-1, 1]) {
    box(p, pelagic, i * 7, -2, 0, 9, 13, 0.4);
    box(p, trim, i * 2.46, -3, 0, 0.23, 3.6, 0.68);
    box(p, trim, 0, -3 + i * 1.72, 0, 5.1, 0.19, 0.66);
    box(p, wall, 0, -3 + i * 4.36, 0, 5, 5, 0.4);
    box(p, wall, i * 4, -3, -3, 0.13, 4, 6);
    box(p, wood, 0, -3 + i * 1.92, -3, 8, 0.18, 6);

    for (let k = 0; k < 3; k++) box(p, metal, i * 2.26, -2.87, 0.27 + i * 0.08, 0.032, 3.19, 0.06);
  }
  box(p, label('47', '#893322'), 0, -0.71, 0.27, 1.68, 0.89, 0.05);

  box(p, wall, -1.87, -3, -5.8, 4.5, 5, 0.1);
  box(p, wall, 2.18, -4.5, -5.8, 3.6, 1.58, 0.17);
  box(p, trim, 2.18, -3.709, -5.69, 3.7, 0.13, 0.31);
  for (let x of [0.42, 2.53, 3.91]) box(p, trim, x, -2.51, -5.76, 0.091, 2.46, 0.185);
  box(p, trim, 2.18, -1.84, -5.7, 3.7, 0.086, 0.17);
  const outside = new T.MeshBasicMaterial({ map: photo('facade'), color: 0x52ccde });
  box(p, outside, 3, -3, -11, 16, 15, 0.3);
  put(s, new T.PointLight(0x23d4ef, 23, 8), 1.73, -1.6, -5.01);
  halo(s, 2.05, -1.56, -5.66, 7.4, 0x3deaff, 0.68);
  for (let i = 0; i < 14; i++) {
    cyl(p, trim, 0.64 + i * 0.21, -4.27, -5.45, 0.087, 0.88);
  }
  const fabric = new T.PlaneGeometry(1.45, 2.85, 30, 35);
  const curtain = mesh(
    s,
    fabric,
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      map: photo('surfaces', 1),
      transparent: true,
      opacity: 0.22,
      color: 0xd6f7f5,
      roughness: 0.74,
      depthWrite: false,
    }),
    1.26,
    -2.32,
    -5.13,
  );
  curtain.castShadow = false;
  const threads = fabric.attributes.position,
    flat = threads.array.slice();
  const fishes = [];
  for (let j = 0; j < 6; j++) {
    const o = group(s);
    ball(o, metal, 0, 0, 0, 0.28, 0.121, 0.087);
    const fin = ball(o, metal, 0.293, 0, 0, 0.08, 0.13, 0.032);
    ball(o, blackEye(), -0.174, 0.042, 0.07, 0.022);
    fishes.push({ o, fin });
  }
  function blackEye() {
    return 0x15292b;
  }

  for (let j = -6; j <= 6; j++) box(p, oak, j * 0.65, -4.74, -3, 0.62, 0.15, 5.55);

  round(p, tabletop, 0, -3.38, -3.23, 3.12, 0.14, 1.71, 0.018);
  box(p, wood, 0, -3.466, -3.223, 3.06, 0.042, 1.695);
  for (let i of [-1, 1]) {
    box(p, wood, i * 1.19, -4, -3.1, 0.11, 1.36, 1.1);
    box(p, oak, i * 0.96, -3.65, -2.63, 0.65, 0.36, 0.28);
    ball(p, trim, i * 0.96, -3.65, -2.475, 0.047);
  }

  const bookcase = surface(2, 0xcebcab, 0.8, 0.01, 0.015, 'interior');
  box(p, bookcase, -2.2, -3, -4.9, 2.12, 3.5, 0.78);
  for (let i = 0; i <= 3; i++) box(p, wood, -2.2, -1.25 - i * 1.09, -4.49, 2.22, 0.069, 0.19);
  for (let k of [-1, 1]) box(p, oak, -2.2 + k * 1.085, -3, -4.52, 0.106, 3.58, 0.27);
  // Bakelite handset, sloped dial housing, brass dial and helical cord.
  const phone = group(p, 0, -3.302, -2.951);
  phone.rotation.y = -0.104;
  phone.scale.setScalar(1.15);
  round(phone, rubber, 0, 0.027, 0, 0.674, 0.059, 0.565, 0.025);
  round(phone, red, 0, 0.113, 0, 0.648, 0.163, 0.546, 0.046);
  const casting = round(phone, red, 0, 0.186, -0.046, 0.584, 0.154, 0.443, 0.056);
  casting.rotation.x = 0.31;
  const dial = group(phone, 0, 0.244, 0.092);
  dial.rotation.x = 0.604;
  cyl(dial, gold, 0, 0, 0, 0.175, 0.049);
  cyl(dial, metal, 0, 0.026, 0, 0.152, 0.014);
  cyl(dial, gold, 0, 0.041, 0, 0.146, 0.018);
  cyl(dial, trim, 0, 0.054, 0, 0.066, 0.01);
  for (let r of [0.07, 0.155, 0.168]) ring(dial, gold, 0, 0.046, 0, r, 0.005).rotation.x = Math.PI / 2;
  for (let i = 0; i < 10; i++) {
    let a = (i * TAU) / 11 + 0.67,
      x = 0.114 * Math.sin(a),
      z = 0.114 * Math.cos(a);
    cyl(dial, rubber, x, 0.051, z, 0.025, 0.005);
    ring(dial, metal, x, 0.054, z, 0.0237, 0.0025).rotation.x = Math.PI / 2;
  }
  box(dial, gold, 0.051, 0.066, 0.141, 0.022, 0.02, 0.061);
  const handset = group(phone, 0, 0.39, -0.154);
  wire(
    handset,
    red,
    [
      [-0.303, -0.048, 0],
      [-0.226, 0.009, 0],
      [0, 0.012, 0],
      [0.224, 0.009, 0],
      [0.303, -0.048, 0],
    ],
    0.057,
  );
  for (let k of [-1, 1]) {
    round(phone, red, k * 0.164, 0.319, -0.153, 0.061, 0.112, 0.213, 0.027);
    const bell = group(handset, 0.302 * k, -0.053, 0);
    bell.rotation.z = -k * 0.33;
    ball(bell, red, 0, 0.036, 0, 0.095, 0.093, 0.09);
    cyl(bell, red, 0, -0.01, 0, 0.099, 0.088);
    cyl(bell, red, 0, -0.054, 0, 0.114, 0.039);
    cyl(bell, metal, 0, -0.074, 0, 0.088, 0.008);
    ring(bell, red, 0, -0.049, 0, 0.106, 0.013).rotation.x = 1.57;
  }
  const coil = [];
  for (let i = 0; i < 380; i++) {
    const u = i / 379,
      a = u * TAU * 31;
    coil.push(
      v(
        -0.383 - 0.15 * u - 0.069 * Math.sin(7 * u) + 0.036 * Math.cos(a),
        0.035 + 0.346 * Math.pow(1 - u, 6) + 0.026 * Math.sin(a),
        -0.158 + 0.54 * u,
      ),
    );
  }
  mesh(phone, new T.TubeGeometry(new T.CatmullRomCurve3(coil), 440, 0.009, 7, false), red, 0, 0, 0);
  wire(
    phone,
    red,
    [
      [-0.548, 0.041, 0.38],
      [-0.41, 0.028, 0.328],
      [-0.341, 0.038, 0.188],
    ],
    0.014,
  );
  const frame = group(p, -0.857, -2.978, -3.4);
  frame.rotation.x = -0.19;
  box(frame, wood, 0, 0, 0, 0.57, 0.7, 0.048);
  box(frame, trim, 0, 0, 0.032, 0.48, 0.6, 0.01);

  frame.rotation.y = 0.18;
  box(
    frame,
    new T.MeshStandardMaterial({ map: photo('interior', 1), roughness: 0.57, color: 0xf5efda }),
    0,
    0,
    0.048,
    0.433,
    0.548,
    0.012,
  );
  for (let k of [-1, 1]) {
    box(frame, gold, k * 0.247, 0, 0.054, 0.013, 0.643, 0.01);
    box(frame, gold, 0, k * 0.317, 0.054, 0.5, 0.013, 0.01);
  }
  const lampStem = group(p, -1.3, -3.294, -3.05);
  cyl(lampStem, metal, 0, 0.032, 0, 0.178, 0.059);
  wire(
    lampStem,
    gold,
    [
      [0, 0.035, 0],
      [0, 0.784, 0],
      [0.023, 1.15, 0],
      [0.284, 1.24, 0],
      [0.38, 1.139, 0],
    ],
    0.023,
  );
  const shade = mesh(
    lampStem,
    new T.CylinderGeometry(0.066, 0.265, 0.237, 38, 1, true),
    metal,
    0.38,
    1.037,
    0,
  );
  shade.rotation.z = 0.36;
  ball(lampStem, trim, 0.4, 0.976, 0, 0.082);
  for (let j = 0; j < 340; j++) {
    const x = roll() * 2.91 - 1.455,
      z = -2.42 - roll() * 1.49;
    ball(p, j % 2 ? wood : trim, x, -3.303, z, 0.004 + roll() * 0.009, 0.003, 0.006);
  }
  for (let j = 0; j < 7; j++)
    box(p, j % 2 ? trim : wood, 0.87, -3.29 + j * 0.035, -3.05, 0.46, 0.034, 0.34).rotation.y =
      0.18 + Math.floor(j / 3) * 0.073;
  // The yellow manipulator is mounted on the camera, outside the collision volume.
  const eye = new T.PerspectiveCamera(65, 1, 0.028, 36);
  s.add(eye);

  const arm = group(eye, 0.338, -0.201, -0.497);
  const enamel = surface(1, 0xffbb37, 0.4, 0.18, 0.006);
  const chrome = new T.MeshStandardMaterial({
    color: 0x97b9c2,
    metalness: 0.76,
    roughness: 0.25,
    envMapIntensity: 2.5,
  });
  rod(arm, metal, [0.148, -0.135, 0.243], [0, 0, 0], 0.066);
  rod(arm, enamel, [0.13, -0.117, 0.205], [0.076, -0.067, 0.104], 0.077);
  rod(arm, chrome, [0.056, -0.115, 0.225], [-0.036, -0.043, 0.012], 0.017);
  rod(arm, rubber, [0.119, -0.05, 0.15], [0.048, 0.024, 0.018], 0.023);
  for (let i of [-1, 1]) {
    const finger = group(arm);
    rod(finger, enamel, [-0.021, 0.03 * i, 0], [-0.123, 0.091 * i, -0.099], 0.022);
    rod(finger, chrome, [-0.034, 0.017 * i, -0.017], [-0.116, 0.061 * i, -0.102], 0.012);
    rod(finger, metal, [-0.127, 0.086 * i, -0.102], [-0.194, 0.073 * i, -0.167], 0.021);
    const pad = round(finger, rubber, -0.195, 0.062 * i, -0.164, 0.085, 0.025, 0.051, 0.009);
    pad.rotation.y = -0.706;
    for (let j = 0; j < 8; j++)
      box(finger, metal, -0.164 - j * 0.009, 0.05 * i, -0.139 - j * 0.007, 0.005, 0.009, 0.05).rotation.y =
        -0.71;
    for (let [x, y, z] of [
      [-0.027, 0.029 * i, -0.007],
      [-0.121, 0.088 * i, -0.102],
    ]) {
      cyl(finger, metal, x, y, z, 0.03, 0.058).rotation.x = 1.571;
      cyl(finger, chrome, x, y, z + 0.033, 0.017, 0.014).rotation.x = 1.571;
      cyl(finger, rubber, x, y, z + 0.042, 0.007, 0.009).rotation.x = 1.571;
    }
    wire(
      arm,
      rubber,
      [
        [0.139, -0.057, 0.192],
        [0.07, 0.01, 0.11],
        [0.032, i * 0.051, 0.042],
        [-0.042, i * 0.063, -0.046],
        [-0.11, i * 0.087, -0.096],
      ],
      0.009,
    );
  }
  cyl(arm, metal, 0.013, 0, 0, 0.063, 0.106).rotation.x = 1.57;
  cyl(arm, enamel, 0.013, 0, 0.051, 0.053, 0.013).rotation.x = 1.57;
  cyl(arm, chrome, 0.013, 0, 0.064, 0.026, 0.022).rotation.x = 1.57;
  for (let j = 0; j < 8; j++)
    cyl(
      arm,
      rubber,
      0.013 + 0.04 * Math.cos(j * 0.785),
      0.04 * Math.sin(j * 0.785),
      0.062,
      0.006,
      0.011,
    ).rotation.x = 1.57;
  arm.traverse((o) => (o.castShadow = false));
  batch(arm);
  const wristFill = put(eye, new T.PointLight(0x9fccd9, 0.29, 1.2), 0.015, 0.17, -0.26);
  batch(p);
  const dust = new T.BufferGeometry(),
    pts = new Float32Array(4500);
  for (let i = 0; i < pts.length; i += 3) {
    pts[i] = roll() * 10 - 5;
    pts[i + 1] = roll() * 7 - 5;
    pts[i + 2] = roll() * 18 - 5;
  }
  dust.setAttribute('position', new T.BufferAttribute(pts, 3));
  const moteTex = canvas(64, 64, (c) => {
    let g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.37, '#ffffffb3');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({
      size: 0.023,
      map: moteTex,
      color: 0xd0ffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  s.add(motes);
  return {
    scene: s,
    cam: eye,
    tick(t, d) {
      const focus = T.MathUtils.smoothstep(1.9 - d.z, 0, 3.22);
      eye.position.set(
        d.x * (1 - 0.573 * focus),
        d.y * (1 - 0.55 * focus) - 2.038 * 0.55 * focus + 0.011 * Math.sin(t * 1.72),
        d.z,
      );
      eye.lookAt(0, -2.966, -3.013);
      lamp.position.copy(eye.position);
      lamp.position.x -= 0.26;
      lamp.position.y += 0.19;
      lamp.intensity = Math.min(78, 4.4 * Math.pow(d.z + 3.07, 1.26));
      lamp.target.position.set(d.x * 0.35, -3.14, -3.28);
      for (let j = 0; j < threads.count; j++) {
        let x = flat[j * 3],
          h = flat[j * 3 + 1],
          w = (1.5 - h) / 3;
        threads.setXYZ(
          j,
          x - 0.14 * w + 0.33 * w * Math.sin(h * 2 + t * 0.92),
          h + 0.17 * w * Math.cos(x * 9 + t),
          0.086 * Math.sin(x * 17 + t * 0.42 + h) + w * w * (0.61 + 0.42 * Math.sin(t * 0.63 + h)),
        );
      }
      threads.needsUpdate = true;
      fabric.computeVertexNormals();
      fishes.forEach(({ o, fin }, i) => {
        o.position.set(
          5.9 - ((t * 0.52 + i * 0.91) % 8),
          -2.44 + Math.sin(t * 1.45 + i) * 0.56,
          -6.63 - i * 0.23,
        );
        o.rotation.y = 0.12 * Math.sin(t * 6 + i);
        fin.rotation.y = Math.sin(t * 7 + i) * 0.64;
      });
      motes.position.y = Math.sin(t * 0.3) * 0.26;
      arm.rotation.z = Math.sin(t * 1.3) * 0.042;
    },
  };
}
