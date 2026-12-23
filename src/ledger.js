import { campaignPanels } from './campaignPanels.js';
import { completed, markSite } from './campaign.js';
import { loaded, select, complete, count, jobTitle } from './dispatch.js';
import {
  plans,
  tools,
  trade,
  names,
  goods,
  types,
  need,
  craft,
  useCamp,
  upgrade,
  upgradePrice,
} from './camp.js';
export function ledger({
  p,
  dialog,
  panel,
  resume,
  save,
  tone,
  tell,
  ships,
  inventory,
  store,
  map,
  time,
  beginBuild,
  remove,
  closest,
  atTrade,
}) {
  function row(parent, i, name, desc, tag, fn, active = false, done = false) {
    const a = document.createElement('button');
    a.className = 'entry' + (active ? ' selected' : '') + (done ? ' done' : '');
    a.innerHTML = '<i>' + i + '</i><span>' + name + '<em>' + desc + '</em></span><b>' + tag + '</b>';
    a.disabled = !fn;
    if (fn) a.onclick = fn;
    parent.append(a);
    return a;
  }
  function show(kind, small, title, text, buttons) {
    panel(kind, small, title, '<p>' + text + '</p><section></section>', buttons, 'ledger');
    return dialog.querySelector('section');
  }
  function commit(message) {
    save();
    tone(592, 0.16);
    resume();
    tell(message, 3);
  }
  function changeJob(id) {
    if (select(p, id)) {
      markSite(p, null);
      ships.cancelRoute();
      commit('Курс выбран · ' + jobTitle(p));
    }
  }
  function journal() {
    const done = count(p);
    const buttons = [
      ['Продолжить', resume, true],
      ['Мастерская · K', () => workshop()],
      ['Карта · M', map],
    ];
    if (p.cargo && (p.cargo | p.delivered) !== 3)
      buttons.unshift([
        p.returning ? 'За вторым фильтром' : 'Разгрузить первый на рынке',
        () => {
          p.returning = !p.returning;
          ships.cancelRoute();
          commit('Новая цель · Нажми F для курса');
        },
      ]);
    const q = show(
      'journal',
      'Судовой журнал　 /　 Нижний рынок　 ' + done + ' из 3',
      p.evacuated ? 'Открытая переправа' : 'Последняя переправа',
      p.evacuated
        ? 'Путь для эвакуации открыт. Ты можешь исследовать дома, развивать свой лагерь и доставлять припасы.'
        : 'После прорыва дамбы 23 человека отрезаны от берега. Ты капитан переправы. Подготовь рынок к эвакуации и укажи буксиру безопасный проход.' +
            (p.cargo && (p.cargo | p.delivered) !== 3
              ? ' Возьми второй фильтр либо выбери разгрузку внизу.'
              : loaded(p)
                ? ' Сначала верни пассажира или груз на рынок.'
                : ' Выбери вызов, чтобы сменить маршрут.'),
      buttons,
    );
    const regional = !!p.campaign.active;
    row(
      q,
      '↗',
      'Вторая волна · U',
      'Три района, навыки и выбор судьбы плотины. Можно отправиться уже сейчас.',
      completed(p) + ' из 9',
      campaignJournal,
      regional,
    );
    const list = [
      [
        'medic',
        'Спасти фельдшера',
        p.medic
          ? 'Лида лечит у палатки с крестом бесплатно.'
          : p.passenger
            ? 'Лида на борту. Отвези её на рынок.'
            : 'Подбери Лиду с плота и открой медпункт.',
        45,
      ],
      [
        'water',
        'Запустить насосную',
        p.water
          ? 'Чистая вода · Восстановление сил быстрее на 25%.'
          : 'Привези два фильтра за один рейс или по очереди. На берегу ' + (p.delivered ? 1 : 0) + '/2.',
        60,
      ],
      [
        'radio',
        'Связаться с буксиром',
        p.stage === 2
          ? 'Маяк в эфире. Сигнал принят.'
          : p.stage
            ? 'Отнеси аккумулятор к мачте на севере.'
            : 'Дом 4 на верфи → батарея → мачта. Помоги Якову ради скидки.',
        100,
      ],
      [
        'final',
        'Открыть фарватер',
        p.evacuated
          ? 'Буксир видит зелёный огонь.'
          : p.transmitter
            ? 'Поставь передатчик на восточный буй.'
            : 'Собери на верстаке передатчик и установи его на буй.',
        150,
      ],
    ];
    for (const [i, [id, name, desc, price]] of list.entries()) {
      const ready = complete(p, id),
        active = p.job === id && !p.trackRoad && !regional,
        blocked = id === 'final' && done < 3;
      row(
        q,
        ready ? '✓' : '0' + (i + 1),
        name,
        desc,
        ready ? 'Готово' : blocked ? 'Нужны службы' : (active ? 'В пути · ' : '') + '+' + price + ' марок',
        ready || blocked || loaded(p) ? null : () => changeJob(id),
        active,
        ready,
      );
    }
    if (!p.transmitter && !p.evacuated)
      row(
        q,
        p.coil ? '✓' : '↙',
        'Южное шоссе',
        p.coil
          ? 'Катушка для передатчика у тебя.'
          : 'Внедорожник за рынком, пикап на востоке. Забери катушку на западе или собери на верстаке.',
        p.coil ? 'Готово' : p.trackRoad ? 'Снять метку' : loaded(p) ? 'После рейса' : 'Показать',
        p.coil || loaded(p)
          ? null
          : () => {
              p.campaign.active = null;
              p.trackRoad = !p.trackRoad;
              ships.cancelRoute();
              commit(p.trackRoad ? 'На юг к машине · Оттуда на запад' : 'Курс восстановлен');
            },
        p.trackRoad,
        p.coil,
      );
    if (p.evacuated)
      row(
        q,
        '↻',
        jobTitle(p),
        'Доставка на рынок · Премия 20 марок за возврат за 45 секунд.',
        '+45 марок',
        regional
          ? () => {
              markSite(p, null);
              ships.cancelRoute();
              commit('Курс на снабжение');
            }
          : null,
        !regional,
      );
  }
  function workshop(b = closest()) {
    const bench = b?.type === 'bench';
    const q = show(
      'workshop',
      names(p.stock),
      bench ? 'У верстака' : 'Мастерская',
      'Собирай материалы клавишей E. На карте они отмечены белыми квадратами. Боцман покупает и продаёт материалы на рынке.' +
        (p.driving ? ' Для строительства сойди на берег.' : ' Выбери постройку и найди ровное место.'),
      [
        ['В игру', resume, true],
        ['Журнал · J', journal],
        ['Карта · M', map],
        ['Рюкзак · I', inventory],
      ],
    );
    if (b && b.type !== 'bench') {
      const delay = Math.ceil((b.ready || 0) - time());
      row(
        q,
        'E',
        b.type === 'still' ? 'Попить и наполнить флягу' : 'Отдохнуть',
        b.type === 'still' ? 'Восстанавливает запас воды.' : 'Здоровье +35 · Вода −10',
        delay > 0 ? delay + ' с' : 'Сейчас',
        delay > 0 ? null : () => commit(useCamp(p, b, time())),
      );
    }
    const recipes = (table, build) => {
      for (const [id, [name, desc, cost]] of Object.entries(table)) {
        if (id === 'coil' && (p.coil || p.evacuated || p.transmitter)) continue;
        if ((id === 'repair' && !p.owned.includes('axe')) || (id === 'axe' && p.owned.includes('axe')))
          continue;
        const why =
          need(p, id, bench) ||
          (build && (!p.grounded || p.driving || p.swimming || p.transition || p.roll)
            ? 'Только на суше'
            : '');
        const materials = types
          .flatMap((a, i) =>
            cost[i]
              ? [
                  '<strong class="' +
                    (cost[i] <= p.stock[a] ? '' : 'lack') +
                    '">' +
                    goods[a][0] +
                    ' ' +
                    cost[i] +
                    '</strong>',
                ]
              : [],
          )
          .join(' · ');
        row(
          q,
          build ? '⌂' : '◇',
          name + '　' + materials,
          desc,
          why || (build ? 'Разместить' : 'Собрать'),
          why
            ? null
            : () => {
                if (build) return beginBuild(id);
                if (craft(p, id, bench))
                  commit(
                    id === 'transmitter'
                      ? 'Передатчик готов · Доставь его к восточному бую'
                      : name + ' · Готово',
                  );
              },
          id === 'transmitter' && p.job === 'final' && !p.transmitter,
        );
      }
    };
    if (bench) recipes(tools, false);
    recipes(plans, true);
    if (!bench) recipes(tools, false);
    if (b)
      row(q, '−', 'Разобрать · ' + plans[b.type][0], 'Все материалы вернутся в рюкзак.', 'Разобрать', () =>
        remove(b),
      );
  }
  function trading() {
    if (!atTrade()) return;
    const q = show(
      'trading',
      'Нижний рынок　 /　 ' + p.marks + ' марок',
      'Склад Боцмана',
      names(p.stock) + '　 ·　 Фляга ' + (p.flask ? 'полная' : 'пустая'),
      [
        ['Отойти', resume, true],
        ['Оружие и припасы', store],
        ['Мастерская · K', () => workshop()],
      ],
    );
    for (const k of [...types, 'drink']) {
      const [label, cost] = goods[k] || ['Наполнить флягу', 5];
      const line = document.createElement('div');
      line.className = 'marketLine';
      q.append(line);
      line.innerHTML = '<span>' + label + (goods[k] ? '　× ' + p.stock[k] : '') + '</span>';
      for (const buy of goods[k] ? [false, true] : [true]) {
        const a = document.createElement('button');
        a.textContent = buy ? 'Купить · ' + cost : 'Продать · ' + Math.floor(cost * 0.5);
        a.disabled = buy ? p.marks < cost || (k === 'drink' && !!p.flask) : !p.stock[k];
        a.onclick = () => {
          if (trade(p, k, buy)) {
            tone(410, 0.1);
            save();
            trading();
          }
        };
        line.append(a);
      }
    }
    for (const [k, n, d] of [
      ['engine', 'Мотор', 'Тяга +35%'],
      ['armor', 'Кранцы', 'Вдвое меньше урона при ударе'],
    ]) {
      const cost = upgradePrice(p, k);
      row(
        q,
        '⚓',
        n,
        d + (p.rescued ? ' · Скидка Якова' : ''),
        p[k] ? 'Установлено' : count(p) ? cost + ' марок' : 'Нужна 1 служба',
        count(p) && !p[k] && p.marks >= cost
          ? () => {
              if (upgrade(p, k)) {
                tone(670, 0.2);
                save();
                trading();
              }
            }
          : null,
        false,
        p[k],
      );
    }
  }
  const { campaignJournal, campaignInteraction } = campaignPanels({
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
  });
  return { journal, workshop, trading, campaignJournal, campaignInteraction };
}
