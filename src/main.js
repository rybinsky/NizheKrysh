import { launch, hasSave, guideText } from './survival.js';
let survivalMode = false;
import { plotRoute, guidance } from './navigation.js';
import { follow, chaseState } from './camera.js';
import { optics } from './optics.js';
import { breeze, climate } from './weather.js';
import { floatHull, dynamics } from './hydrodynamics.js';
import { decoded } from './textures.js';
import { chart } from './chart.js';
import * as T from 'three';
import { air } from './air.js';
import { cutter } from './boat.js';
import { district } from './city.js';
import { apartment } from './dive.js';
import { v } from './model.js';
import {
  sites,
  start,
  stationStart,
  course,
  distance,
  goal,
  delta,
  clamp,
  steer,
  diveStart,
  swim,
  canPickUp,
  opened,
} from './route.js';
import { sound, hum, tone, ring, audioToggle } from './sound.js';
const $ = (id) => document.getElementById(id),
  keys = new Set();
let b = start(),
  d,
  mode = 'home',
  paused = false,
  render,
  renderer,
  city,
  boat,
  sky,
  under,
  cam,
  scene;
let solarClock = 0,
  t = 0,
  old = 0,
  nextRing = 0,
  alertEnd = 0,
  hot = -1,
  align = false,
  choices = [],
  mute = false,
  view = 0,
  drag = 0,
  done = false;
let coursePath = [];
let chase = chaseState();
let pointer = null,
  tilt = 0.0,
  mouseY = 0,
  tilt0 = 0,
  zoom = 1;
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
const controls =
  'W / S — ход вперёд и назад. A / D — поворот. Пробел — тормоз. F проложит курс в обход зданий. Удерживай W. Ручной поворот или торможение отменяют наведение. M открывает карту. C переключает вид с носа и с кормы. G переключает дождь. Удерживай T, чтобы ускорить ход солнца. H скрывает и возвращает приборы. Следи за препятствиями на радаре. Зажми кнопку мыши для обзора. Колесо меняет расстояние до катера.<br><br>На дроне A / D смещают вбок, Shift опускает, пробел поднимает. R возвращает на катер. Для действия нажми E. Esc ставит игру на паузу.';
function tell(msg, sec = 3) {
  $('notice').textContent = msg;
  alertEnd = t + sec;
}
function panel(tag, title, text, actions, call = false, proof = false) {
  if (renderer) hum(0, false);
  paused = true;
  pointer = null;
  keys.clear();
  choices = actions;
  $('hud').hidden = true;
  $('screen').hidden = false;
  $('screen').className = call ? 'call' : '';
  $('phoneArt').hidden = !call;
  $('screen').innerHTML =
    (proof
      ? `<div id="proof"><svg viewBox="0 0 230 144" fill="none" stroke="#27548a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 91 Q13 47 67 41 C117 32 116 93 172 73 Q154 59 166 37 Q188 43 187 61 Q196 36 217 40 Q216 70 189 76 Q139 133 74 126 Q30 124 23 91 M21 86 Q37 99 60 91 M87 90 Q64 126 115 94 M70 30 Q70 12 51 12 M77 30 Q87 5 104 15"/><circle fill="#265686" cx="54" cy="67" r="3"/></svg>Номер бабушки — 47-03</div>`
      : '') +
    '<div class="panel"><small>' +
    tag +
    '</small>' +
    (title ? '<h2>' + title + '</h2>' : '') +
    '<p>' +
    text +
    '</p><div class="choices"></div></div>';
  const container = $('screen').querySelector('.choices');
  actions.forEach(([label, fn], i) => {
    const el = document.createElement('button');
    el.textContent = label;
    if (!i) el.className = 'primary';
    el.onclick = () => {
      tone(420, 0.15, 0.08);
      fn();
    };
    container.append(el);
  });
  $('screen').scrollTop = 0;
}
function resume() {
  choices = [];
  keys.clear();
  $('interact').hidden = true;
  paused = false;
  $('screen').hidden = $('phoneArt').hidden = true;
  $('hud').hidden = mode === 'home';
  $('hud').classList.toggle('wet', mode === 'dive');
  old = performance.now();
}
function map() {
  panel('Каскадское водохранилище', 'Карта района', chart(b, city.rects, done, align ? coursePath : []), [
    ['Закрыть карту', resume],
  ]);
}
function pause() {
  const actions = [
    ['Продолжить', resume],
    ['Управление', () => panel('Памятка', 'Управление', controls, [['Назад', pause]])],
    [
      mute ? 'Включить звук' : 'Выключить звук',
      () => {
        mute = !audioToggle();
        pause();
      },
    ],
  ];
  if (mode === 'boat') actions.push(['Карта района', map]);
  if (mode === 'dive') actions.push(['На катер', surface]);
  actions.push([
    'Начать заново',
    () =>
      panel('Новый рейс', 'Начать сначала?', 'Текущий рейс будет завершён.', [
        ['Отмена', resume],
        ['Начать заново', reset],
      ]),
  ]);
  panel(
    'Рейс 07',
    'Пауза',
    mode === 'dive'
      ? 'Погружение у квартиры 47. ' + diveTip()
      : done
        ? 'Свободное плавание. Письма из буёв — ' + b.mail.filter(Boolean).length + ' из 3.'
        : 'Цель рейса — ' +
          sites[goal(b)].name.toLowerCase() +
          '. На карте отмечены препятствия и три почтовых буя.',
    actions,
  );
}
function surface() {
  mode = 'boat';
  b.speed = 0;
  Object.assign(b, dynamics());
  align = false;
  view = 0;
  tilt = 0;
  zoom = 1;
  hot = -1;
  resume();
  tell('', 0);
}
function reset() {
  chase = chaseState();
  solarClock = 0;
  breeze.rain = false;
  breeze.squall.value = 0;
  zoom = 1;
  tilt = 0;
  $('hud').classList.remove('clean');
  b = start();
  done = false;
  t = 0;
  surface();
  tell('К красному балкону  ·  E у причала  ·  H скрывает приборы', 5);
}
function dive() {
  d = diveStart();
  mode = 'dive';
  align = false;
  nextRing = t + 0.15;
  hot = -1;
  resume();
  tell('Опустись до отметки 8 м, затем двигайся к окну.', 5);
}
const proof =
  'На обороте фотографии проступает рисунок. Чернилам двадцать лет. Под китом знакомый почерк и номер бабушки.';
