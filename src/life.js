import * as T from 'three';
import { bodyContact } from './stance.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { inhabitant } from './actors.js';
import { hatchet, pistol, rifle, shotgun } from './combatArt.js';
import { group, box, cyl, rod, ring, mesh, label, basic } from './model.js';
import { surface, halo } from './textures.js';
import { height } from './hydrodynamics.js';
import { distance, delta, clamp } from './route.js';
import { plots, shop } from './expedition.js';
import { regionalResidents } from './regionalResidents.js';

const weapons = { axe: hatchet, pistol, rifle, shotgun };

// Bake each kind of pickup once. Group by texture and finish, carrying the
// grip colours, labels and metal ornamentation in vertex attributes. Cloned
// instances share all GPU resources while retaining independent visibility.
function bakePickup(root) {
  const batches = new Map();
  root.updateMatrixWorld(true);
  root.traverse((part) => {
    if (!part.isMesh) return;
    const m = part.material;
    const key = m.map?.uuid || (m.isMeshBasicMaterial ? 'glow' : m.metalness > 0.45 ? 'hardware' : 'paint');
    if (!batches.has(key)) {
      const finish = m.clone();
      finish.vertexColors = true;
      finish.color.set(0xffffff);
      batches.set(key, { finish, pieces: [] });
    }
    const g = part.geometry.clone().applyMatrix4(part.matrixWorld);
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    const tint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) m.color.toArray(tint, i * 3);
    g.setAttribute('color', new T.BufferAttribute(tint, 3));
    batches.get(key).pieces.push(g);
  });
  root.clear();
  for (const { finish, pieces } of batches.values()) {
    const g = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    mesh(root, g, finish, 0, 0, 0);
  }
  return root;
}

