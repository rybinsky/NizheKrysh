import { kinds } from './expedition.js';
export const slots = ['fists', 'axe', 'pistol', 'rifle', 'shotgun'];
const silhouettes = {
  fists:
    'M35 26V12Q35 8 39 8H42V19H44V7Q44 5 47 5H51V18H53V6H57Q60 6 60 10V19H62V10H65Q68 10 68 14V24L64 31V37H41V32ZM35 21L31 18Q29 17 28 19L32 28L40 33L45 28L41 23L43 21H53Q57 24 50 26L43 27L45 32L57 29L61 21H43Z',
  axe: 'M23 36L26 39L63 13L66 11L62 6L57 10ZM51 6L57 2L68 6L77 6Q79 16 69 22L65 15L58 12Z',
  pistol:
    'M21 8L25 8L26 5H30V7H69L71 4H74V7H79V15H75V17H54L51 24H41L38 35L39 37H23L27 24L29 18L24 16L21 16ZM42 17L41 22H49L51 17H46L47 20H45L44 17Z',
  rifle:
    'M3 17L19 13H28V10H34V12H40V9H37V6H51V5H57V10H51V9H46V12H58L61 13H70L73 10H75V14L91 14V13H98V17H90L89 16H75L72 20H53Q54 27 59 31L52 35Q47 30 46 21H42L40 25H35L32 31L27 30L30 21H22L7 26H3ZM36 21L35 24H39L40 21Z',
  shotgun:
    'M3 21L20 15L27 16H33V13H87L90 11H92V13H98V16H80V19H91V21H79L77 23H56L54 20H47L44 25H38L36 22L31 21L24 22L5 31H3ZM38 20L39 23H43L44 20H41V22Z',
};
export const icon = (type) =>
  silhouettes[type]
    ? '<svg class="silhouette" viewBox="0 0 100 42" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' +
      silhouettes[type] +
      '"/></svg>'
    : '';
export const findWeapon = {
  fists: '',
  axe: 'Дорога к причалу  ·  или 20 марок',
  pistol: 'На причале  ·  или 45 марок',
  rifle: 'У Боцмана  ·  105 марок',
  shotgun: 'У Боцмана  ·  60 марок',
};
export function cycle(p, direction) {
  const owned = slots.filter((type) => p.owned.includes(type));
  return owned[(owned.indexOf(p.weapon) + Math.sign(direction) + owned.length) % owned.length];
}
// Mac trackpads send a decaying tail of wheel events. One short swipe
// should change exactly one slot. Discrete wheel detents stay responsive.
export function wheelGesture() {
  let last = -Infinity,
    sign = 0,
    acc = 0,
    fired = false;
  return (delta, now) => {
    if (!delta) return 0;
    if (now - last > 110 || Math.sign(delta) !== sign) {
      acc = 0;
      fired = false;
    }
    sign = Math.sign(delta);
    last = now;
    if (fired) return 0;
    acc += Math.abs(delta);
    if (acc < 4) return 0;
    fired = true;
    return sign;
  };
}
export function hotbar(el, choose) {
  const nodes = slots.map((type, i) => {
    const node = document.createElement('button');
    node.innerHTML = '<kbd>' + (i + 1) + '</kbd>' + icon(type) + '<span>' + kinds[type] + '</span>';
    node.onclick = () => choose(type);
    el.append(node);
    return node;
  });
  let stamp = '';
  return (p, aim) => {
    const next = p.weapon + p.owned.join() + !!p.driving + !!p.swimming + !!p.roll + (aim > 0.5);
    if (stamp === next) return;
    stamp = next;
    el.hidden = !!(p.driving || p.swimming || p.roll || aim > 0.5);
    nodes.forEach((node, i) => {
      const type = slots[i],
        owned = p.owned.includes(type);
      node.setAttribute('aria-pressed', String(p.weapon === type));
      node.setAttribute('aria-disabled', String(!owned));
      node.title = owned ? 'Взять  ·  ' + (i + 1) : findWeapon[type];
    });
  };
}
export const guideText =
  '<span class="controls">' +
  [
    [
      'Движение',
      [
        ['W A S D', 'Идти или плыть'],
        ['Shift', 'Спринт или быстрое плавание'],
        ['N', 'Автобег. WASD останавливает'],
        ['O', 'Община · еда, броня, отряд, склад и территории'],
        ['Пробел', 'Прыжок или подъём на край'],
        ['Z', 'Перекат по ходу движения'],
        ['X', 'Присесть или встать'],
        ['Ctrl', 'Лечь или встать · WASD ползти'],
        ['C / F', 'Камера / Разворот на 180°'],
      ],
    ],
    [
      'Оружие',
      [
        ['1 · 2', 'Кулаки · Топор'],
        ['3 · 4 · 5', 'Пистолет · Карабин · Дробовик'],
        ['Колесо', 'Сменить оружие'],
        ['ЛКМ / V', 'Удар или выстрел'],
        ['ПКМ', 'Прицелиться'],
        ['R', 'Перезарядить'],
      ],
    ],
    [
      'Выживание',
      [
        ['E', 'Взять, поговорить, сесть или выйти'],
        ['E → E', 'Разбить окно и перелезть'],
        ['B', 'Отвлечь патруль камнем'],
        ['Q', 'Использовать аптечку'],
        ['L / T', 'Фонарь / Выпить воду'],
        ['J / K', 'Журнал / Создать предмет или постройку'],
        ['U', 'Вторая волна и навыки'],
        ['M / I', 'Карта / Рюкзак'],
      ],
    ],
    [
      'Катер и меню',
      [
        ['F → W', 'Проложить курс и держать газ'],
        ['A / D', 'Повернуть влево или вправо'],
        ['Пробел', 'Тормоз'],
        ['X', 'Вернуть взгляд по курсу'],
        ['⌥ Alt', 'Удерживать для курсора'],
        ['P / Esc', 'Пауза'],
      ],
    ],
  ]
    .map(
      ([title, rows]) =>
        '<span><strong>' +
        title +
        '</strong>' +
        rows.map(([key, label]) => '<span><kbd>' + key + '</kbd>' + label + '</span>').join('') +
        '</span>',
    )
    .join('') +
  '</span><span class="controlsTail">Мышь или ← → для обзора　 ·　 H скрывает интерфейс　 ·　 G меняет погоду　 ·　 Y ускоряет время</span>';
