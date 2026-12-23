import { plots, shop, radio } from './expedition.js';
import { distance } from './route.js';
export function drawMap(
  c,
  { p, room, flats, land, fleet, people, items, combat, target, nodes = [] },
  full = false,
) {
  const size = c.canvas.width,
    h = room?.house,
    level = room?.level,
    base = h?.base + 3.2 * level;
  c.save();
  c.clearRect(0, 0, size, size);
  c.fillStyle = '#091d22';
  c.fillRect(0, 0, size, size);
  c.translate(size / 2, size / 2);
  const scale = size / (h ? Math.max(h.w, h.d) * 1.21 : full ? 252 : 104);
  const factor = size / (full ? 660 : 170),
    r = factor / scale;
  c.scale(scale, scale);
  const focus = h || (full ? { x: 0, z: 0 } : p);
  c.translate(-focus.x, -focus.z);
  const rect = (o, col) => {
    c.fillStyle = col;
    c.fillRect(o.x - o.w * 0.5, o.z - o.d * 0.5, o.w, o.d);
  };
  const dot = (a, color, n = 3) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(a.x, a.z, n * r, 0, Math.PI * 2);
    c.fill();
  };
  const label = (pt, str, x, y, color = '#fdf6df') => {
    if (!full) return;
    c.font = 'bold ' + 14 * r + 'px Arial';
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.strokeStyle = '#05171bea';
    c.lineWidth = r * 4;
    c.strokeText(str, pt.x + x * r, pt.z + y * r);
    c.fillStyle = color;
    c.fillText(str, pt.x + x * r, pt.z + y * r);
  };
  if (h) {
    rect(h, '#3b4843');
    for (const o of flats.solids) {
      if (
        o.bottom > base + 1.9 ||
        o.top < base + 0.01 ||
        Math.abs(o.x - h.x) > h.w / 2 + 0.15 ||
        Math.abs(o.z - h.z) > h.d / 2 + 0.15 ||
        o.open
      )
        continue;
      rect(o, o.top > base + 1.8 ? '#b0b4a0' : '#788376');
    }
    for (const q of flats.windows)
      if (q.building === h.id && q.level === level)
        rect({ ...q, w: q.nx ? 0.38 : q.w, d: q.nz ? 0.38 : q.w }, q.broken ? '#3b4843' : '#8bd9e4');
    for (const q of flats.doors)
      if (q.building === h.id && q.level === level) {
        rect({ ...q, d: 0.29 }, q.open ? '#3b4843' : q.locked ? '#e99456' : '#76cfad');
        label(q, q.locked ? 'Замок' : q.open ? 'Проход' : 'Дверь', 0, -12);
      }
    for (const a of flats.ladders)
      if (Math.abs(a.low - base) < 0.1 || Math.abs(a.high - base) < 0.1) {
        dot(a, '#ffc47d', 4);
        label(a, a.low < base ? 'Вниз' : 'Вверх', 0, -11);
      }
    label({ x: h.x, z: h.z - h.d * 0.28 }, 'Мастерская', 0, 0, '#ded7bd');
    label({ x: h.x, z: h.z + h.d * 0.3 }, 'Жилая комната', 0, 0, '#ded7bd');
  } else {
    for (let a = -160; a <= 160; a += 20) {
      rect({ x: a, z: 0, w: 0.22, d: 320 }, '#183237');
      rect({ x: 0, z: a, w: 320, d: 0.22 }, '#183237');
    }
    for (const o of land.blocks) rect(o, '#596558');
    if (p.car) {
      rect({ x: 0, z: 90, w: 202, d: 9 }, '#353b36');
      rect({ x: 0, z: 81, w: 8, d: 18 }, '#353b36');
      dot(p.car, '#efb062', 4);
      label(p.car, 'Дозор', 33, 7);
      if (p.pickup) {
        dot(p.pickup, '#efb062', 4);
        label(p.pickup, 'Пикап', 0, -11);
      }
      label({ x: -80, z: 104 }, 'Блокпост', 0, 14, '#ffaa86');
      label({ x: 80, z: 104 }, 'Стоянка', 0, 14);
    }
    for (const o of plots) {
      rect(o, '#a3a89b');
      rect({ ...o, w: o.w - 1.15, d: o.d - 1.15 }, '#5d6b66');
    }
    if (fleet.path.length) {
      c.beginPath();
      c.moveTo(p.x, p.z);
      for (const pt of fleet.path) c.lineTo(pt.x, pt.z);
      c.lineWidth = r * 1.55;
      c.strokeStyle = '#ffcb73';
      c.setLineDash([r * 4, r * 3]);
      c.stroke();
      c.setLineDash([]);
    }
    for (const b of fleet.boats) {
      dot(b, '#6ac2ed', 3);
      if (full && distance(shop, b) > 20) label(b, b.name, 0, 16);
    }
    dot(shop, '#f6cc75', 4);
    label(shop, 'Боцман', -43, -8);
    label({ x: 0, z: 69 }, 'НИЖНИЙ РЫНОК', 0, 0);
    label({ x: -44, z: -26 }, 'СУДОВЕРФЬ', 0, 0);
    label({ x: 34, z: -89 }, 'РЕТРАНСЛЯТОР', 0, 0);
    dot(radio, '#fff1c7', 3);
  }
  for (const q of nodes) {
    if (h ? Math.abs(q.y - base) > 0.35 : !full && distance(q, p) > 14) continue;
    c.fillStyle = '#faf2da';
    c.fillRect(q.x - 1.7 * r, q.z - 1.7 * r, 3.4 * r, 3.4 * r);
  }
  if (!h)
    for (const q of p.builds || []) {
      c.strokeStyle = '#8ce5cc';
      c.lineWidth = 1.2 * r;
      c.strokeRect(q.x - 3 * r, q.z - 3 * r, 6 * r, 6 * r);
    }
  for (const a of items)
    if (!a.taken && (h ? Math.abs((a.floor ?? a.y) - base) < 0.35 : distance(a, p) < 12))
      dot(a, '#e4dac6', 2);
  for (const a of people)
    if (h ? Math.abs(base - a.y) < 0.35 : full || distance(a, p) < 19)
      dot(a, a.hp === 0 ? '#ffcc75' : '#80dfbf', 2.8);
  for (const a of combat.bots)
    if (a.hp > 0 && distance(a, p) < 34 && (!h || Math.abs(base - a.y) < 1.75)) {
      c.save();
      c.translate(a.x, a.z);
      c.rotate(Math.PI / 4);
      c.fillStyle = '#ff604a';
      c.fillRect(-3 * r, -3 * r, 6 * r, 6 * r);
      c.restore();
    }
  if (target) {
    c.save();
    c.translate(target.x, target.z);
    c.rotate(0.7854);
    c.fillStyle = '#ffb04e';
    c.fillRect(-4 * r, -4 * r, 8 * r, 8 * r);
    c.restore();
    if (!h) label(target, target.label || (p.stage ? 'Маяк' : 'Батарея'), 0, -12, '#ffca70');
  }
  c.translate(p.x, p.z);
  c.rotate(p.yaw);
  c.fillStyle = '#fff';
  c.strokeStyle = '#102229';
  c.lineWidth = 1.25 * r;
  c.beginPath();
  c.moveTo(0, -10 * r);
  c.lineTo(6 * r, 6 * r);
  c.lineTo(0, 3 * r);
  c.lineTo(-6 * r, 6 * r);
  c.closePath();
  c.stroke();
  c.fill();
  c.restore();
}