function pickups() {
  const metal = surface(2, 0xbac4ca, 0.42, 0.62, 0.003),
    red = surface(0, 0xca5f4d, 0.53, 0.12, 0.003),
    wood = surface(3, 0xe9ba8a, 0.62, 0.03, 0.003),
    canvas = surface(1, 0x6d805d, 0.85, 0.02, 0.005),
    dark = surface(2, 0x52585a, 0.67, 0.12, 0.002),
    leather = surface(3, 0xa88a62, 0.78, 0.03, 0.004),
    yellow = surface(1, 0xeab335, 0.57, 0.22, 0.003),
    steel = new T.MeshStandardMaterial({ color: 0xbdc3c1, roughness: 0.36, metalness: 0.78 }),
    brass = new T.MeshStandardMaterial({ color: 0xf4b854, roughness: 0.31, metalness: 0.71 }),
    bone = 0xe3d5ba,
    templates = new Map();
  const rounded = (root, m, x, y, z, w, h, d, r = 0.012) =>
    mesh(root, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z);
  function build(type) {
    const root = new T.Group();
    if (weapons[type]) {
      const item = group(root);
      weapons[type](item, type === 'axe' ? red : metal, wood, dark, steel);
      // The held prop is modelled around the palm. Rest its flat side on
      // the table and align the long axis with the edge of the tabletop.
      if (type === 'axe') item.children[0].rotation.set(0, 0, 0);
      item.rotation.set(0, type === 'axe' ? 0 : -Math.PI / 2, -Math.PI / 2, 'YXZ');
      const bounds = new T.Box3().setFromObject(item, true);
      const center = bounds.getCenter(new T.Vector3());
      item.position.set(-center.x, 0.003 - bounds.min.y, -center.z);
    } else if (type === 'cell') {
      rounded(root, yellow, 0, 0.154, 0, 0.45, 0.294, 0.258, 0.023);
      rounded(root, dark, 0, 0.302, 0, 0.474, 0.05, 0.271);
      box(root, dark, 0, 0.022, 0, 0.46, 0.044, 0.265);
      for (let s of [-1, 1]) {
        cyl(root, s === 1 ? red : metal, s * 0.153, 0.346, 0, 0.041, 0.048);
        cyl(root, steel, s * 0.153, 0.383, 0, 0.022, 0.037);
        box(root, metal, s * 0.191, 0.154, 0, 0.021, 0.25, 0.265);
        rod(root, dark, [s * 0.084, 0.306, -0.029], [s * 0.084, 0.439, -0.029], 0.014);
        const face = group(root);
        face.rotation.y = s < 0 ? Math.PI : 0;
        box(face, label('12 В  •  60 Ач', '#252b2b', '#edd293'), 0, 0.17, 0.131, 0.284, 0.075, 0.004);
      }
      rod(root, dark, [-0.084, 0.439, -0.029], [0.084, 0.439, -0.029], 0.019);
      for (let i = 0; i < 5; i++)
        box(root, basic(i === 4 ? 0xd35017 : 0x8dea9c), i * 0.025 - 0.05, 0.331, 0.081, 0.019, 0.007, 0.034);
    } else if (type === 'rounds') {
      rounded(root, canvas, 0, 0.078, 0, 0.372, 0.153, 0.228);
      box(root, metal, 0, 0.16, 0, 0.362, 0.024, 0.219);
      const lid = group(root, 0, 0.147, -0.103);
      lid.rotation.x = -0.39;
      rounded(lid, canvas, 0, 0.109, 0, 0.385, 0.235, 0.026);
      box(lid, metal, 0, 0.11, 0.015, 0.338, 0.18, 0.008);
      for (let s of [-1, 1]) {
        box(root, steel, s * 0.119, 0.118, 0.117, 0.031, 0.079, 0.012);
        for (let i = 0; i < 9; i++) {
          const x = (i - 4) * 0.036,
            z = s * 0.049;
          cyl(root, s > 0 ? red : brass, x, 0.198, z, 0.013, 0.068);
          cyl(root, brass, x, 0.234, z, 0.014, 0.009);
          cyl(root, metal, x, 0.239, z, 0.005, 0.002);
        }
      }
    } else if (type === 'med') {
      rounded(root, red, 0, 0.094, 0, 0.396, 0.188, 0.252, 0.036);
      rounded(root, dark, 0, 0.118, 0, 0.398, 0.014, 0.254, 0.006);
      for (let i = 0; i < 2; i++) {
        box(root, bone, 0, 0.19, 0, i ? 0.13 : 0.039, 0.005, i ? 0.039 : 0.13);
        box(root, bone, 0, 0.089, 0.127, i ? 0.106 : 0.03, i ? 0.03 : 0.106, 0.005);
        const x = i ? 0.135 : -0.135;
        box(root, steel, x, 0.119, 0.126, 0.041, 0.06, 0.014);
        box(root, dark, x, 0.123, 0.135, 0.029, 0.015, 0.004);
      }
      for (let x of [-0.07, 0.07]) rod(root, dark, [x, 0.177, -0.077], [x, 0.218, -0.074], 0.009);
      rod(root, dark, [-0.07, 0.218, -0.074], [0.07, 0.218, -0.074], 0.011);
    } else if (type === 'money') {
      rounded(root, leather, -0.036, 0.029, -0.032, 0.22, 0.054, 0.136);
      for (let i = 0; i < 8; i++) {
        const x = 0.082 * Math.cos(i * 1.4),
          z = 0.047 * Math.sin(i * 1.4) - 0.022;
        cyl(root, brass, x, 0.061 + 0.003 * i, z, 0.034, 0.007);
      }
      for (let j = 0; j < 3; j++) {
        const x = (j - 1) * 0.079,
          z = 0.078;
        for (let i = 0; i < 7 - j * 2; i++) cyl(root, brass, x, i * 0.01 + 0.005, z, 0.038, 0.009);
        ring(root, brass, x, 0.07 - j * 0.02, z, 0.028, 0.0026).rotation.x = Math.PI / 2;
      }
    } else {
      rounded(root, canvas, 0, 0.135, 0, 0.464, 0.27, 0.29, 0.067);
      rounded(root, leather, 0, 0.13, 0.144, 0.237, 0.149, 0.076, 0.024);
      rounded(root, canvas, 0, 0.17, 0.179, 0.233, 0.052, 0.025);
      cyl(root, wood, 0, 0.294, -0.038, 0.067, 0.454).rotation.z = Math.PI / 2;
      for (let s of [-1, 1]) {
        rounded(root, leather, s * 0.156, 0.18, -0.017, 0.039, 0.37, 0.31, 0.018);
        box(root, brass, s * 0.156, 0.16, 0.141, 0.053, 0.062, 0.015);
        box(root, dark, s * 0.156, 0.16, 0.15, 0.033, 0.039, 0.008);
        box(root, steel, s * 0.156, 0.16, 0.157, 0.013, 0.04, 0.007);
      }
      cyl(root, metal, 0.232, 0.133, 0.018, 0.069, 0.163);
      cyl(root, dark, 0.232, 0.231, 0.018, 0.047, 0.042);
    }
    return bakePickup(root);
  }
  return (type, drifting) => {
    const key = drifting ? 'raft' : type;
    if (!templates.has(key)) {
      const model = build(type);
      if (drifting) {
        const raft = new T.Group();
        for (let i = -2; i <= 2; i++) box(raft, wood, 0, -0.099, 0.131 * i, 0.817, 0.198, 0.128);
        for (let s of [-1, 1]) box(raft, dark, 0.314 * s, -0.101, 0, 0.036, 0.22, 0.675);
        model.add(bakePickup(raft));
      }
      templates.set(key, model);
    }
    return templates.get(key).clone();
  };
}

