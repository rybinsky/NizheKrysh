import { loaded } from './dispatch.js';
import { distance } from './route.js';
import { goods } from './camp.js';
import {
  sites,
  blockaded,
  station,
  completed,
  atStation,
  markSite,
  prerequisite,
  startSurvey,
  resolveSite,
  reliefAt,
  readyAt,
  toggle,
  level,
  circuit,
  postSupply,
  resupply,
  train,
  offer,
  dispatch,
  deliver,
  balance,
  jointNeeds,
} from './campaign.js';

// The first decision at a post turns it into either a relief station or a
// supply depot. The final sluice setting extends one service across the grid.
const briefings = {
  mill: [
    'Ночь на опилках',
    '«На нижней площадке уже вода. Вывели всех, но у ребят даже крыши нет». — Вера, мастер смены',
    'Отдать сушильню семьям',
    'Открыть цех для ремонтников',
  ],
  quarry: [
    'Звук под ногами',
    '«Земля гудит в такт турбинам. Здесь слишком шумно, нужен замер вдали от машин». — Вера',
    'Передать машины эвакуаторам',
    'Укрепить откос щебнем',
  ],
  depot: [
    'Последний состав',
    '«На сухом пути застрял вагон с людьми. Верни ток на стрелки. Выше лимита автомат выбьет». — Май, диспетчер',
    'Пустить санитарный вагон',
    'Выгрузить ремонтный поезд',
  ],
  garden: [
    'Горькая вода',
    '«Насос ожил, а в капельницах мазут. Нужна чистая линия или ткань для фильтра». — Дина, агроном',
    'Собрать полевой госпиталь',
    'Запустить насосы мастерской',
  ],
  observatory: [
    'Чужой позывной',
    '«Среди помех кто-то считал секунды до сброса. Найди несущую частоту». — Илья, радист',
    'Вызвать спасателей',
    'Вызвать водолазов с оборудованием',
  ],
  clinic: [
    'Свободная койка',
    '«Больных перенесли наверх. Сможешь открыть палату на берегу? Или передай нам аптечки». — Рита, медсестра',
    'Принять раненых с островов',
    'Снарядить судовую мастерскую',
  ],
  icebreaker: [
    'Флаги на ветру',
    '«Вахта сверяет сигналы двух островов. Подними по одному флагу от каждого, и мы откроем рубку». — Капитан Глеб',
    'Отправить шлюпки за людьми',
    'Тянуть баржу со сталью',
  ],
  radio: [
    'До второго удара',
    '«Карьер подтвердил толчок. Ледокол видит трещину. Сведи питание передатчика, пока голос слышен на обоих берегах». — Илья',
    'Передать координаты приютов',
    'Передать схемы аварийных бригад',
  ],
  dam: [
    'Последний затвор',
    '«Буксир миновал буй. Если открыть верхний канал, спасём причалы. Если нижний — оставим ток мастерским. Второго пуска не будет». — Май',
    'Открыть верхний канал',
    'Открыть нижний канал',
  ],
};

const routeOrder = [
  'mill',
  'quarry',
  'depot',
  'garden',
  'observatory',
  'clinic',
  'icebreaker',
  'radio',
  'dam',
];
const channels = ['Запад', 'Запад', 'Восток', 'Восток', 'Север', 'Север', 'Север', 'Юг', 'Юг'];
const treatment = 'Здоровье +35, аптечка и полная фляга';
const supplies = 'Доски ×3, металл ×2 и патроны';
const endings = {
  people:
    'Верхний канал принял удар воды. Баржи встали у приютов. Теперь каждый пост лечит путников, а цеха по-прежнему выдают снаряжение.',
  works:
    'Нижний канал удержал турбины. В мастерских снова горит свет. Все посты выдают снаряжение, а приюты продолжают лечить людей.',
  joint:
    'Две бригады рассредоточили поток по очереди. На рассвете с обоих берегов передали «Сухо». Каждый пост лечит и выдаёт снаряжение каждые две минуты.',
};

