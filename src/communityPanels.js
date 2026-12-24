import {
  clearing,
  home,
  homeLevel,
  defense,
  companions,
  nearHome,
  nearCamp,
  canCook,
  consume,
  burden,
  kit,
  transferStore,
  prices,
  exchange,
  assign,
  postOwner,
  fortify,
  takePost,
  ally,
  support,
  treaty,
  factions,
  factionScore,
  districts,
  conflicts,
  corridor,
  openCorridor,
} from './community.js';
import { distance } from './route.js';
import { station, atStation, markSite } from './campaign.js';
import { loaded } from './dispatch.js';

const tabs = ['Обзор', 'Отряд', 'Снаряжение', 'Склад', 'Территории'];
const roles = { follow: 'В походе', guard: 'В карауле', work: 'На смене' };
const outcomes = {
  raid: 'Вернись домой. Уничтожь налётчиков или не дай им добраться до дома. При поражении пропадёт половина запаса на складе.',
  siege: 'Помоги дозору отстоять пост. Если он падёт, Гарь перекроет торговлю и поставки.',
  surge: 'Море поднимается. В воде шторм ранит, на ветру отнимает силы. Укройся под крышей или в машине.',
  drought: 'Вода уходит быстрее. На рынке подорожали еда и ткань. Пользуйся очистителем.',
  cache: 'Караван привёз запас продуктов, ткани и металла. На месте действует скидка.',
};
const labels = { wood: 'Доски', cloth: 'Ткань', metal: 'Металл', meal: 'Порции' };

export function shopLines(q, p, id, refresh) {
  for (const [k, n] of Object.entries(labels)) {
    const line = document.createElement('div');
    line.className = 'marketLine';
    const bag = k === 'meal' ? p.food : p.stock,
      pr = prices(p, id, k);
    line.innerHTML = '<span>' + n + ' ×' + bag[k] + '<em>На прилавке ' + pr.qty + '</em></span>';
    for (const buy of [false, true]) {
      const button = document.createElement('button');
      button.textContent = buy ? 'Купить · ' + pr.buy : 'Продать · ' + pr.sell;
      button.disabled = buy ? !pr.qty || p.marks < pr.buy : !bag[k];
      button.onclick = () => {
        if (exchange(p, id, k, buy)) refresh();
      };
      line.append(button);
    }
    q.append(line);
  }
}