const names = [
  'Мира',
  'Лев',
  'Тимур',
  'Нина',
  'Егор',
  'Кира',
  'Саша',
  'Антон',
  'Ольга',
  'Женя',
  'Олег',
  'Илья',
  'Лена',
  'Марина',
  'Гриша',
  'Фёдор',
];
const male = new Set(['Лев', 'Тимур', 'Егор', 'Саша', 'Антон', 'Олег', 'Илья', 'Гриша', 'Фёдор', 'Боцман']);
const jobs = ['фельдшер', 'связист', 'рыбак', 'гидролог', 'механик', 'штурман'];

// Residents are incapacitated rather than removed from the neighbourhood.
// This keeps the armourer and other quest contacts available after recovery.
export function residentCare(people, medkit) {
  const saveResidents = () =>
    people.map(({ id, x, z, hp, alarm, recovery }) => ({ id, x, z, hp, alarm, recovery }));
  function restoreResidents(entries) {
    for (const data of entries || []) {
      const a = people[data.id];
      if (!a || !Number.isFinite(data.hp)) continue;
      Object.assign(a, {
        hp: clamp(data.hp, 0, 100),
        recovery: clamp(data.recovery || 0, 0, 48),
        alarm: clamp(data.alarm || 0, 0, 8),
        fall: data.hp ? 0 : 1,
      });
      if (Number.isFinite(data.x) && Number.isFinite(data.z)) {
        a.x = data.x;
        a.z = data.z;
      }
    }
  }
  function aid(p, visible, tell, save) {
    let person = null,
      range = 2.1;
    for (const a of people) {
      if (a.hp > 0 || Math.abs(a.y - p.y) > 1) continue;
      const d = distance(a, p);
      // Allow treatment across the counter at the same range as trading.
      const counter = a.trader && distance(p, shop) < 2.39 && p.z > 52.9;
      if (!counter && d > range) continue;
      if (!visible(a, a.y + (counter ? 1.46 : 1.02))) continue;
      person = a;
      range = d;
      if (counter) break;
    }
    if (!person) return;
    // E must still be able to pick up the kit while standing by Yakov.
    if (
      !p.med &&
      medkit &&
      !medkit.taken &&
      distance(medkit, p) < 2.01 &&
      Math.abs(medkit.y - p.y) < 1.54 &&
      visible(medkit, medkit.y + 0.19)
    )
      return;
    const label = p.med > 0 ? 'Помочь · аптечка · ' + person.name : 'Нужна аптечка · ' + person.name;
    return [
      label,
      () => {
        if (person.hp > 0) return;
        if (!p.med) {
          if (person.engineer && !person.rescued) {
            tell(
              medkit && !medkit.taken
                ? 'Аптечка у шкафа слева от стола'
                : 'Аптечка есть у Боцмана или в соседнем доме',
            );
            return;
          }
          tell('Нет аптечки. Восстановление через ' + Math.ceil(person.recovery) + ' с');
          return;
        }
        p.med--;
        Object.assign(person, { hp: 80, stun: 0, alarm: 0, recovery: 0, threat: null, pushX: 0, pushZ: 0 });
        if (person.engineer && !person.rescued) {
          person.rescued = p.rescued = true;
          p.marks += 35;
          tell('Яков спасён  ·  +35 марок и ключ от мастерской', 4);
        } else tell(person.name + ' · Первая помощь оказана');
        save();
      },
    ];
  }
  return { saveResidents, restoreResidents, aid };
}

