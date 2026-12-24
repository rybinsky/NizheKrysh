import * as T from 'three';
import { supportPlane } from './slope.js';
import { halfTrack, axle } from './road.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh, box, group, rod, ball, canvas, TAU } from './model.js';
import { halo } from './textures.js';
import { roadTyre } from './roadTyre.js';
import { truckInterior } from './truckInterior.js';
import { coachMaterials, coach } from './coach.js';
const sides = [-1, 1],
  radius = 0.415,
  rubber = 0x212121,
  iron = 0x434444,
  alloy = 0xb3b2a9,
  orange = 0xdf8529;
function bake(p, trim) {
  const groups = new Map();
  p.updateMatrixWorld();
  p.traverse((o) => {
    if (!o.isMesh) return;
    const mat = o.material.map || o.material.userData.separate ? o.material : trim;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    if (mat === trim) {
      const rgb = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) o.material.color.toArray(rgb, i * 3);
      g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    }
    if (!groups.has(mat)) groups.set(mat, []);
    groups.get(mat).push(g);
  });
  p.clear();
  for (const [mat, parts] of groups) {
    const g = mergeGeometries(parts);
    const obj = mesh(p, g, mat, 0, 0, 0);
    if (mat?.transparent) obj.castShadow = false;
    for (const part of parts) part.dispose();
  }
}

function floorEffects(p) {
  const texture = canvas(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.39, '#ffffffb0');
    g.addColorStop(1, '#ffffff00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const shadow = new T.MeshBasicMaterial({
    map: texture,
    color: 0x110c08,
    opacity: 0.79,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -3,
  });
  const ground = group(p);
  const flat = new T.PlaneGeometry(1, 1, 6, 10);
  const stamp = (x, z, w, d) => {
    mesh(ground, flat, shadow, x, 0.009, z, w, d).rotation.x = -Math.PI / 2;
  };
  stamp(0, 0, 3.36, 5.61);
  for (const x of [-halfTrack, halfTrack]) for (const s of sides) stamp(x, s * axle, 0.836, 1.16);
  bake(ground, null);
  const material = new T.MeshBasicMaterial({
    map: texture,
    color: 0xffce7a,
    transparent: true,
    opacity: 0.236,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const light = group(p);
  for (const s of sides) {
    const pool = mesh(light, flat, material, s * 1.16, 0.016, -5.577, 3.58, 7.66);
    pool.rotation.set(-Math.PI / 2, s * -0.12, 0, 'YXZ');
  }
  bake(light, null);
  // Follow curved ground under the long headlight pools and all five
  // shadow patches. Keep the untouched flat coordinates for the next pose.
  const sheets = [ground, light].map((g) => {
    const pos = g.children[0].geometry.attributes.position;
    pos.setUsage(T.DynamicDrawUsage);
    return { pos, base: pos.array.slice() };
  });
  let oldX, oldZ, oldYaw;
  return (car, plane, on) => {
    light.visible = !!on;
    if (car.x === oldX && car.z === oldZ && car.yaw === oldYaw) return;
    oldX = car.x;
    oldZ = car.z;
    oldYaw = car.yaw;
    for (const { pos, base } of sheets) {
      for (let i = 0; i < pos.count; i++)
        pos.setY(i, base[i * 3 + 1] + plane.offset(pos.getX(i), pos.getZ(i)));
      pos.needsUpdate = true;
    }
  };
}

function suspension(p) {
  for (const s of sides) {
    const z = s * axle;
    rod(p, iron, [-0.842, 0.414, z], [0.842, 0.414, z], 0.064);
    ball(p, rubber, 0, 0.408, z, 0.185, 0.147, 0.171);
    for (const side of sides) {
      const x = side * 0.582;
      rod(p, alloy, [x, 0.42, z], [x * 0.72, 0.756, z - 0.119], 0.038);
      rod(p, orange, [x, 0.42, z], [x * 0.81, 0.612, z - 0.067], 0.048);
      for (let j = 0; j < 5; j++) box(p, iron, x, 0.4 + j * 0.026, z, 0.086, 0.027, 0.483 + j * 0.125);
    }
  }
  for (const x of [-0.458, 0.458]) box(p, iron, x, 0.535, 0, 0.119, 0.137, 3.82);
}

// Short-lived world-space dust, expanded by the tyre's slip direction.
// The pool is entirely idle on asphalt after the last puff disperses.
function dustTrail(scene, sample) {
  const n = 72,
    positions = new Float32Array(n * 3);
  const opacity = new Float32Array(n),
    velocity = new Float32Array(n * 2);
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage));
  geom.setAttribute('life', new T.BufferAttribute(opacity, 1).setUsage(T.DynamicDrawUsage));
  const mat = new T.ShaderMaterial({
    vertexShader: `attribute float life;varying float fade;
     void main(){
       vec4 view=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*view;
       fade=life*smoothstep(.6,1.8,-view.z);
       gl_PointSize=clamp((630.-life*520.)/max(.1,-view.z),1.,128.);
     }`,
    fragmentShader: `varying float fade;
     void main(){
       vec2 p=gl_PointCoord-.5;
       float grain=sin(p.x*27.+fade)*cos(p.y*24.-3.*fade);
       float shape=1.-smoothstep(.01,.48,length(p)+grain*.043);
       gl_FragColor=vec4(vec3(.39,.27,.154),.163*fade*shape);
       #include <colorspace_fragment>
     }`,
    transparent: true,
    depthWrite: false,
  });
  const dust = new T.Points(geom, mat);
  dust.frustumCulled = dust.visible = false;
  scene.add(dust);
  let budget = 0,
    cursor = 0;
  return (car, dt, asphalt, brake) => {
    const speed = Math.abs(car.speed);
    if (!asphalt && speed > 1.1) {
      const cs = Math.cos(car.yaw),
        sn = Math.sin(car.yaw);
      budget += Math.min(64, speed * (brake ? 6 : 3.2)) * dt;
      while (budget >= 1) {
        budget--;
        const i = cursor++ % n;
        const x = (i % 2 ? 1 : -1) * (0.773 + 0.124 * Math.random());
        const z = Math.sign(car.speed) * (axle + Math.random() * 0.26);
        positions[i * 3] = car.x + x * cs - z * sn;
        positions[i * 3 + 2] = car.z + x * sn + z * cs;
        positions[i * 3 + 1] = sample(positions[i * 3], positions[i * 3 + 2]) + 0.11;
        velocity[i * 2] = x * cs + 0.52;
        velocity[i * 2 + 1] = x * sn + 0.17;
        opacity[i] = 0.64 + 0.36 * Math.random();
        dust.visible = true;
      }
    }
    if (!dust.visible) return;
    dust.visible = false;
    for (let i = 0; i < n; i++)
      if (opacity[i] > 0) {
        opacity[i] = Math.max(0, opacity[i] - dt * 0.87);
        positions[i * 3] += dt * velocity[i * 2];
        positions[i * 3 + 1] += dt * (0.17 + 0.38 * opacity[i]);
        positions[i * 3 + 2] += dt * velocity[i * 2 + 1];
        dust.visible = true;
      }
    geom.attributes.position.needsUpdate = geom.attributes.life.needsUpdate = true;
  };
}