function donation(r) {
  return (r.item === 'med' ? 'Аптечки' : goods[r.item][0]) + ' ×' + r.amount;
}
function equipment(p, s) {
  const r = reliefAt(p, s);
  if (r && !r.built) return r.label + ' в радиусе 32 м или ' + donation(r);
  if (s.id === 'quarry' && p.campaign.sample !== null) {
    return p.campaign.sample === 5
      ? 'Замер готов · вернись к посту'
      : 'Отойди на 35–65 м и замри на 5 секунд';
  }
  return s.title;
}
function postType(c, s) {
  if (s.id === 'dam')
    return { people: 'Верхний канал', works: 'Нижний канал', joint: 'Оба канала' }[c.done.dam];
  return c.done[s.id] === 'people' ? 'Приют' : 'Цех';
}

export function campaignPanels({
  p,
  show,
  row,
  commit,
  resume,
  save,
  tone,
  ships,
  time,
  journal,
  map,
  community,
}) {
  const c = p.campaign;
  const back = ['В игру', resume, true];
  const region = ['Вторая волна · U', campaignJournal];

  function plot(id) {
    if (!markSite(p, id)) return;
    ships.cancelRoute();
    commit(
      id
        ? station[id].label + (station[id].island ? ' · На воде F и W' : ' · M дорога')
        : 'Маршрут переправы восстановлен',
    );
  }

  function campaignJournal() {
    const done = completed(p);
    const locked = loaded(p);
    const n = balance(p) - (c.done.dam === 'people' ? 1 : 0);
    const q = show(
      'campaign',
      'Вторая волна　 /　 ' +
        done +
        ' из 9　 ·　 Приюты ' +
        n +
        '　 ·　 Цеха ' +
        (done - n - Number(!!c.done.dam)),
      c.done.dam ? 'После паводка' : 'Удержать плотину',
      (c.done.dam
        ? endings[c.done.dam]
        : 'Сейсмологи слышат второй удар. Помоги трём районам в любом порядке, свяжись с радиоцентром и открой фарватер в журнале J.') +
        (locked
          ? ' Сначала закончи рейс с грузом или пассажиром.'
          : ' Выбери пост из списка. На месте выйди из транспорта и нажми E.'),
      [back, ['Переправа · J', journal], ['Карта · M', map]],
    );
    row(
      q,
      '◇',
      'Навыки и развязки',
      'Посты и заказы дают очки. Узнай, как сохранить оба канала.',
      'Очки · ' + c.points,
      training,
    );
    if (c.delivery) {
      const { to, fee, due } = c.delivery;
      const left = Math.ceil(due - time());
      row(
        q,
        '→',
        'Заказ · ' + station[to].label,
        'Запасы в рюкзаке. Сдай на посту за ' + fee + ' марок.',
        left > 0 ? '+35 · ' + left + ' с' : 'Без премии',
        locked ? null : () => plot(to),
        c.active === to,
      );
    }
    if (c.active)
      row(q, '×', 'Вернуться к переправе', 'Прогресс районов сохранится.', 'Снять метку', () => plot(null));
    routeOrder.forEach((id, i) => {
      const s = station[id],
        resolved = !!c.done[id],
        missing = prerequisite(p, s),
        active = c.active === id;
      const desc = resolved
        ? blockaded(p, s.id)
          ? 'Гарь · Освободи пост'
          : postType(c, s) + ' · Запасы и заказы'
        : missing
          ? 'Сначала · ' + missing
          : equipment(p, s);
      row(
        q,
        resolved ? '✓' : String(i + 1).padStart(2, '0'),
        s.label + '　<strong>' + channels[i] + (s.island ? ' · катер' : ' · шоссе') + '</strong>',
        desc,
        missing ? 'Закрыто' : (active ? 'Курс · ' : '') + Math.round(distance(p, s)) + ' м',
        locked || missing ? null : () => plot(id),
        active,
        resolved,
      );
    });
  }

  function training() {
    const q = show(
      'campaign',
      'Подготовка　 /　 Очки ' + c.points + '　 ·　 Заказы ' + c.runs,
      'Навыки капитана',
      'Каждый восстановленный пост и выполненный заказ дают одно очко. Для заказа вернись на работающий пост после открытия второго.',
      [back, region],
    );
    for (const [skill, label, desc] of [
      ['trail', 'Бег по тропе', 'За уровень экономишь 1,2 выносливости в секунду при беге.'],
      ['aid', 'Перевязка', 'Через 8 с покоя лечишься до 40 / 55 / 70 здоровья. Нужно больше 15 воды.'],
      ['trade', 'Диспетчер', 'Оплата новых межрайонных заказов растёт на 20% за уровень.'],
    ]) {
      const n = c.skills[skill];
      row(
        q,
        String(n) + '/3',
        label,
        desc,
        n === 3 ? 'Освоено' : 'Цена · ' + (n + 1),
        n === 3 || c.points <= n
          ? null
          : () => {
              if (train(p, skill)) {
                tone(660, 0.14);
                save();
                training();
              }
            },
        false,
        n === 3,
      );
    }
    row(
      q,
      '≈',
      'Развязка на плотине',
      c.done.dam
        ? endings[c.done.dam]
        : 'Всегда можно спасти причалы или оставить ток цехам. Для совместного пуска нужны 3–5 приютов среди восьми постов, 2 заказа и все три вида построек в мире.',
      c.done.dam ? postType(c, station.dam) : 'Три пути',
      null,
    );
  }

  function terminal(focus = -1) {
    const s = atStation(p);
    if (!s || loaded(p)) return;
    if (c.done[s.id]) return store(s);
    const [title, story] = briefings[s.id],
      missing = prerequisite(p, s);
    const q = show('campaign', s.label + '　 /　 Вторая волна', title, story, [back, region]);
    if (missing) {
      row(q, '×', 'Ждём сигнал', missing, 'Выбрать маршрут', campaignJournal);
      return;
    }
    const relief = reliefAt(p, s),
      dial = circuit(p, s.id);
    if (relief) {
      row(
        q,
        'K',
        relief.label + ' в радиусе 32 м',
        relief.built
          ? 'Постройка на месте. Расходовать запасы не придётся.'
          : 'Построй через K или отдай запасы при выборе. ' +
              donation(relief) +
              ' · в рюкзаке ' +
              relief.have,
        relief.built ? 'Готово' : relief.have >= relief.amount ? 'Можно отдать' : 'Нужна помощь',
        null,
      );
    }
    if (dial) {
      const mask = c.circuits[s.id] || 0,
        n = level(dial, mask);
      row(
        q,
        'Σ',
        dial.flags ? 'Сигналы с островов' : 'Включи линии на ' + dial.target + ' ' + dial.unit,
        dial.flags
          ? 'От обсерватории — ' +
              (c.done.observatory === 'people' ? 'белый' : 'алый') +
              ' флаг. От санатория — ' +
              (c.done.clinic === 'people' ? 'синий' : 'жёлтый') +
              '.'
          : 'Включённые значения складываются. Повторное нажатие отключает линию.',
        dial.flags ? '' : n + ' / ' + dial.target + ' ' + dial.unit,
        null,
        false,
        n === dial.target,
      );
      dial.switches.forEach((value, i) => {
        const on = !!(mask & (1 << i));
        const entry = row(
          q,
          on ? '●' : '○',
          dial.flags ? ['Белый', 'Алый', 'Синий', 'Жёлтый'][i] : value + ' ' + dial.unit,
          '',
          on ? 'Отключить' : 'Включить',
          () => {
            if (toggle(p, s, i)) {
              tone(on ? 305 : 524, 0.09);
              save();
              terminal(i);
            }
          },
          on,
        );
        if (focus === i) entry.focus();
      });
    }
    if (s.id === 'quarry' && c.sample !== 5)
      row(
        q,
        '◎',
        'Полевой замер',
        'Отойди на 35–65 м. Стой на земле 5 секунд, затем вернись сюда.',
        c.sample === null ? 'Взять датчик' : 'К замеру',
        () => {
          if (c.sample === null) startSurvey(p);
          plot(s.id);
        },
      );
    if (readyAt(p, s)) {
      choices(q, s);
      if (dial && Number.isInteger(focus) && focus >= 0)
        q.lastElementChild.scrollIntoView({ block: 'nearest' });
    }
  }

  function choices(q, s) {
    const [, , first, second] = briefings[s.id];
    const dam = s.id === 'dam',
      why = dam ? jointNeeds(p) : '';
    const outcomes = dam
      ? [
          ['people', first, 'Всем постам достанется медицинское снабжение.'],
          ['works', second, 'Все посты будут выдавать материалы и патроны.'],
          [
            'joint',
            'Чередовать затворы',
            why || 'Каждый пост получит оба вида снабжения и ускоренное пополнение.',
          ],
        ]
      : [
          ['people', first, treatment],
          ['works', second, supplies],
        ];
    for (const [choice, name, effect] of outcomes) {
      const locked = choice === 'joint' && why;
      row(
        q,
        '→',
        name,
        effect,
        locked ? 'Недоступно' : dam ? 'Решить' : choice === 'people' ? 'Приют' : 'Цех',
        locked
          ? null
          : () => {
              const r = reliefAt(p, s);
              const cost = r && !r.built ? ' Передашь запасы · ' + donation(r) + '.' : '';
              const menu = show('campaign', s.label + '　 /　 Выбор останется в силе', name, effect + cost, [
                ['Назад', terminal, true],
              ]);
              row(
                menu,
                '✓',
                'Подтвердить решение',
                'Награда · 1 очко навыков',
                dam ? '+200 марок' : '+60 марок',
                () => {
                  if (!resolveSite(p, s, choice, time())) return;
                  tone(750, 0.2);
                  save();
                  store(s);
                },
              );
            },
      );
    }
  }

  function store(s) {
    const exchange = ['Торговля и оборона', () => community(4)];
    if (blockaded(p, s.id)) {
      show(
        'campaign',
        s.label + '　/　Гарь',
        'Пост захвачен',
        'Устрани налётчиков в радиусе 25 метров. Затем открой «Территории» у пульта и верни пост. До освобождения поставки и заказы остановлены.',
        [back, exchange],
      );
      return;
    }
    const { clinic, stores, delay } = postSupply(p, s);
    const selected = briefings[s.id][c.done[s.id] === 'people' ? 2 : 3];
    const q = show(
      'campaign',
      s.label + '　 /　 Выполнено　 ·　 Очки ' + c.points,
      postType(c, s),
      s.id === 'dam'
        ? endings[c.done.dam]
        : selected + '. Пост на связи. Запасы пополняются каждые ' + delay / 60 + ' мин.',
      [back, region, ['Навыки', training], ...(!s.island && s.id !== 'dam' ? [exchange] : [])],
    );
    const wait = Math.ceil((c.nextStock[s.id] || 0) - time());
    row(
      q,
      '+',
      'Получить запасы',
      [clinic && treatment, stores && supplies].filter(Boolean).join(' · '),
      wait > 0 ? wait + ' с' : 'Забрать',
      wait > 0
        ? null
        : () => {
            if (resupply(p, s, time())) {
              save();
              tone(530, 0.1);
              store(s);
            }
          },
    );
    if (c.delivery) {
      const to = c.delivery.to;
      if (s.id === to) {
        const pay = c.delivery.fee + (time() <= c.delivery.due ? 35 : 0);
        row(q, '✓', 'Передать груз', 'Награда за доставку · 1 очко навыков', '+' + pay + ' марок', () => {
          const amount = deliver(p, s, time());
          if (amount) commit('Заказ выполнен · +' + amount + ' марок и очко навыков');
        });
      } else row(q, '→', 'Заказ в пути', 'Груз в рюкзаке', station[to].label, () => plot(to));
    } else {
      const jobs = sites
        .map((dest) => offer(p, s, dest.id))
        .filter(Boolean)
        .sort((a, b) => a.fee - b.fee);
      for (const job of jobs) {
        const enough = p.stock[job.item] >= 2;
        row(
          q,
          '→',
          'Заказ · ' + station[job.to].label,
          goods[job.item][0] +
            ' ×2 из рюкзака · у тебя ' +
            p.stock[job.item] +
            '. Премия 35 марок за ' +
            job.limit +
            ' с. Груз можно везти любым транспортом.',
          enough ? 'Взять · +' + job.fee : 'Нужны запасы',
          enough
            ? () => {
                if (dispatch(p, s, time(), job.to)) plot(job.to);
              }
            : null,
        );
      }
      if (!jobs.length)
        row(
          q,
          '→',
          'Межрайонные заказы',
          'Восстанови второй пост, чтобы доставлять запасы.',
          'К маршрутам',
          campaignJournal,
        );
    }
    const next = sites.find((a) => a.needs.includes(s.id) && !prerequisite(p, a) && !c.done[a.id]);
    if (next) row(q, '↗', 'Дальше · ' + next.label, equipment(p, next), 'В путь', () => plot(next.id));
  }
  function campaignInteraction() {
    const s = atStation(p);
    if (s && !loaded(p)) return [s.label + (c.done[s.id] ? ' · Снабжение' : ' · Связь'), terminal, true];
  }
  return { campaignJournal, campaignInteraction };
}
