import { station } from './campaign.js';
import { goods } from './camp.js';
import { distance } from './route.js';

// Append only. Resident ids refer to the order of the combined list, while
// look selects a face and work clothes independently of that save index.
const locals = {
  mill: {
    name: 'Вера',
    job: 'мастер смены',
    look: 8,
    route: [-2.8, 1, -3.15, -1.65],
    request: 'Петли с сушильни вырвало. Дашь металла на новые? Отложу тебе пять сухих досок.',
    trade: ['metal', 2, 'wood', 5],
    thanks: 'Слышишь, как тихо? Наконец-то дверь не хлопает.',
    before: 'Ночной смене негде спать. Поставь под навесом укрытие или отнеси пять досок к пульту.',
    people: 'Сегодня впервые все ночуют в тепле. Теперь бы узнать, отчего в карьере дрожит земля.',
    works: 'Столярный цех снова режет балки для откоса. В карьере нужен замер в стороне от машин.',
  },
  garden: {
    name: 'Дина',
    job: 'агроном',
    look: 5,
    route: [2.8, 1, 3.05, -2.1],
    request: 'Пара досок на ящики для рассады найдётся? Могу отдать чистую ткань с парников.',
    trade: ['wood', 2, 'cloth', 4],
    thanks: 'Семена теперь в ящиках. Даже если снова поднимется вода, успеем их вынести.',
    before:
      'Когда дадут ток из депо, промоем систему. Очиститель рядом с теплицами сбережёт четыре отреза ткани.',
    people: 'В третьей теплице теперь палаты. Поливные трубки пригодились для душа.',
    works: 'Насосы качают чистую воду в мастерскую. Утром слесари принесли первый ящик деталей.',
  },
  clinic: {
    name: 'Рита',
    job: 'медсестра',
    look: 0,
    route: [-6.5, 1, -8.1, 8.8],
    request: 'Нужны простыни для перевязочной. Принеси три отреза ткани, выдам две аптечки из резерва.',
    trade: ['cloth', 3, 'med', 2],
    thanks: 'Чистое бельё уже в палате. Ребята просили передать спасибо.',
    before: 'Если рядом с санаторием поставить укрытие, откроем лазарет без расхода аптечек.',
    people: 'Катер доставил первых раненых. Наш сигнал для ледокола — флаг 4.',
    works: 'Плотники готовят перевязочную на борту. Судовая мастерская передала ледоколу флаг 8.',
  },
  observatory: {
    name: 'Илья',
    job: 'радист',
    look: 15,
    route: [10.4, 0.5, 6.2, 7.8],
    request: 'Стойка антенны шатается. Дай две доски на распорки, забери металл от старой мачты.',
    trade: ['wood', 2, 'metal', 4],
    thanks: 'Мачта держится даже в порывах ветра. В эфире слышно оба берега.',
    before: 'На шкале нужны 143 килогерца. Начни с 57 и подбери ещё две частоты.',
    people: 'Спасатели вышли на связь. Для сигнала ледоколу подними наш флаг 1 и флаг санатория.',
    works: 'Водолазы уже в пути. Наш флаг 2, второй узнай в санатории.',
  },
};

export const regionalResidents = Object.entries(locals).map(([region, local]) => {
  const { x, y, z } = station[region];
  const [u, v, endX, endZ] = local.route;
  return {
    region,
    name: local.name,
    job: local.job,
    look: local.look,
    isMale: region === 'observatory',
    x: x + u,
    y,
    z: z + v,
    toX: x + endX,
    toZ: z + endZ,
  };
});

export function regionalTalk(a, p, { panel, resume, tell, save }) {
  const local = locals[a.region];
  const [cost, amount, reward, count] = local.trade;
  const payment = goods[cost][0] + ' ×' + amount;
  const gift = (reward === 'med' ? 'Аптечки' : goods[reward][0]) + ' ×' + count;
  const result = p.campaign.done[a.region] || 'before';
  const lines = [local[result], a.helped ? local.thanks : local.request];
  const buttons = [['До встречи', resume, true]];
  if (!a.helped) {
    if (p.stock[cost] < amount) lines.push(payment + ' · В рюкзаке ' + p.stock[cost]);
    else
      buttons.push([
        payment + ' → ' + gift,
        () => {
          if (a.helped || !a.hp || a.alarm || distance(a, p) > 2 || p.stock[cost] < amount) return;
          a.helped = true;
          p.stock[cost] -= amount;
          if (reward === 'med') p.med += count;
          else p.stock[reward] += count;
          save();
          resume();
          tell(a.name + ' · ' + gift, 3);
        },
      ]);
  }
  panel(
    'talk',
    station[a.region].label + ' · ' + a.job,
    a.name,
    '<p>' + lines.join('</p><p>') + '</p>',
    buttons,
  );
}