export function recovery(a, dt) {
  a.stun = Math.max(0, a.stun - dt);
  if (!a.hp) {
    if (a.engineer && !a.rescued) {
      a.fall = 1;
      return;
    }
    a.recovery = Math.max(0, a.recovery - dt);
    if (a.recovery === 0) {
      a.hp = 45;
      a.threat = null;
    }
  }
  a.fall = clamp(a.fall + dt * (a.hp > 0 ? -1.18 : 2.18), 0, 1);
}

// Lower the pelvis onto a folded leg. World-space targets avoid depending
// on how the two rigs orient their local bone axes.
function kneel(a, f) {
  const root = a.art.root;
  if (!a.legs)
    a.legs = ['l', 'r'].map((k) => ['Thigh', 'Shin', 'Foot'].map((n) => root.getObjectByName(k + n)));
  const pos = new T.Vector3(),
    dir = new T.Vector3(),
    parent = new T.Quaternion(),
    offset = new T.Quaternion();
  function point(from, to, x, y, z) {
    if (!from || !to) return;
    const axis = to.getWorldPosition(dir).sub(from.getWorldPosition(pos)).normalize();
    const target = pos
      .set(x, y, z)
      .normalize()
      .applyAxisAngle(new T.Vector3(0, 1, 0), root.rotation.y);
    from.parent.getWorldQuaternion(parent);
    offset.setFromUnitVectors(axis, target);
    offset.multiply(parent).premultiply(parent.invert()).multiply(from.quaternion);
    from.quaternion.slerp(offset, f);
  }
  for (let i = 0; i < 2; i++) {
    const [thigh, knee, foot] = a.legs[i];
    point(thigh, knee, i ? 0.24 : -0.21, i ? -1 : -0.14, i ? -0.12 : -1);
    point(knee, foot, 0, i ? -0.085 : -1, i ? 1 : 0.15);
  }
}