export function communityPanels({ p, show, row, save, commit, resume, workshop, time, ships, mates, fight }) {
  const c = p.community;
  function waypoint(id) {
    if (loaded(p)) return;
    markSite(p, null);
    c.route = id;
    ships.cancelRoute();
    commit(id ? 'Маршрут отмечен · M карта' : 'Курс на переправу');
  }
  const close = ['К игре · O', resume, true];
  function open(index = 0, note = '', offset = 0) {
    const h = home(p),
      f = p.food,
      m = c.materials,
      lvl = homeLevel(p);
    const load = burden(p);
    const summary = [
      c.corridor
        ? 'Шоссе открыто. Удерживай союзные посты для снабжения.'
        : h
          ? 'Открой дорогу первому конвою. Защищай дом и помогай союзникам.'
          : 'Определи место для дома и собери людей.',
      'У всех есть своя профессия. Нанимай людей у костра в Сосновом логу.',
      'Полевой набор всегда под рукой. Готовить можно у костра, укрытия или дома.',
      'Склад открывается в радиусе 12 м от дома.',
      'Помогай одной из сторон и удерживай дороги.',
    ][index];
    const q = show(
      'community',
      'Сосновый лог　 /　 День ' + c.day + '　 ·　 ' + p.marks + ' марок',
      'Община',
      '<span class="cStats">Сытость ' +
        Math.ceil(f.hunger) +
        '%　 ·　 Броня ' +
        p.gear.armor +
        '%　 ·　 ' +
        (load.over ? 'Перегруз ' : '') +
        load.kg.toFixed(1) +
        ' / ' +
        load.cap +
        ' кг</span>',
      [close, ['Стройка · K', () => workshop()]],
    );
    const card = q.closest('article');
    card.classList.add('commons');
    const nav = document.createElement('nav');
    nav.className = 'ctabs';
    tabs.forEach((title, i) => {
      const btn = document.createElement('button');
      btn.textContent = title;
      btn.setAttribute('aria-pressed', String(index === i));
      btn.onclick = () => open(i);
      nav.append(btn);
    });
    const desc = document.createElement('p');
    desc.textContent = note || summary;
    desc.className = note ? 'noted' : '';
    q.before(nav, desc);
    function refresh(message) {
      const y = card.scrollTop;
      save();
      open(index, message, y);
    }
    const act = (operation, message) => () =>
      refresh(operation() ? message : 'Проверь припасы и расстояние до места');
    const route = (id) => (loaded(p) ? null : () => waypoint(id));
    const navRow = (id, pt, title, details) =>
      row(
        q,
        '↗',
        title,
        details,
        loaded(p) ? 'После рейса' : Math.round(distance(p, pt)) + ' м · В путь',
        route(id),
        c.route === id,
      );
    const item = (name, desc, text, fn, active) => row(q, '•', name, desc, text, fn, active);
    if (index === 0) {
      const e = c.event;
      if (e) {
        const phase = time() < e.start ? 'До начала ' : 'Осталось ';
        const tag = phase + Math.ceil((time() < e.start ? e.start : e.end) - time()) + ' с';
        const at = ['raid', 'siege', 'cache'].includes(e.kind);
        item(
          conflicts[e.kind] + (at ? ' · ' + e.label : ''),
          outcomes[e.kind],
          tag,
          at ? route('event') : null,
          true,
        );
      }
      if (!h)
        item(
          'Первый дом',
          'В мастерской выбери фундамент. Поставь его на ровной земле. Встань на настил для установки стен, двери и крыши.',
          'Построить',
          () => workshop(),
        );
      else
        navRow(
          'home',
          h,
          ['', 'Стоянка', 'Дом под крышей', 'Поселение'][lvl] + ' · Оборона ' + defense(p) + '/6',
          lvl === 1
            ? 'Установи две стены и крышу. Для защиты строй стены и назначай караул.'
            : lvl === 2
              ? 'Поставь верстак, очиститель и укрытие в радиусе 21 м.'
              : 'Работники приносят дополнительный металл.',
        );
      navRow(
        'camp',
        clearing,
        'Сосновый лог',
        'Стоянка на юге от рынка. Нанимай спутников и приготовь добычу у огня.',
      );
      const goal = corridor(p);
      const complete = () => {
        if (openCorridor(p)) refresh('Первый конвой доставил припасы · +250 марок и 2 очка навыков');
      };
      const progress =
        'Дом ' +
        goal.level +
        '/3 · Люди ' +
        goal.crew +
        '/3 · Оборона ' +
        Math.min(goal.wins, 2) +
        '/2 · Посты ' +
        goal.posts +
        '/5';
      item(
        c.corridor ? 'Шоссе открыто · ' + goal.posts + '/5 постов' : 'Первый конвой · ' + progress,
        c.corridor
          ? 'Каждую смену действующие союзные посты присылают двойной запас.'
          : goal.ready
            ? 'Дома вызови первый конвой. Награда — 250 марок, 2 очка навыков и двойные поставки.'
            : 'Собери троих, развивай дом и отрази два нападения. Восстанови посты через U и объедини их под одним флагом.',
        !c.corridor && goal.ready ? (nearHome(p) ? 'Вызвать конвой' : 'Домой') : 'Территории',
        !c.corridor && goal.ready ? (nearHome(p) ? complete : route('home')) : () => open(4),
        goal.ready && !c.corridor,
      );

      if (c.route) item('Снять метку', 'Вернуться к маршруту переправы.', 'Отменить', () => waypoint(null));
      if (c.log.length) for (const msg of c.log.slice(0, 4)) row(q, '·', msg, '', '', null);
    }
    if (index === 1) {
      for (const [i, b] of companions.entries()) {
        const a = c.crew[i],
          body = mates[i];
        if (!a) {
          const able =
            distance(p, clearing) < 10 &&
            !p.driving &&
            p.grounded &&
            !p.swimming &&
            p.food.meal >= b.cost &&
            (h || !Object.keys(c.crew).length);
          item(
            b.name + ' · ' + b.profession,
            b.benefit + ' Нужно порций еды · ' + b.cost + ' из ' + f.meal,
            able
              ? 'Взять в отряд'
              : distance(p, clearing) >= 10
                ? 'В Сосновый лог'
                : !h && Object.keys(c.crew).length
                  ? 'Поставь дом'
                  : p.driving || !p.grounded || p.swimming
                    ? 'Выйди на сушу'
                    : 'Нужна еда',
            able
              ? act(() => assign(p, i, 'follow'), b.name + ' в отряде')
              : distance(p, clearing) >= 10
                ? route('camp')
                : null,
          );
          continue;
        }
        item(b.name + '　 ·　 ' + Math.ceil(a.hp) + ' HP', b.benefit, roles[a.role], null, true);
        if (!a.hp) {
          const ok = p.med > 0 && distance(body, p) < 3;
          item(
            'Помочь раненому',
            'Подойди с аптечкой. Без помощи вернётся сам через 95 с.',
            ok ? 'Аптечка ×1' : Math.ceil(distance(body, p)) + ' м',
            ok
              ? () => {
                  p.med--;
                  body.hp = a.hp = 65;
                  body.fall = 0;
                  delete a.down;
                  refresh(b.name + ' снова в строю');
                }
              : null,
          );
        } else {
          const bar = document.createElement('div');
          bar.className = 'commands';
          for (const [role, name] of Object.entries({
            follow: 'За мной',
            guard: 'В караул',
            work: 'На смену',
          })) {
            const op = document.createElement('button');
            op.textContent = name;
            op.disabled = (role !== 'follow' && !h) || a.role === role;
            op.onclick = act(() => assign(p, i, role), b.name + ' · ' + roles[role]);
            bar.append(op);
          }
          q.append(bar);
        }
      }
      item(
        'Дежурство дома',
        'Смена длится три минуты. Каждому нужна порция со склада. Тимур добывает еду, Мира шьёт ткань, Семён пилит доски.',
        h ? 'К складу' : 'Нужен дом',
        h ? () => open(3) : null,
      );
    }
    if (index === 2) {
      item(
        'Полевой паёк ×' + f.meal,
        '+48 сытости и +18 выносливости.',
        'Поесть',
        f.meal && f.hunger <= 94 ? act(() => consume(p, 'meal'), 'Силы восстановлены') : null,
      );
      for (const [k, n] of [
        ['fish', 'Рыба'],
        ['meat', 'Мясо'],
      ]) {
        const ok = canCook(p) && f[k] && p.stock.wood;
        item(
          n + ' ×' + f[k],
          (k === 'fish'
            ? 'E у кромки воды. Дождись поклёвки.'
            : 'Охоться на оленей в лесу южнее рынка. Подойди к добыче и нажми E.') +
            ' Для готовки нужна доска.',
          ok
            ? 'Приготовить ×' + (k === 'fish' ? 2 : 3)
            : !f[k]
              ? 'Нет добычи'
              : !canCook(p)
                ? 'Нужен очаг'
                : 'Нужны дрова',
          ok ? act(() => consume(p, k), 'Готово · порции в рюкзаке') : null,
        );
      }
      const stock = 'У тебя ' + p.stock.metal + ' металла и ' + p.stock.cloth + ' ткани.';
      item(
        'Походный рюкзак',
        'Вместимость 62 кг. Цена · 1 металл и 5 ткани. ' + stock,
        p.gear.pack ? 'Надет' : 'Сшить',
        p.gear.pack || p.stock.metal < 1 || p.stock.cloth < 5
          ? null
          : act(() => kit(p, 'pack'), 'Походный рюкзак надет'),
      );
      item(
        'Бронежилет · ' + p.gear.armor + '%',
        'Гасит около половины урона в бою. Цена · 4 металла и 2 ткани.',
        p.gear.armor > 70 ? 'Защищён' : p.gear.armor ? 'Заменить' : 'Собрать',
        p.gear.armor <= 70 && p.stock.metal >= 4 && p.stock.cloth >= 2
          ? act(() => kit(p, 'armor'), 'Пластины установлены')
          : null,
      );
      if (load.over)
        item(
          'Перегруз замедляет бег',
          'Сложи материалы дома или продай их на рынке.',
          'К складу',
          () => open(3),
          true,
        );
    }
    if (index === 3) {
      if (h)
        navRow(
          'home',
          h,
          'Склад дома · ' + defense(p) + ' защиты',
          'До смены ' +
            Math.ceil(c.shift - time()) +
            ' с. Оставь порции работникам. Во время налёта склад под угрозой.',
        );
      else
        item('Нужна стоянка', 'Первое укрытие или фундамент станут твоим домом.', 'Построить', () =>
          workshop(),
        );
      for (const [k, n] of Object.entries(labels)) {
        const l = document.createElement('div');
        l.className = 'marketLine';
        const bag = k === 'meal' ? p.food : p.stock;
        l.innerHTML = '<span>' + n + '　× ' + m[k] + '<em>В рюкзаке ' + bag[k] + '</em></span>';
        for (const inward of [true, false]) {
          const btn = document.createElement('button'),
            amount = Math.min(5, inward ? bag[k] : m[k]);
          btn.textContent = (inward ? 'Сложить' : 'Взять') + (amount ? ' ×' + amount : '');
          btn.disabled = !nearHome(p) || !amount;
          btn.onclick = act(() => transferStore(p, k, inward), n + ' · Склад обновлён');
          l.append(btn);
        }
        q.append(l);
      }
    }
    if (index === 4) {
      const s = atStation(p);
      if (s && districts.includes(s.id) && p.campaign.done[s.id]) {
        const enemy = fight.bots.some((b) => b.hp && distance(b, s) < 25);
        if ((ally(p) || postOwner(p, s.id) === 'ash') && postOwner(p, s.id) !== ally(p))
          item(
            'Сменить контроль · ' + s.label,
            'Вытесни Гарь или договорись о переходе за 40 марок.',
            enemy ? 'Враги рядом' : 'Занять',
            enemy ? null : act(() => takePost(p, s.id, false), 'Пост под контролем союзников'),
          );
        if (postOwner(p, s.id) !== 'ash') {
          item(
            'Укрепить · ' + s.label + '　' + (c.fort[s.id] || 0) + '/3',
            'Цена · 2 доски и 2 металла. Два укрепления выдержат осаду без тебя.',
            'Укрепить',
            (c.fort[s.id] || 0) < 3 ? act(() => fortify(p, s.id), 'Укрепления готовы') : null,
          );
          shopLines(q, p, s.id, () => refresh('Торговля · ' + s.label));
        }
      }
      for (const [k, n] of Object.entries(factions).slice(0, 2)) {
        const here = nearCamp(p) || (s && postOwner(p, s.id) === k);
        item(
          n + ' · Доверие ' + factionScore(p, k),
          k === 'people'
            ? 'Медики и речники. Передай две порции в лагере.'
            : 'Ремонтные бригады. Передай две единицы металла в лагере.',
          here ? '+2 доверия' : 'В лагерь',
          here ? act(() => support(p, k), 'Снабжение принято') : route('camp'),
        );
        item(
          'Договор с ' + (k === 'people' ? 'Ковчегом' : 'Артелью'),
          'При доверии 4 получишь скидку и регулярные поставки домой. Можно сменить сторону, потеряв два очка доверия.',
          ally(p) === k ? 'Союзники' : 'Заключить',
          factionScore(p, k) >= 4 && ally(p) !== k ? act(() => treaty(p, k), 'Договор действует') : null,
          ally(p) === k,
        );
      }
      for (const id of districts) {
        const s = station[id];
        navRow(
          id,
          s,
          s.label + '　·　' + (factions[postOwner(p, id)] || 'Свободен'),
          p.campaign.done[id]
            ? 'Подойди к пульту и открой этот раздел для торговли и контроля.'
            : 'Восстанови пост через U',
        );
      }
    }
    card.scrollTop = offset;
  }
  return open;
}
