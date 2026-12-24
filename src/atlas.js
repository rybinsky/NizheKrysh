import { home, clearing, postOwner } from './community.js';
import { turbines } from './windfarm.js';
import { plots, shop, radio } from './expedition.js';
import { distance } from './route.js';
import { network } from './highway.js';
import { sites, prerequisite } from './campaign.js';
import { worldLimit } from './bounds.js';
export function drawMap(
  c,
  { p, room, flats, land, fleet, people, items, combat, target, roadPath, nodes = [] },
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
  const scale = size / (h ? Math.max(h.w, h.d) * 1.21 : full ? 252 : p.inCar ? 200 : 104);
  const factor = size / (full ? 660 : 170),
    r = factor / scale;
  c.scale(scale, scale);
  const focus = h || (full && Math.max(Math.abs(p.x), Math.abs(p.z)) < 93 ? { x: 0, z: 0 } : p);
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
    for (let a = -140; a <= 140; a += 20) {
      rect({ x: a + Math.round(focus.x / 20) * 20, z: focus.z, w: 0.22, d: 300 }, '#183237');
      rect({ x: focus.x, z: a + Math.round(focus.z / 20) * 20, w: 300, d: 0.22 }, '#183237');
    }
    for (const o of land.blocks) rect(o, '#596558');
    highway(c, r);
    pathLine(c, p, roadPath, r);
    for (const q of turbines) {
      dot(q, '#8bceee', 4);
      label(q, q.id, 0, -12);
    }
    for (const s of sites) {
      dot(s, p.campaign.done[s.id] ? '#79e4b2' : '#ece4c8', 4);
      if (target?.id !== s.id) label(s, s.label, 0, -11);
    }
    if (p.car) {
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

function highway(c, r) {
  c.beginPath();
  for (const [x, z, a, b] of network) {
    c.moveTo(x, z);
    c.lineTo(a, b);
  }
  c.lineCap = 'round';
  c.strokeStyle = '#29383a';
  c.lineWidth = 10.6;
  c.stroke();
  c.strokeStyle = '#c1b399';
  c.lineWidth = 1.45 * r;
  c.stroke();
}

function pathLine(c, start, path, r) {
  if (!path?.length) return;
  c.beginPath();
  c.moveTo(start.x, start.z);
  for (const q of path) c.lineTo(q.x, q.z);
  c.lineWidth = r * 2.8;
  c.strokeStyle = '#ffc46d';
  c.lineJoin = 'round';
  c.stroke();
}

// Convert the visual chart back to station hits in CSS pixels on Retina too.
export function mapPick(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - 0.5;
  const z = (event.clientY - rect.top) / rect.height - 0.5;
  const dx = x * 2 * worldLimit,
    dz = z * 2 * worldLimit;
  return sites.find((s) => Math.abs(dx - s.x) < 138 && dz - s.z > -35 && dz - s.z < 77);
}

export function worldMap(c, { p, land, fleet, target, roadPath }) {
  const w = c.canvas.width,
    r = (worldLimit * 2) / 660;
  c.save();
  c.translate(w / 2, w / 2);
  c.scale(w / (worldLimit * 2), w / (worldLimit * 2));
  const grad = c.createLinearGradient(-710, -690, 370, 620);
  grad.addColorStop(0, '#193c45');
  grad.addColorStop(1, '#0c2029');
  c.fillStyle = grad;
  c.fillRect(-worldLimit, -worldLimit, worldLimit * 2, worldLimit * 2);
  for (const grow of [20, 8, 2, 0]) {
    c.fillStyle = grow === 20 ? '#244750' : grow === 8 ? '#356066' : grow ? '#92a995' : '#4b6256';
    for (const o of land.blocks) {
      c.fillRect(o.x - o.w / 2 - grow, o.z - o.d / 2 - grow, o.w + 2 * grow, o.d + 2 * grow);
    }
  }
  c.beginPath();
  for (let i = -700; i <= 700; i += 100) {
    c.moveTo(-800, i);
    c.lineTo(800, i);
    c.moveTo(i, -800);
    c.lineTo(i, 800);
  }
  c.lineWidth = r * 0.52;
  c.strokeStyle = '#efffff22';
  c.stroke();
  highway(c, r);
  pathLine(c, p, roadPath, r);
  pathLine(c, p, fleet.path, r);
  function title(text, x, z, color = '#fff2dd', size = 16) {
    c.textAlign = 'center';
    c.font = '600 ' + size * r + 'px -apple-system, Arial';
    c.strokeStyle = '#061822';
    c.lineWidth = 4 * r;
    c.lineJoin = 'round';
    c.strokeText(text, x, z);
    c.fillStyle = color;
    c.fillText(text, x, z);
  }
  function mark(q, col, n) {
    c.fillStyle = col;
    c.lineWidth = r * 1.8;
    c.strokeStyle = '#0a1b21';
    c.beginPath();
    c.arc(q.x, q.z, n * r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  title('С  ↑', 0, -722);
  title('К А С К А Д', -495, -535, '#8fbaba', 14);
  title('Ю Ж Н Ы Й   К Р А Й', -475, 722, '#92bab6', 13);
  title('Нижний рынок', -50, 117);
  mark(clearing, '#ffd079', 5);
  title('Сосновый лог', 66, 198, '#ffdc9f', 14);
  const house = p.community && home(p);
  if (house) title('Дом', house.x, house.z - 33, '#aeeddf', 13);
  if (p.community?.event?.kind === 'siege' || p.community?.event?.kind === 'raid')
    mark(p.community.event, '#f25d48', 12);
  for (const q of turbines) {
    const col = p.turbines?.[q.id] ? '#68efbe' : '#9bd7f0';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(q.x, q.z);
      c.lineTo(q.x + 19 * Math.sin(i * 2.094), q.z - 19 * Math.cos(i * 2.094));
      c.strokeStyle = col;
      c.lineWidth = 2 * r;
      c.stroke();
    }
    title(q.id, q.x + 67, q.z + 4, col, 12);
  }
  for (const b of fleet.boats) mark(b, '#79c5fe', 3);
  for (const b of [p.car, p.pickup]) mark(b, '#ffb754', 3.4);
  for (const b of p.builds) mark(b, '#96ebbe', 3.6);
  for (const s of sites) {
    const done = p.campaign.done[s.id];
    const col =
      s.id === target.id
        ? '#ffbf62'
        : postOwner(p, s.id) === 'ash'
          ? '#ff7960'
          : postOwner(p, s.id) === 'works'
            ? '#83bddf'
            : done
              ? '#83ebbd'
              : prerequisite(p, s)
                ? '#b1c3bf'
                : '#fff7e6';
    mark(s, col, 6);
    title((done ? '✓  ' : '') + s.label, s.x, s.z + 54, col);
  }
  if (!target.campaign) mark(target, '#ffbd55', 6);
  c.fillStyle = '#efeee2';
  c.fillRect(493, 723, 200, r * 2);
  title('200 м', 593, 706, '#d1d9d1', 13);
  c.translate(p.x, p.z);
  c.rotate(p.yaw);
  c.beginPath();
  c.moveTo(0, -13 * r);
  c.lineTo(8 * r, 8 * r);
  c.lineTo(0, 4 * r);
  c.lineTo(-8 * r, 8 * r);
  c.closePath();
  c.fillStyle = '#fff';
  c.strokeStyle = '#041819';
  c.lineWidth = 2 * r;
  c.fill();
  c.stroke();
  c.restore();
}
