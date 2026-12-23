import * as T from 'three';
import { box, group, batch, cyl, mesh, basic, label, ring } from './model.js';
import { surface, halo } from './textures.js';
import { breeze } from './weather.js';
import { nearest } from './expedition.js';

export const turbines = [
  [-22, -157, 'ВЭУ-1', 'Прожектор', 'Ночью ручной фонарь освещает более дальние объекты.'],
  [198, -300, 'ВЭУ-2', 'Регулятор', 'На открытой воде растёт тяга всех лодок.'],
  [-230, -418, 'ВЭУ-3', 'Термофляга', 'Запасы питьевой воды расходуются медленнее.'],
].map(([x, z, id, name, bonus]) => ({ x, z, y: 0.78, w: 11, d: 12, top: 0.78, bottom: -4, id, name, bonus }));
export function restoreTurbine(p) {
  if (p.driving || !p.grounded || Math.abs(p.y - 0.78) > 0.22) return;
  const q = nearest(turbines, p, 2.18);
  if (!q || p.turbines?.[q.id] || p.stock.metal < 2) return;
  p.turbines ??= {};
  p.turbines[q.id] = true;
  p.stock.metal -= 2;
  p.campaign.points++;
  return q;
}
export function windInteraction(p, { panel, save, tell, resume }) {
  if (p.driving || p.swimming || !p.grounded) return;
  const q = nearest(turbines, p, 2.18);
  if (!q) return;
  if (p.turbines?.[q.id]) return [q.id + ' · В сети', () => tell(q.bonus)];
  return [
    'Осмотреть генератор · ' + q.id,
    () => {
      const buttons = [['Вернуться', resume]];
      if (p.stock.metal >= 2)
        buttons.unshift([
          'Заменить контакты',
          () => {
            if (!restoreTurbine(p)) return;
            save();
            resume();
            tell(q.name + ' · +1 очко навыка', 4);
          },
          true,
        ]);
      panel(
        'turbine',
        'Западная энергосеть  /  ' + q.id,
        q.name,
        '<p>Бригада оставила снаряжение для тех, кто вернёт станции питание. Для ремонта нужно 2 металла. В рюкзаке ' +
          p.stock.metal +
          '.</p><p>' +
          q.bonus +
          '</p>',
        buttons,
      );
    },
    true,
  ];
}

// Swept, tapered blades with a twisted two-sided airfoil.
function blade() {
  const pos = [],
    idx = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12,
      a = 0.45 * (1 - u),
      w = 0.17 + 1.08 * (1 - u) * Math.min(1, u * 4 + 0.18);
    for (const k of [-1, 1]) {
      const x = k * w;
      pos.push(x * Math.cos(a) - u * u * 1.55, 0.81 + u * 22.5, x * Math.sin(a) + u * u * 0.65);
    }
    if (i) {
      const j = 2 * i;
      idx.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.addGroup(0, 66, 0);
  g.addGroup(66, 6, 1);
  return g;
}
export function windfarm(scene, geo) {
  const steel = surface(2, 0x818886),
    paint = surface(1, 0xc9cfca);
  const enamel = new T.MeshStandardMaterial({ color: 0xc5cdc9, side: T.DoubleSide });
  const tip = new T.MeshStandardMaterial({ color: 0xd44920, side: T.DoubleSide });
  const profile = blade();
  const stations = turbines.map((q, i) => {
    const root = group(scene, q.x, q.top, q.z),
      mast = group(root, 0, 0, -2);
    geo.add(q);
    geo.add({ x: q.x, z: q.z - 2, w: 3.4, d: 3.4, bottom: q.top, top: 46 });
    geo.add({ x: q.x, z: q.z + 0.17, w: 1.12, d: 0.67, bottom: q.top, top: 2.47 });
    box(root, steel, 0, -1.53, 0, 11, 3.07, 12);
    box(root, paint, 0, -0.16, 0, 11.02, 0.29, 12.02);
    mesh(mast, new T.CylinderGeometry(0.83, 1.88, 44, 28), paint, 0, 22, 0);
    cyl(mast, 0xca4b29, 0, 1.37, 0, 1.89, 1.4);
    for (let k = 0; k < 6; k++) cyl(mast, steel, 0, 6 + 6 * k, 0, 1.79 - 0.144 * k, 0.094);
    const yaw = group(mast, 0, 44, 0);
    yaw.rotation.y = 0.47 + i * 0.49;
    box(yaw, enamel, 0, 0, 0, 2.8, 2.8, 6.4);
    const rotor = group(yaw, 0, 0, 3.54);
    cyl(rotor, enamel, 0, 0, 0, 1.37, 1.87).rotation.x = Math.PI / 2;
    for (let j = 0; j < 3; j++) {
      const b = new T.Mesh(profile, [enamel, tip]);
      b.rotation.z = 2.0944 * j;
      b.castShadow = b.receiveShadow = true;
      rotor.add(b);
    }
    const details = group(root);
    box(details, 0xd39036, 0, 0.84, 0.17, 1.12, 1.66, 0.67);
    box(details, steel, 0, 1.05, 0.51, 0.78, 0.92, 0.04);
    box(details, label(q.id), 0, 2.69, -0.18, 2.28, 0.65, 0.14);
    for (const k of [-1, 1]) {
      for (let j = -5; j < 6; j += 2) {
        const x = k * 5.34;
        cyl(details, steel, x, 0.56, j, 0.054, 1.13);
        ring(details, steel, x, -0.3, j, 0.38, 0.084).rotation.y = Math.PI / 2;
      }
      for (const h of [0.5, 1.07]) box(details, 0xd09138, k * 5.34, h, 0, 0.067, 0.067, 10.1);
      geo.add({ x: q.x + k * 5.34, z: q.z, w: 0.14, d: 10.2, bottom: q.top, top: q.top + 1.1 });
      cyl(details, steel, 2.53 + 0.5 * k, 3.1, -2, 0.053, 6.2);
    }
    for (let j = 0; j < 18; j++) box(details, steel, 2.53, 0.28 + j * 0.34, -2, 1.01, 0.065, 0.072);
    geo.add({ x: q.x + 2.53, z: q.z - 2, w: 1.04, d: 0.1, bottom: q.top, top: 6.98 });
    const light = basic(0xf5bd50);
    box(details, light, 0, 1.27, 0.55, 0.4, 0.15, 0.05);
    const lamp = halo(yaw, 0, 1.74, -1, 4, 0xff3a1b, 1);
    batch(details);
    rotor.rotation.z = 1 + i * 0.12;
    return { q, root, details, rotor, lamp, light, speed: 0 };
  });
  return (p, t, dt) => {
    for (const a of stations) {
      const d2 = (p.x - a.q.x) ** 2 + (p.z - a.q.z) ** 2;
      a.root.visible = d2 < 430 * 430;
      if (!a.root.visible) continue;
      a.details.visible = d2 < 140 * 140;
      const running = !!p.turbines?.[a.q.id];
      a.light.color.setHex(running ? 0x67edba : 0xffc053);
      a.lamp.visible = running && Math.sin(t * 3) > 0;
      a.speed +=
        ((running ? Math.min(1.85, 0.58 + breeze.gust.value * 0.39) : 0) - a.speed) *
        (1 - Math.exp(-dt * 0.35));
      a.rotor.rotation.z += dt * a.speed;
    }
  };
}