// Yield sideways before a collision. The lane is deliberately kept free
// after the player passes so the resident cannot pin them against a wall.
function stroll(a, p, t, dt, geo) {
  const x = a.x,
    z = a.z,
    root = a.art.root,
    near = distance(a, p);
  const sameLevel = !p.driving && !p.swimming && !p.transition && Math.abs(a.y - p.y) < 1.35;
  const fleeing = a.alarm > 0 && !!a.threat;
  const facingPlayer = sameLevel && near < 2.37 && !fleeing;
  const resting = a.stun > 0 || !a.hp || a.fall > 0.01;
  const free = (x, z) =>
    !geo || (geo.clear(x, a.y, z, 0.26) && Math.abs(geo.floor(x, z, a.y + 0.1, 0.12) - a.y) < 0.12);
  if (!a.trader && Math.abs(a.pushX) + Math.abs(a.pushZ) > 0.01) {
    const drag = Math.exp(-dt * 9),
      step = (1 - drag) / 9;
    const nx = x + step * a.pushX,
      nz = z + step * a.pushZ;
    if (free(nx, nz)) {
      a.x = nx;
      a.z = nz;
    }
    a.pushX *= drag;
    a.pushZ *= drag;
  }
  if (resting) {
    a.speed = 0;
  } else if (!a.trader) {
    if (a.yield && (!facingPlayer || distance(a, a.yield) < 0.033)) {
      a.yield = null;
      a.speed = 0;
    }
    if (!a.yield && facingPlayer && near < 1.42 && p.speed > 0.13) {
      const vx = p.vx / p.speed,
        vz = p.vz / p.speed;
      const across = vx * (z - p.z) - vz * (x - p.x);
      if (vx * (x - p.x) + vz * (z - p.z) > 0 && Math.abs(across) < 0.68) {
        for (let s of [across < 0 ? -1 : 1, across < 0 ? 1 : -1]) {
          const d = 0.84 - s * across;
          const u = x - s * vz * d,
            v = z + s * vx * d;
          if (free(u, v) && free((x + u) / 2, (z + v) / 2)) {
            a.yield = { x: u, z: v };
            break;
          }
        }
      }
    }
    if (fleeing) {
      a.forward = distance(a.threat, a.goal) > distance(a.threat, a.origin);
      a.wait = 0;
    }
    const dest = a.yield || (a.forward ? a.goal : a.origin);
    const d = distance(a, dest);
    if (!a.yield && !facingPlayer && d < 0.033) {
      a.forward = !a.forward;
      a.wait = a.alarm > 0 ? 0.05 : 0.38 + (a.id % 3) * 0.21;
    }
    a.wait = Math.max(0, a.wait - dt);
    const desired =
      facingPlayer && !a.yield
        ? Math.atan2(x - p.x, z - p.z)
        : d > 0.033
          ? Math.atan2(x - dest.x, z - dest.z)
          : root.rotation.y;
    const angle = delta(desired - root.rotation.y);
    root.rotation.y += clamp(angle, -dt * 5, dt * 5);
    // Stop for the turn. Running and walking are in metres per second,
    // independent of the length of the patrol and the simulation frame rate.
    const moving = (a.yield || (!a.wait && !facingPlayer)) && Math.abs(angle) < 0.35;
    const pace = a.yield ? 1.54 : a.alarm > 0 ? 3.32 : 1.08 + 0.11 * (a.id % 4);
    const target = moving ? Math.min(pace, Math.sqrt(7.8 * d)) : 0;
    a.speed += clamp(target - a.speed, -dt * 6, dt * 4.4);
    if (d > 0.001 && Math.abs(angle) < 0.4) {
      const amount = Math.min(1, (a.speed * dt) / d);
      const u = x + (dest.x - x) * amount,
        v = z + (dest.z - z) * amount;
      if (free(u, v)) {
        a.x = u;
        a.z = v;
      } else {
        a.forward = !a.forward;
        a.yield = null;
        a.speed = 0;
      }
    }
  } else {
    const yaw = facingPlayer ? Math.atan2(x - p.x, z - p.z) : Math.PI;
    root.rotation.y += clamp(delta(yaw - root.rotation.y), -dt * 4, dt * 4);
  }
  const contact = bodyContact(p, a);
  const gap = distance(a, contact);
  if (sameLevel && gap < 0.64) {
    const nx = gap > 0.001 ? (contact.x - a.x) / gap : Math.cos(p.yaw),
      nz = gap > 0.001 ? (contact.z - a.z) / gap : Math.sin(p.yaw);
    const room = 0.64 - gap;
    const ux = p.x + nx * room,
      uz = p.z + nz * room;
    if (
      geo &&
      (p.low ? geo.canProne(p, ux, p.y, uz, p.crawlYaw) : geo.clear(ux, p.y, uz)) &&
      (!p.grounded || Math.abs(geo.floor(ux, uz, p.y + 0.06) - p.y) < 0.14)
    ) {
      p.x = ux;
      p.z = uz;
      const into = Math.min(0, p.vx * nx + p.vz * nz);
      p.vx -= nx * into;
      p.vz -= nz * into;
    } else if (!a.trader && free(a.x - nx * room, a.z - nz * room)) {
      a.x -= nx * room;
      a.z -= nz * room;
    }
  }
  root.visible = near < 58;
  if (root.visible) {
    const f = T.MathUtils.smoothstep(a.fall, 0, 1);
    root.position.set(a.x, a.y - 0.46 * f, a.z);
    const flinch = 0.14 * Math.sin((Math.PI * a.stun) / 0.34);
    const lean = (a.alarm > 0 ? -0.075 : 0) + flinch - 0.24 * f;
    root.rotation.x += (lean - root.rotation.x) * (1 - Math.exp(-dt * 19));
    if (near > 26 && !a.alarm && !f && !a.stun && t - a.poseTime < 1 / 18) return;
    a.poseTime = t;
    a.art.animate(
      t,
      resting ? 0 : Math.min(4.2, Math.hypot(a.x - x, a.z - z) / Math.max(0.0001, dt)),
      a.alarm || f,
      p,
      f,
      a.stun,
      a.hitSide,
    );
    if (f > 0) kneel(a, f);
  }
}