export function truckArt(scene, probe, pickup = false, sample = () => 1.25) {
  const m = coachMaterials(probe, pickup),
    chassis = group(scene),
    body = new T.Group(),
    carriage = new T.Group();
  chassis.userData.roadMachine = true;
  chassis.name = pickup ? 'Рудник 16' : 'Дозор 07';
  coach(body, m, pickup);
  bake(body, m.trim);
  suspension(carriage);
  bake(carriage, m.trim);
  chassis.add(carriage);
  const pivot = group(chassis, 0, 0.82, 0);
  pivot.add(body);
  body.position.y = -0.82;
  const cabinTick = truckInterior(body, pickup);
  const tyre = roadTyre();
  const spare = tyre.clone();
  spare.position.set(-0.197, 1.108, 2.0259);
  if (!pickup) body.add(spare);
  const wheels = [];
  for (const s of sides)
    for (const e of sides) {
      const turn = group(chassis, s * halfTrack, radius, e * axle);
      const roll = group(turn);
      const rim = tyre.clone();
      rim.rotation.y = (s * Math.PI) / 2;
      roll.add(rim);
      wheels.push({ turn, roll, front: e < 0 });
    }
  const lights = sides.map((s) => ({
    front: halo(body, s * 0.676, 0.89, -2.14, 0.98, 0xffcd84, 0.42),
    rear: halo(body, s * 0.75, 0.79, 1.963, 0.603, 0xff270a, 0.28),
  }));
  const pools = floorEffects(chassis);
  const dust = dustTrail(scene, sample);
  let spin = 0;
  function animate(car, t, dt, brake, asphalt, lightsOn, driving = false) {
    cabinTick(driving, car.steer, t, dt);
    if (driving) scene.userData.seatDriver = cabinTick.seatDriver;
    const plane = supportPlane(sample, car, axle, halfTrack);
    chassis.position.set(car.x, plane.y, car.z);
    chassis.rotation.set(plane.pitch, -car.yaw, plane.roll, 'YXZ');
    const rough = T.MathUtils.smoothstep(Math.abs(car.speed), 0, 6) * (asphalt ? 0.16 : 1);
    pivot.position.y = 0.82 + rough * (Math.sin(t * 19) + 0.6 * Math.sin(t * 32)) * 0.013;
    pivot.rotation.set(
      car.pitch + 0.005 * rough * Math.cos(21 * t),
      0,
      car.roll + 0.009 * rough * Math.sin(17 * t),
      'YXZ',
    );
    spin = (spin - (dt * car.speed) / radius) % TAU;
    for (const wheel of wheels) {
      const hub = wheel.turn.position;
      hub.y = radius + plane.offset(hub.x, hub.z);
      wheel.turn.rotation.y = wheel.front ? -car.steer : 0;
      wheel.roll.rotation.x = spin;
    }
    m.head.emissiveIntensity = lightsOn ? 2.96 : 0;
    m.rear.emissiveIntensity = brake ? 2.06 : lightsOn ? 0.46 : 0.034;
    pools(car, plane, lightsOn);
    for (const { front, rear } of lights) {
      front.visible = !!lightsOn;
      rear.visible = !!(brake || lightsOn);
      rear.material.opacity = brake ? 0.43 : 0.14;
    }
    dust(car, dt, asphalt, brake);
  }
  animate(
    { x: 0, y: 1.25, z: 78, yaw: Math.PI, speed: 0, steer: 0, pitch: 0, roll: 0 },
    0,
    0,
    false,
    true,
    false,
  );
  animate.mesh = chassis;
  return animate;
}