function phone() {
  ring();
  panel(
    'Неизвестный абонент',
    '',
    '«Алло? У нас за окном жёлтая железная рука. Это вы? Как вы туда забрались? Мы же на восьмом…»',
    [
      [
        'Лена? Это я. Ты меня слышишь?',
        () =>
          panel(
            'Лена  /  17 августа 2006 года',
            '',
            '«Женя? А ты почему так странно говоришь? Мама сказала, что мы едем к бабушке. По радио что-то про плотину…»',
            [
              [
                'Нарисуй кита на обороте нашей фотографии.',
                () =>
                  panel(
                    'Лена',
                    '',
                    '«Как на твоём пенале? Готово. А ещё я записала телефон бабушки. Вдруг потеряемся».',
                    [
                      [
                        'Перевернуть рамку',
                        () =>
                          panel(
                            'Бортовая камера  /  17 августа 2026 года',
                            '',
                            proof,
                            [['Спросить про эвакуацию', decision]],
                            true,
                            true,
                          ),
                      ],
                    ],
                    true,
                  ),
              ],
            ],
            true,
          ),
      ],
    ],
    true,
  );
}
function decision() {
  panel(
    'Лена',
    '',
    '«Слышишь сирену? У папы тут ключ от щита. Я могу открыть заграждение, чтобы прошли катера. Или мне бежать на крышу?»',
    [
      ['Открой проход и сразу наверх.', () => answer(true)],
      ['Беги на крышу. Я сам разберусь.', () => answer(false)],
    ],
    true,
  );
}
function answer(key) {
  b.key = key;
  let m = key
    ? 'Сквозь помехи слышно, как опускается заграждение. Между домом и станцией теперь открыт прямой проход. Голос Лены пропадает.'
    : b.cutter
      ? 'Лена успела на крышу. Резак из депо уже на борту. Путь к станции открыт.'
      : 'На крыше вспыхивает сигнальный огонь. Для доступа к щиту станции нужен гидравлический резак из трамвайного депо.';
  panel(
    'Связь прервана',
    '',
    m + ' Попробуй дозвониться бабушке через старую станцию. Запомни номер 47-03.',
    [['Вернуться на катер', surface]],
    true,
  );
}
function station(error = false) {
  if (b.key === null || !opened(b)) {
    panel(
      'Телефонная станция',
      'Щитовая заперта',
      b.key === null
        ? 'В приёмнике слышны гудки. Сигнал идёт из дома с красным балконом.'
        : 'Нужен резак из трамвайного депо. Оно на западе.',
      [['Отойти', resume]],
    );
    return;
  }
  if (done) {
    tell('Линия молчит. Рейс завершён.');
    return;
  }
  panel(
    'Телефонная станция',
    'Кому звоним?',
    error
      ? 'Занято. Вспомни цифры под рисунком кита — 47-03.'
      : 'На панели три разъёма. Вставь штекер в линию, которую Лена записала под китом.',
    [
      ['47-30', () => station(true)],
      ['47-03', ending],
      ['74-03', () => station(true)],
      ['Отойти', resume],
    ],
  );
}
function ending() {
  done = true;
  tone(480, 0.85, 0.22);
  tone(640, 1, 0.25, 0.31);
  tone(960, 2, 0.2, 0.58);
  let title = b.key ? 'Последний катер' : 'Сигнал с крыши';
  let text = b.key
    ? '«Шлюз открыт. Успели снять с крыши весь класс. Девочка с ключом была последней. Женя, она спрашивает, почему у тебя такой взрослый голос».'
    : '«Лену забрали с крыши первой. Проход был закрыт, поэтому пошли в обход. У нас ещё один рейс. Держи линию свободной».';
  panel(
    'Конец первой главы  /  Диспетчер, 2006 год',
    title,
    text +
      '<br><br>На старой фотографии теперь двое повзрослевших ребят. В кармане вибрирует твой мобильный. На экране написано «Сестра».<br><br>Почтовые капсулы: ' +
      b.mail.filter(Boolean).length +
      ' из 3.',
    [
      ['Исследовать город', resume],
      ['Новый рейс', reset],
    ],
  );
}
function action() {
  if (paused) return;
  if (mode === 'dive') {
    if (canPickUp(d)) phone();
    else tell(diveTip());
    return;
  }
  if (hot < 0) {
    tell('Подойди ближе к причалу или почтовому бую.');
    return;
  }
  b.speed = 0;
  Object.assign(b, dynamics());
  align = false;
  tone(560, 0.3);
  if (hot === 0) {
    if (b.key === null) dive();
    else tell('Телефон замолчал. Линия бабушки — 47-03.');
  }
  if (hot === 1) {
    if (b.cutter) return tell('Резак уже на борту.');
    b.cutter = true;
    panel(
      'Трамвайное депо',
      'Гидравлический резак',
      'В кабине последнего трамвая сохранился аварийный набор. Резаком удалось снять цепь с привода заграждения. Теперь можно пройти прямо к станции.',
      [['На катер', resume]],
    );
  }
  if (hot === 2) station();
  if (hot > 2) {
    let i = hot - 3;
    b.mail[i] = true;
    panel(
      'Капсула ' + (i + 1) + ' из 3',
      'Письмо из Каскада',
      [
        '«В воскресенье опять ходили на плотину. Лена нарисовала мелом кита прямо на стене. Сказала, что ему там будет сухо».',
        '«Линия на станцию работает даже без питания. Дежурный утверждает, что каждую ночь ему звонят с его собственного номера».',
        '«Женя, если найдёшь это письмо, звони бабушке. Лена помнит номер. С любовью, мама».',
      ][i],
      [['Забрать письмо', resume]],
    );
  }
}
function diveTip() {
  return canPickUp(d)
    ? 'Звонок из прошлого'
    : d.z < 1.35
      ? 'Доберись до красного телефона'
      : d.y >= -1.68
        ? 'Зажми Shift и опустись до 8 м'
        : d.y <= -4
          ? 'Нажми пробел и поднимись до 8 м'
          : Math.abs(d.x) >= 2.1
            ? 'Выровняй дрон по центру окна'
            : 'Проплыви в окно прямо по курсу';
}
function update(dt) {
  t += dt;
  climate(t, dt);
  solarClock = (solarClock + dt * (keys.has('KeyT') ? 28 : 1)) % 560;
  const key = (...a) => Number(a.some((k) => keys.has(k)));
  let gas = key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown'),
    turn = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
  if (mode === 'dive') {
    swim(d, turn, gas, key('Space') - key('ShiftLeft', 'ShiftRight'), dt);
    if (t > nextRing) {
      ring();
      nextRing = t + 4.3;
    }
    under.tick(t, d);
    return;
  }

  if (turn || gas < 0 || key('Space')) align = false;
  let brake = key('Space');
  if (align) {
    if (!coursePath.length || coursePath.at(-1) !== sites[goal(b)]) align = false;
    else {
      let g = guidance(b, coursePath);
      turn = g.turn;
      if (g.arrived && !gas && Math.abs(b.speed) < 0.08) align = false;
      if (g.brake) {
        brake = true;
        gas = 0;
      }
    }
  }
  if (steer(b, gas, turn, dt, city.rects, brake) && t > alertEnd) {
    tone(83, 0.34, 0.36);
    tone(57, 0.48, 0.38, 0.07);
    tell('Касание корпуса. Дай задний ход или смени курс.', 2);
  }

  floatHull(b, t, dt);
  boat.position.set(b.x, b.y, b.z);
  boat.rotation.set(b.pitch, -b.yaw, b.roll, 'YXZ');
  boat.userData.animate(t, b, dt);
  if (pointer === null) {
    view = delta(view) * Math.exp(-dt * 3.6);
    tilt *= Math.exp(-dt * 3.6);
  }

  follow(cam, chase, b, dt, { zoom, view, tilt, reduced });
  city.sight(chase, $('world'));
  city.tick(t, b, dt);
  sky(t, cam, b, dt, solarClock);
  hot = sites.findIndex((s, i) => distance(b, s) < (i > 2 ? 6.5 : 10.5));
}
function radar() {
  const c = $('radar').getContext('2d');
  c.clearRect(0, 0, 320, 320);
  c.save();
  c.translate(160, 160);
  const circle = (r, color, fill = false) => {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = color;
      c.fill();
    } else {
      c.strokeStyle = color;
      c.stroke();
    }
  };
  c.lineWidth = 2;
  circle(152, '#03222bcd', true);
  circle(152, '#d6e6d0b0');
  c.clip();
  for (let r of [50, 100]) circle(r, '#adcfbf4d');
  c.save();
  c.rotate(-b.yaw);
  c.scale(1.52, 1.52);
  c.translate(-b.x, -b.z);
  for (let o of city.rects) {
    if (o.gate && opened(b)) continue;
    c.fillStyle = o.gate ? '#e17e50' : '#abc4b178';
    c.fillRect(o.x - o.w / 2, o.z - o.d / 2, o.w, o.d);
  }
  if (align && coursePath.length) {
    c.save();
    c.strokeStyle = '#ffc86f';
    c.lineWidth = 1.5;
    c.setLineDash([3, 2]);
    c.beginPath();
    c.moveTo(b.x, b.z);
    for (const point of coursePath) c.lineTo(point.x, point.z);
    c.stroke();
    c.restore();
  }
  sites.forEach((s, i) => {
    if (i > 2 && b.mail[i - 3]) return;
    c.save();
    c.translate(s.x, s.z);
    circle(
      i === goal(b) && !done ? 6 : i > 2 ? 2.7 : 4,
      i === goal(b) && !done ? '#ffb150' : i > 2 ? '#86d8d8' : '#edf2da',
      true,
    );
    c.restore();
  });
  c.restore();
  c.beginPath();
  c.moveTo(0, -15);
  c.lineTo(10, 12);
  c.lineTo(0, 7);
  c.lineTo(-10, 12);
  c.closePath();
  c.fillStyle = '#fff';
  c.fill();
  c.restore();
}
function hud() {
  const diveMode = mode === 'dive',
    goalId = goal(b),
    site = sites[goalId],
    dist = distance(b, site);
  $('chapter').textContent = diveMode ? 'Дрон  /  Камера 01' : done ? 'Свободное плавание' : 'Первый звонок';
  $('task').textContent = diveMode
    ? diveTip()
    : done
      ? 'Исследуй Каскад'
      : site.name + '  ·  ' + Math.round(dist) + ' м';
  $('bag').textContent = diveMode
    ? 'Глубина ' + (5 - d.y).toFixed(1) + ' м   /   Окно на 8 м'
    : (b.cutter ? 'Резак   ·   ' : '') +
      (b.key !== null ? 'Линия 47-03   ·   ' : '') +
      'Письма ' +
      b.mail.filter(Boolean).length +
      ' / 3';
  $('hint').innerHTML = diveMode
    ? '<kbd>W S</kbd> Ход　<kbd>A D</kbd> Вбок　<kbd>Shift</kbd> Вниз　<kbd>Пробел</kbd> Вверх　<kbd>R</kbd> На катер'
    : '<kbd>W S</kbd> Ход　<kbd>A D</kbd> Руль　<kbd>Пробел</kbd> Стоп　<kbd>F</kbd> Курс　<kbd>M</kbd> Карта　<kbd>C</kbd> Камера　<kbd>G</kbd> Дождь';
  $('telemetry').hidden = diveMode;
  if (!diveMode) {
    radar();
    $('speed').textContent = (Math.abs(b.speed) * 3.6).toFixed(0) + ' км/ч';
  }
  $('tape').textContent = diveMode
    ? '●  СВЯЗЬ'
    : String(Math.round((b.yaw * 180) / Math.PI + 360) % 360).padStart(3, '0') + '°';
  if (t > alertEnd || (diveMode && d.y < -1.7 && $('notice').textContent.startsWith('Опустись')))
    $('notice').textContent = '';
  const m = $('marker');
  m.hidden = diveMode || dist < 10.5 || done;
  if (!m.hidden) {
    const guide = align && coursePath.length ? coursePath[0] : site;
    const a = delta(course(b, guide) - (chase.deck ? b.yaw + clamp(view, -1.39, 1.39) : chase.angle + view)),
      proj = v(guide.x, 2.5, guide.z).project(cam);
    const edge = Math.abs(a) > Math.PI / 2 || Math.abs(proj.x) > 0.75;
    m.style.left = (edge ? (a > 0 ? 88 : 12) : 50 + proj.x * 50) + '%';
    m.style.top = (edge ? 50 : clamp(50 - proj.y * 50, 32, 64)) + '%';
    m.firstElementChild.textContent = edge
      ? a > 0
        ? 'Вправо →'
        : '← Влево'
      : (guide !== site ? 'Поворот · ' : '') + Math.round(distance(b, guide)) + ' м';
  }
  const act = $('interact');
  act.hidden = diveMode ? !canPickUp(d) : hot < 0;
  if (!act.hidden)
    act.textContent =
      'E   ·   ' +
      (diveMode
        ? 'Снять трубку'
        : hot === 1 && b.cutter
          ? 'Осмотреть депо'
          : hot === 0 && b.key !== null
            ? 'Проверить телефон'
            : hot < 0
              ? ''
              : sites[hot].act);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - old) / 1000, 0, 0.08);
  old = now;
  if (paused || mode === 'home') return;
  update(dt);
  hum(b.speed, mode === 'boat', breeze.squall.value);
  hud();
  if (mode === 'dive') render(under.scene, under.cam, true);
  else render(scene, cam, false);
}
function resize() {
  if (!renderer) return;
  const aspect = innerWidth / innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(2500000 / innerWidth / innerHeight)));
  renderer.setSize(innerWidth, innerHeight);
  for (let c of [cam, under.cam]) {
    c.aspect = aspect;
    c.updateProjectionMatrix();
  }
}
async function play(fromDepot = false) {
  if (renderer || $('start').disabled) return;
  try {
    sound();
    $('start').disabled = true;
    $('start').textContent = 'Подготовка катера…';
    await decoded();
    renderer = new T.WebGLRenderer({
      canvas: $('world'),
      antialias: true,
      powerPreference: 'high-performance',
    });
    render = renderer.extensions.has('EXT_color_buffer_float')
      ? optics(renderer)
      : (s, c) => renderer.render(s, c);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    cam = new T.PerspectiveCamera(54, 1, 0.12, 1100);
    scene = new T.Scene();
    sky = air(scene);
    city = district(scene);
    boat = cutter(scene);
    under = apartment(scene.environment);
    resize();
    window.addEventListener('resize', resize);
    $('home').hidden = true;
    reset();
    if (fromDepot === true) {
      b = stationStart();
      tell('Нажми F и держи W, чтобы пройти к станции', 5);
    }
    requestAnimationFrame(frame);
  } catch (e) {
    console.error(e);
    panel(
      'Ошибка запуска',
      'Не удалось включить 3D',
      'Открой игру в Chrome с включённым аппаратным ускорением WebGL 2. ' + e.message,
      [['Повторить', () => location.reload()]],
    );
  }
}
const openGame = (restore = false, road = false) => {
  if (renderer || survivalMode) return;
  survivalMode = true;
  launch(restore, road).catch((err) => {
    document.body.classList.remove('playing');
    if (document.pointerLockElement) document.exitPointerLock();
    window.webkit?.messageHandlers?.controls?.postMessage(false);
    console.error(err);
    $('home').hidden = true;
    panel('Выживание', 'Ошибка запуска', String(err.message), [['Вернуться', () => location.reload()]]);
  });
};
function newGame(road) {
  if (!hasSave()) return openGame(false, road);
  panel('Переправа', 'Начать заново?', 'При следующем сохранении новый поход заменит предыдущий.', [
    ['Назад', resume],
    [
      'Начать заново',
      () => {
        resume();
        openGame(false, road);
      },
    ],
  ]);
}
$('settle').onclick = () => newGame('camp');
$('overland').onclick = () => newGame(true);
$('survive').onclick = () => newGame(false);
$('continue').hidden = !hasSave();
if (!$('continue').hidden) {
  $('settle').classList.remove('primary');
  $('settle').textContent = 'Заново · Община';
  $('overland').textContent = 'Заново · Шоссе';
  $('survive').textContent = 'Заново · Вода';
}
$('continue').onclick = () => openGame(true);
$('checkpoint').onclick = () => play(true);
$('start').onclick = () => play();
$('help').onclick = () => panel('Выживание', 'Управление', guideText, [['Понятно', resume]]);
$('pause').onclick = pause;
$('interact').onclick = action;
addEventListener('keydown', (e) => {
  if (survivalMode || e.metaKey || e.altKey || e.ctrlKey) return;
  if (
    e.code === 'Enter' &&
    document.activeElement?.tagName === 'BUTTON' &&
    document.activeElement.offsetWidth
  )
    return;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.code))
    e.preventDefault();
  if (e.repeat) return;
  if (paused) {
    if ((e.code === 'KeyM' || e.code === 'Escape') && choices[0]?.[0] === 'Закрыть карту') resume();
    else if (e.code === 'Escape' && mode === 'home') resume();
    else if (e.code === 'Escape' && choices[0]?.[0] === 'Продолжить') resume();
    else if (e.code === 'Enter') choices[0]?.[1]();
    else if (e.code.startsWith('Digit')) choices[Number(e.code.slice(-1)) - 1]?.[1]();
    return;
  }
  if (mode === 'home') {
    if (e.code === 'Enter') openGame(hasSave(), 'camp');
    return;
  }
  keys.add(e.code);
  if (e.code === 'Escape') pause();
  if (e.code === 'KeyE') action();
  if (e.code === 'KeyM' && mode === 'boat') map();
  if (e.code === 'KeyG' && mode === 'boat') {
    breeze.rain = !breeze.rain;
    tell(breeze.rain ? 'Надвигается ливень' : 'Дождь стихает', 2);
  }
  if (e.code === 'KeyC' && mode === 'boat') {
    chase.deck = !chase.deck;
    view = tilt = 0;
    pointer = null;
    zoom = 1;
    tell(chase.deck ? 'Вид с носа  ·  C вернёт вид с кормы' : 'Вид с кормы', 1.8);
  }
  if (e.code === 'KeyH') $('hud').classList.toggle('clean');
  if (e.code === 'KeyR' && mode === 'dive') surface();
  if (e.code === 'KeyF' && mode === 'boat') {
    if (done) return tell('Рейс завершён. На карте отмечены почтовые буи.', 2.5);
    coursePath = plotRoute(b, city.rects);
    align = coursePath.length > 0;
    tell(
      align
        ? 'Курс проложен  ·  Держи W  ·  Руль или пробел отменят курс'
        : 'Отойди от препятствия и нажми F ещё раз',
      2.5,
    );
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  pointer = null;
  if (!paused && mode !== 'home') pause();
});
$('world').onpointerdown = (e) => {
  if (survivalMode) return;
  pointer = e.clientX;
  drag = view;
  mouseY = e.clientY;
  tilt0 = tilt;
};
addEventListener('pointermove', (e) => {
  if (pointer !== null) {
    view = drag - (e.clientX - pointer) * 0.007;
    tilt = clamp(tilt0 + (e.clientY - mouseY) * 0.023, -3.3, 5);
  }
});
addEventListener('pointerup', () => (pointer = null));
addEventListener('pointercancel', () => (pointer = null));
$('world').addEventListener('wheel', (e) => {
  if (mode === 'boat' && !paused) zoom = clamp(zoom + e.deltaY * 0.0008, 0.72, 1.65);
});