// Append after the original pickups so that indices in older saves stay valid.
export function shipyardKit(geo) {
  const house = plots[3];
  const x = house.x - 1.2,
    y = house.base;
  for (const offset of [1.05, 1.32, 1.65]) {
    const z = house.z + offset;
    if (geo.clear(x, y, z) && Math.abs(geo.floor(x, z, y + 0.02) - y) < 0.01)
      return { x, z, y: y + 0.007, floor: y, forEngineer: true };
  }
  throw new Error('Нет места для аптечки у шкафа в доме 4');
}

export function life(scene, flats, geo) {
  const people = [],
    items = [],
    model = pickups();
  const spots = [
    ...flats.residents,
    { x: -6, z: 52.16, toX: -6, toZ: 52.16, y: 1.25, trader: true },
    { x: 1.86, z: 51, toX: 1.86, toZ: 64, y: 1.25 },
    { x: -1.7, z: 66, toX: -1.7, toZ: 56, y: 1.25 },
    { x: 31.9, z: -60, toX: 31.9, toZ: -64, y: 1.25 },
    { x: -37.8, z: -4.35, toX: -35.5, toZ: -4.35, y: 1.25, building: 3, level: 0, engineer: true },
    ...regionalResidents,
  ];
  for (const [i, a] of spots.entries()) {
    const name = a.name ?? (a.engineer ? 'Яков' : a.trader ? 'Боцман' : names[i % names.length]),
      isMale = a.isMale ?? (!!a.engineer || male.has(name));
    const art = inhabitant(scene, a.look ?? i, isMale);
    if (a.region) art.root.visible = false;
    art.root.rotation.order = 'YXZ';
    art.root.rotation.y = a.trader ? Math.PI : Math.atan2(a.x - a.toX, a.z - a.toZ);
    people.push({
      ...a,
      art,
      id: i,
      isMale,
      origin: { x: a.x, z: a.z },
      goal: { x: a.toX, z: a.toZ },
      name,
      job: a.job ?? (a.engineer ? 'мастер верфи' : a.trader ? 'оружейник' : jobs[i % jobs.length]),
      speed: 0,
      forward: true,
      wait: 0,
      civilian: true,
      hp: a.engineer ? 0 : 100,
      fall: a.engineer ? 1 : 0,
      recovery: 0,
      stun: 0,
      pushX: 0,
      pushZ: 0,
      alarm: 0,
      helped: false,
    });
  }
  function add(a, type, drifting = false) {
    const obj = model(type, drifting),
      it = { ...a, type, obj, drifting, taken: false, id: items.length };
    scene.add(obj);
    obj.position.set(it.x, it.y, it.z);
    obj.rotation.y = a.floor != null ? 0.17 * Math.sin(it.id * 2.41) : it.id * 2.41 + 0.28;
    it.flare = halo(
      obj,
      0,
      weapons[type] ? 0.125 : 0.33,
      0,
      type === 'cell' ? 1.45 : 0.49,
      type === 'cell' ? 0xffbb33 : 0x94ffff,
      0.41,
    );
    items.push(it);
    return it;
  }
  add({ x: 0, z: 51.6, y: 1.26 }, 'axe');
  add({ x: -1.16, z: 45, y: 0.716 }, 'pistol');
  add({ x: 1.55, z: 40, y: 0.716 }, 'rounds');
  for (const [i, a] of flats.loot.entries()) {
    const home = plots[3];
    const quest = distance(home, a) < 6 && Math.abs(a.floor - home.base) < 0.3;
    add(a, quest ? 'cell' : ['shotgun', 'med', 'pistol', 'rounds', 'axe', 'rifle', 'shotgun'][i % 7]);
  }
  for (const [x, z] of [
    [-12, 25],
    [16, 20],
    [-32, 25],
    [-28, -23],
    [9, -54],
    [51, -26],
    [66, 56],
    [-81, -21],
  ])
    add({ x, z, y: 0.16 }, 'pack', true);
  const medkit = add(shipyardKit(geo), 'med');
  function fright(x, z, r) {
    for (let a of people)
      if (!a.trader && Math.hypot(x - a.x, z - a.z) < r) {
        a.alarm = Math.max(6, a.alarm);
        a.threat = { x, z };
      }
  }
  function tick(t, dt, p, bots) {
    for (const a of people) {
      recovery(a, dt);
      a.alarm = Math.max(0, a.alarm - dt);
      if (!a.alarm) a.threat = null;
      if (distance(a, p) > (a.region ? 70 : 135)) {
        a.art.root.visible = false;
        continue;
      }
      const threat = bots.find((b) => {
        if (!(b.hp > 0 && Math.abs(b.y - a.y) < 1.3 && distance(b, a) < 6)) return false;
        const d = new T.Vector3(b.x - a.x, b.y - a.y, b.z - a.z),
          r = d.length();
        return !geo.ray({ x: a.x, y: a.y + 1.44, z: a.z }, d.normalize(), r);
      });
      if (threat) {
        a.alarm = Math.max(a.alarm, 3);
        a.threat = threat;
      }
      stroll(a, p, t, dt, geo);
    }
    for (const i of items) {
      if (i.taken) continue;
      const d = distance(i, p);
      i.obj.visible = d < (i.type === 'cell' || i.drifting ? 52 : 19);
      if (i.drifting) {
        i.obj.position.y = i.y = height(i.x, i.z, t) + 0.159;
        i.obj.rotation.z = Math.sin(i.id + t * 2) * 0.087;
        i.obj.rotation.x = 0.088 * Math.cos(t * 1.65 + i.z);
        i.obj.position.x = i.x += 0.14 * dt * Math.sin(t * 0.122 + i.id);
        i.obj.position.z = i.z += 0.11 * dt * Math.cos(t * 0.13 + i.id);
      }
      if (i.obj.visible) i.flare.material.opacity = 0.31 + 0.13 * Math.sin(t * 3 + i.id);
    }
  }
  return {
    ...residentCare(people, medkit),
    people,
    items,
    medkit,
    cell: items.find((i) => i.type === 'cell'),
    fright,
    tick,
    add,
  };
}
