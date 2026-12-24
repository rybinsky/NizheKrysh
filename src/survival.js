import { lowerBody, crawling, changeStance } from './stance.js';
import { clearing, home, initCommunity, protection, burden, communityStep, conflicts } from './community.js';
import { squad, defend, reservePatrol, occupiers } from './patrols.js';
import { useCamp, demolitionError, sheltered } from './camp.js';
import { wildlife } from './wildlife.js';
import { encampment } from './encampment.js';
import { setSurge } from './hydrodynamics.js';
import { turbines, windfarm, windInteraction } from './windfarm.js';
import { restoreRoad, newBank } from './restore.js';
import { regionalTalk } from './regionalResidents.js';
import { mainland } from './mainland.js';
import { landRects } from './geography.js';
import { outposts } from './outposts.js';
import { district, fieldStock, islandRects, outpostGuards, portDocks, regionalGuide } from './frontier.js';
import {
  campaignGoal,
  station,
  campaignProgress,
  campaignTick,
  initCampaign,
  markSite,
  sites,
  prerequisite,
} from './campaign.js';
import { upland } from './upland.js';
import { truck } from './truck.js';
import { depot, bunker, patrol, roadStock } from './road.js';
import { cycle, findWeapon, guideText, hotbar, icon, slots, wheelGesture } from './loadout.js';
import { beginRoll, dip } from './parkour.js';
import { dispatchArt, stationBlockers } from './dispatchArt.js';
import { campArt } from './campArt.js';
import { buildingBlocks, closestCamp, placement, salvage } from './placement.js';
import { ledger } from './ledger.js';
import { initCamp, goods, plans, collect, drink, available, hydrate, dismantle, build } from './camp.js';
import {
  initDispatch,
  clinic,
  loaded,
  nearGoal,
  slow,
  count,
  loseLoad,
  radioOnline,
  transfer,
  destination,
} from './dispatch.js';
import { guide, pilot } from './guide.js';
import { foley } from './foley.js';
import { footfall } from './footfall.js';
import { lure } from './decoy.js';
import { mouseLook } from './mouselook.js';
import { indicators } from './indicators.js';
import { survivor } from './survivor.js';
import { shoulders } from './camera.js';
import { loadActors, raiders } from './actors.js';
import * as T from 'three';
import { air } from './air.js';
import { optics } from './optics.js';
import { breeze, climate, environment } from './weather.js';
import { decoded } from './textures.js';
import { flats } from './flats.js';
import { islands } from './islands.js';
import { space, location } from './traverse.js';
import { fleet } from './fleet.js';
import { life } from './life.js';
import { combat, guns } from './combat.js';
import { clearSight } from './camera.js';
import { sound, audioToggle, hum, tone } from './sound.js';
import { distance, delta, course, clamp } from './route.js';
import {
  plots,
  spawns,
  safe,
  nearest,
  shop,
  radio,
  docks,
  fresh,
  give,
  buy,
  heal,
  useLock,
  kinds,
  stock,
} from './expedition.js';
import { drawMap, worldMap, mapPick } from './atlas.js';
import { roadGuidance, turnMarker } from './highway.js';
const $ = (id) => document.getElementById(id);
const write = (id, str) => {
  if ($(id).textContent !== String(str)) $(id).textContent = str;
};
const slot = 'kaskad-survival-03';
function readSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(slot));
    return raw?.version === 3 ? raw : null;
  } catch {
    return null;
  }
}
export const hasSave = () => !!readSave();
export { guideText };
export async function launch(restore, roadStart = false) {
  const saved = restore ? readSave() : null,
    canvas = $('world'),
    dialog = $('dialog');
  const mouse = mouseLook(canvas, turnCamera, () => {
    if (readyForInput && !paused) pause();
  });
  // Ask on the initiating click, before the first asynchronous asset decode.
  let readyForInput = false;
  const nativeMouse = !!window.webkit?.messageHandlers?.controls;
  if (!nativeMouse) mouse.enable();
  sound();
  for (const a of document.querySelectorAll('#home button')) a.disabled = true;
  write(
    restore ? 'continue' : roadStart === 'camp' ? 'settle' : roadStart ? 'overland' : 'survive',
    'Подготовка мира…',
  );
  try {
    await decoded();
    await loadActors();
  } catch (e) {
    mouse.disable();
    throw e;
  }
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false });
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const render = hdr ? optics(renderer, 2) : (s, c) => renderer.render(s, c);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(70, 1, 0.045, 1100);
  scene.add(cam);
  const sky = air(scene, true);
  const portScene = new T.Group();
  scene.add(portScene);
  const land = islands(portScene),
    houses = flats(portScene, plots);
  const coast = upland(portScene);
  land.blocks.push(...coast.blocks);
  land.solids.push(...coast.solids);
  land.trees.push(...coast.trees);
  const geo = space([...land.solids, ...houses.solids, ...stationBlockers], houses.windows);
  scene.userData.footing = geo;
  const updateWind = windfarm(scene, geo);
  const pads =
    saved?.p?.pads ?? saved?.p?.builds?.filter((b) => b.y === 1.25).map(({ x, z }) => ({ x, z })) ?? [];
  const updateMainland = mainland(scene, geo, land.trees, pads);
  const updateOutposts = outposts(scene, geo);
  const field = fieldStock(geo);
  land.blocks.push(...landRects, ...islandRects, ...turbines);
  sky.shoreline?.([...land.blocks, ...houses.blocks.slice(6)]);
  const clearingTick = encampment(scene, geo);
  const sight = clearSight(scene.children.filter((o) => o.isGroup));
  const outside = environment(scene, land.trees, plots, geo);
  const p = fresh(),
    keys = new Set();
  let t = 0,
    solar = 0,
    paused = '',
    lock = null,
    old = performance.now(),
    lastMap = -1,
    room = null,
    until = 0,
    blood = 0,
    shield = 0,
    lastSave = 0,
    autosave = true,
    flash = false,
    quiet = false,
    choosing = false,
    sensitivity = 1,
    fire = false,
    aiming = false,
    pulse = false,
    jump = false,
    switchRain = 89,
    nextNoise = 0,
    nextRadio = 22,
    autoWeather = true;
  let ratio = 1,
    quality = 0,
    frames = 0,
    period = 0,
    elapsed = 0,
    fps = 0;
  const presets = ['Авто', 'Быстрый', 'Качество'];
  function resize() {
    const budget = quality === 1 ? 830000 : quality === 2 ? 2850000 : 1850000;
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.6, Math.sqrt(budget / (innerWidth * innerHeight))) *
        (quality === 0 ? ratio : 1),
    );
    renderer.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);
  function tell(str, sec = 2.9) {
    write('status', str);
    until = t + sec;
  }
  const ships = fleet(
    scene,
    [...land.blocks, ...houses.blocks.filter((_, i) => i >= 6)],
    geo,
    tell,
    (impulse) => {
      tone(73, 0.29, 0.12 + 0.021 * impulse);
      if (impulse > 5.5) hurt(Math.round((impulse - 5) * 2.8));
    },
    portDocks,
  );
  const world = life(scene, houses, geo);
  const hero = survivor(scene, geo),
    followHero = shoulders();
  let reach = 3.2;
  const lamp = new T.SpotLight(0xffefd6, 0, 34, 0.55, 0.58, 1.65);
  cam.add(lamp, lamp.target);
  lamp.position.set(0.21, -0.19, -0.13);
  lamp.target.position.set(0, 0, -9);
  function smash(w) {
    if (!houses.breakPane(w)) return;
    world.fright(w.x, w.z, 15);
    fight.noise(w.x, w.z, 29);
    tone(1970, 0.135, 0.071);
    tone(2400, 0.17, 0.06, 0.045);
    tone(950, 0.3, 0.04, 0.1);
  }
  let turn = 0,
    damageUntil = 0,
    impactUntil = -1,
    impactYaw = 0;
  function hurt(amount, source) {
    if (p.hp <= 0 || t < shield) return;
    if (source && p.gear) amount = protection(p, amount);
    p.hp = Math.max(0, p.hp - amount);
    blood = 0.58;
    tone(85, 0.16, 0.18);
    if (source) {
      impactUntil = t + 1.35;
      impactYaw = course(p, source);
      const a = delta(impactYaw - p.yaw);
      damageUntil = t + 1.1;
      write(
        'damage',
        'Попадание  −' +
          amount +
          '   ·   ' +
          (Math.abs(a) > 2.38 ? 'сзади' : Math.abs(a) < 0.71 ? 'впереди' : a > 0 ? 'справа' : 'слева'),
      );
    }
  }
  const mates = squad(raiders(scene));
  const wild = wildlife(scene, p, geo, { tell, save });
  const fight = combat(scene, cam, [...spawns, ...patrol, ...outpostGuards, ...reservePatrol, ...occupiers], {
    mates,
    wild,
    birdNoise: outside.noise,
    geo,
    trophy(b) {
      world.add({ x: b.x, y: b.y + 0.02, z: b.z }, 'pack', b.y < 0);
    },
    makeBot: raiders(scene),
    people: world.people,
    fright: world.fright,
    ground: (x, z) => (p.inCar && vehicle.blocks(x, z) ? null : geo.ground(x, z)),
    dark: () => breeze.darkness.value,
    rain: () => breeze.squall.value,
    ray: geo.ray,
    safe,
    hurt,
    breakPane: smash,
    tell,
    drop(x, y, z, loot) {
      p.kills++;
      world.add({ x, y: y < 0 ? 0.17 : y + 0.02, z, loot }, 'pack', y < 0);
      tell('Бандит повержен  ·  E взять трофеи', 2);
    },
  });
  const printShadows = footfall(scene, geo, [
    scene.getObjectByName('Каскад 07'),
    ...world.people.map((a) => a.art.root),
    ...mates.map((a) => a.art.root),
    ...fight.bots.map((a) => a.art.root),
  ]);

  const stones = lure(scene, geo, fight, tell, tone, smash);
  const crowd = [...world.people, ...fight.bots, ...mates];
  const contacts = indicators($('contacts'), cam, geo, [...world.people, ...mates], fight.bots);
  const baseItems = world.items.length;
  function save() {
    if (p.hp <= 0 || p.transition || !autosave) return false;
    const state = {
      version: 3,
      t,
      solar,
      p: p.roll ? { ...p, roll: null, vx: 0, vz: 0, speed: 0, rollWait: 0.32 } : p,
      scars: fight.scars.save(),
      residents: world.saveResidents(),
      sensitivity,
      flash,
      quality,
      autoWeather,
      rain: breeze.rain,
      vehicle: ships.boats.indexOf(ships.active),
      fleet: ships.boats.map(({ x, z, yaw }) => ({ x, z, yaw })),
      panes: houses.windows.filter((w) => w.broken).map((w) => w.index),
      doors: houses.doors.filter((a) => !a.locked).map((a) => [a.index, a.open]),
      taken: world.items
        .slice(0, baseItems)
        .filter((a) => a.taken)
        .map((a) => a.id),
      packs: world.items
        .slice(baseItems)
        .filter((a) => !a.taken)
        .map(({ x, y, z, drifting, loot }) => ({ x, y, z, drifting, loot })),
      helped: world.people.filter((a) => a.helped).map((a) => a.id),
      bots: fight.bots.map(({ x, y, z, hp }) => ({ x, y, z, hp })),
    };
    try {
      localStorage.setItem(slot, JSON.stringify(state));
      lastSave = t;
      return true;
    } catch {
      return false;
    }
  }
  if (saved) {
    t = saved.t;
    solar = saved.solar;
    lastSave = t;
    nextRadio = t + 26;
    switchRain = t + 70;
    Object.assign(p, saved.p, {
      roll: null,
      takeoff: 0,
      landPower: 0,
      landTime: 0,
      speed: 0,
      vx: 0,
      vz: 0,
      vy: 0,
    });
    // Water previously covered the new road. Move stranded legacy boats
    // back to their original berths, and swimmers onto the new bank.
    const inland = (a, pad = 0) =>
      coast.blocks.some((b) => Math.abs(a.x - b.x) < b.w / 2 + pad && Math.abs(a.z - b.z) < b.d / 2 + pad);
    saved.fleet.forEach((a, i) => {
      if (ships.boats[i] && (saved.p.campaign || !newBank(a, 4.32)) && (!inland(a) || saved.p.car))
        Object.assign(ships.boats[i], a);
    });
    if (!saved.p.car && inland(p) && !p.driving && p.y < 1.25) {
      if (!geo.clear(p.x, 1.25, p.z)) Object.assign(p, { x: 0, z: 56 });
      Object.assign(p, { y: 1.25, grounded: true, swimming: false });
    }
    if (saved.vehicle >= 0) ships.board(ships.boats[saved.vehicle], p);
    saved.bots.forEach((a, i) => {
      Object.assign(fight.bots[i], a);
      fight.bots[i].fall = a.hp ? 0 : 1;
    });
    saved.panes.forEach((i) => houses.breakPane(houses.windows[i]));
    houses.tick(t, 2, p);
    for (const [i, open] of saved.doors) {
      houses.doors[i].locked = false;
      if (open) houses.toggle(houses.doors[i]);
    }
    if (saved.scars) fight.scars.restore(saved.scars);
    for (const i of saved.taken) {
      world.items[i].taken = true;
      world.items[i].obj.visible = false;
    }
    for (const a of saved.packs) world.add(a, 'pack', a.drifting);
    for (const i of saved.helped) world.people[i].helped = true;
    world.restoreResidents(saved.residents);
    world.people.find((a) => a.engineer).rescued = !!p.rescued;
    sensitivity = saved.sensitivity ?? 1;
    flash = saved.flash;
    quality = saved.quality;
    autoWeather = saved.autoWeather;
    breeze.rain = saved.rain;
    breeze.squall.value = breeze.rain ? 1 : 0;
    resize();
  }
  p.pads = pads;
  if (saved)
    for (const entity of [p, p.car, p.pickup, ...fight.bots]) {
      if (!entity || entity.y < 1.24) continue;
      entity.y = Math.max(entity.y, geo.relief(entity.x, entity.z));
    }
  initDispatch(p, !!saved);
  initCamp(p);
  initCampaign(p);
  initCommunity(p, t);
  if (!saved && roadStart === 'camp') {
    Object.assign(p, {
      x: clearing.x,
      z: clearing.z + 2.75,
      y: 1.25,
      yaw: 0,
      pitch: -0.09,
      stock: { wood: 15, metal: 7, cloth: 4 },
    });
    p.food.meal = 4;
    give(p, 'axe');
    give(p, 'pistol');
    p.weapon = 'fists';
    p.community.route = 'camp';
  } else if (!saved && roadStart) {
    Object.assign(p, { x: 0, z: 69, yaw: Math.PI, pitch: -0.11 });
    markSite(p, 'mill');
  }

  const resources = [...salvage, ...roadStock, ...field];
  const animateDispatch = dispatchArt(portScene),
    camp = campArt(scene);
  const blocks = new Map();
  for (const b of p.builds) blocks.set(b, buildingBlocks(b).map(geo.add));
  if (saved && !saved.p.campaign) restoreRoad(p, geo);
  wild.reset();
  const vehicle = truck(scene, p, geo, crowd, tell, hurt, tone, renderer);
  let nodes,
    refresh = Infinity,
    blueprint = null,
    rotation = 0;
  function sync() {
    nodes = available(p, resources, t);
    refresh = Math.min(Infinity, ...Object.values(p.gathered).filter((n) => n > t));
    camp.sync(p, nodes);
  }
  sync();
  function nextTask() {
    if (!home(p)) return ['Заложить фундамент', 'K · Фундамент → E поставить'];
    if (!Object.keys(p.community.crew).length) return ['Нанять спутника', 'O · Отряд → Тимур'];
    if (!p.builds.some((b) => b.type === 'roof'))
      return ['Накрыть дом', 'Встань на настил · K → две стены и крыша'];
    if (!p.community.ally) return ['Найти союзников', 'O · Территории → поддержать фракцию'];
    if (!p.community.corridor) return ['Открыть шоссе', 'O · Обзор → Первый конвой'];
    return ['Снабжать общину', 'O · Склад и территории'];
  }
  function localGoal() {
    const c = p.community,
      id = c.route;
    if (!id || loaded(p)) return;
    const q = id === 'camp' ? clearing : id === 'home' ? home(p) : id === 'event' ? c.event : station[id];
    if (!q) return;
    const build = id === 'camp' && distance(p, clearing) < 12;
    const [mission, hint] = build ? nextTask() : [];
    const title = build
      ? mission
      : id === 'event'
        ? conflicts[q.kind]
        : id === 'home'
          ? 'Вернуться домой'
          : q.label;
    return { ...q, label: q.label || 'Дом', title, hint, local: true, campaign: true, dock: docks[0] };
  }
  const target = () =>
    localGoal() ??
    campaignGoal(p) ??
    (p.trackRoad && !p.coil
      ? { ...depot, dock: docks[0], title: 'Забрать катушку', label: 'Блокпост' }
      : destination(p, world.cell));
  const traceRoad = roadGuidance();
  const junction = { x: 0, z: 78 };
  function roadPath(goal) {
    if (room || p.z < 24 || p.swimming) return [];
    if (goal.campaign && !goal.island) return traceRoad(p, goal);
    if (goal.label === 'Блокпост') return traceRoad(p, depot);
    return traceRoad(p, junction);
  }
  function direction(goal) {
    if (p.inCar) {
      if (goal.id === 'mill' && p.z < 94 && Math.abs(p.x) < 9 && Math.cos(p.yaw) < -0.25)
        return {
          point: { x: -22, z: 90, y: 1.8 },
          label: 'Лесопилка',
          detail: 'Сбрось газ перед поворотом направо · D',
        };
      const turn = turnMarker(p, roadPath(goal));
      if (turn) return turn;
    }
    if (goal.local && !p.driving && distance(p, goal) < 16) {
      const detail = goal.hint || 'O · Община';
      return { point: { ...goal, y: 2.2 }, label: goal.label, detail };
    }
    if (goal.campaign) return regionalGuide(p, goal, ships);
    if (goal.label === 'Блокпост') {
      if (!ships.active && p.z < 35 && distance(p, depot) > 46) return pilot(p, goal, ships);
      if (ships.active) return pilot(p, goal, ships);
      const auto = distance(p, p.car) < distance(p, p.pickup) ? p.car : p.pickup;
      const ride = !p.inCar && p.z > 35 && distance(p, auto) < 32 && distance(p, depot) > 35;
      return {
        label: ride ? (auto.pickup ? 'Рудник 16' : 'Дозор 07') : 'Блокпост',
        point: ride ? { ...auto, y: 3.5 } : { ...depot, y: 2.4 },
        detail: ride
          ? 'К машине за рынком · E сесть'
          : p.inCar
            ? 'На запад · Пробел тормоз · E выйти'
            : 'Ящик под навесом · X тихий шаг',
      };
    }
    if (p.inCar)
      return { label: 'Рынок', point: { x: 0, z: 72, y: 2.5 }, detail: 'Возвращайся к рынку · E выйти' };
    return p.job === 'radio' ? guide(p, room, world, houses, ships) : pilot(p, goal, ships);
  }
  const near = (q) => Math.abs(q.y - p.y) < 1.38 && distance(p, q) < 2.42;
  function closest() {
    if (p.swimming || p.driving || room) return null;
    return closestCamp(p, geo);
  }
  function atTrade() {
    return (
      distance(p, shop) < 2.39 &&
      p.z > 52.9 &&
      !room &&
      !p.driving &&
      world.people.find((a) => a.trader)?.hp > 0
    );
  }
  function spot() {
    return placement(p, blueprint, rotation, geo, crowd, [
      ...world.items,
      ...roadStock,
      ...field,
      ...sites,
      depot,
      bunker,
    ]);
  }
  function beginBuild(k) {
    if (crawling(p)) {
      resume();
      return tell('Для строительства поднимись  ·  X', 1.6);
    }
    blueprint = k;
    rotation = 0;
    resume();
    tell('Повернись к свободному месту · R повернуть · E поставить', 3);
  }
  function cancelBuild() {
    blueprint = null;
    camp.preview(null);
  }
  function place() {
    const site = spot(),
      b = build(p, site);
    if (!b) return tell(site.error || 'Не хватает материалов', 1.5);
    blocks.set(b, buildingBlocks(b).map(geo.add));
    cancelBuild();
    sync();
    save();
    tone(160, 0.16);
    tell(
      b.type === 'floor'
        ? 'Встань на настил · K стены и крыша · O отряд'
        : b.type === 'door'
          ? 'E открыть или закрыть дверь'
          : plans[b.type][0] + ' · K мастерская',
    );
  }
  function remove(b) {
    const why = demolitionError(p, b);
    if (why) {
      resume();
      tell(why);
      return;
    }
    if (!dismantle(p, b)) return;
    blocks.get(b).forEach(geo.remove);
    blocks.delete(b);
    if (!home(p)) {
      if (p.community.route === 'home') p.community.route = 'camp';
      for (const mate of Object.values(p.community.crew)) mate.role = 'follow';
    }
    sync();
    save();
    resume();
    tell('Материалы возвращены');
  }
  const { journal, workshop, trading, campaignJournal, campaignInteraction, community } = ledger({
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
    time: () => t,
    beginBuild,
    remove,
    closest,
    atTrade,
    mates,
    fight,
  });

  const context = () => ({
    p,
    room,
    flats: houses,
    land,
    fleet: ships,
    people: [...world.people, ...mates.filter((a) => a.art.root.visible)],
    items: world.items,
    combat: fight,
    target: target(),
    roadPath: roadPath(target()),
    nodes,
  });
  let autoRun = false;
  function resetInput() {
    autoRun = false;
    turn = 0;
    keys.clear();
    pulse = jump = fire = aiming = false;
  }
  function resume() {
    lock = null;
    paused = '';
    dialog.hidden = true;
    dialog.replaceChildren();
    old = performance.now();
    resetInput();
    $('voyage').hidden = false;
    mouse.enable();
  }
  function panel(type, tag, title, html, buttons, cls = '') {
    if (blueprint) cancelBuild();
    choosing = false;
    paused = type;
    lock = null;
    resetInput();
    hum(0, false);
    mouse.disable();
    if (type === 'pause') save();
    $('voyage').hidden = true;
    dialog.hidden = false;
    dialog.innerHTML =
      '<article class="' +
      cls +
      '"><small>' +
      tag +
      '</small><h2>' +
      title +
      '</h2>' +
      html +
      '<div class="row"></div></article>';
    for (const [str, fn, primary] of buttons) {
      const a = document.createElement('button');
      a.textContent = str;
      if (primary) a.className = 'primary';
      a.onclick = fn;
      dialog.querySelector('.row').append(a);
    }
  }
  const wheel = wheelGesture();
  const updateBelt = hotbar($('belt'), equip);
  function equip(type) {
    // The newly selected item stays holstered until the roll finishes.
    if (!p.owned.includes(type)) return tell(kinds[type] + '   /   ' + findWeapon[type], 2.2);
    if (p.weapon === type) return;
    p.weapon = type;
    if ($('status').textContent.includes('в руках')) until = 0;
    pulse = fire = false;
    tone(240, 0.055, 0.045);
    tone(430, 0.048, 0.04, 0.09);
  }
  function inventory() {
    panel(
      'inventory',
      'Снаряжение   /   ' + p.marks + ' марок',
      'Рюкзак',
      '<p class="instruction">Выбери оружие мышью или клавишами 1–5<br>Доски ' +
        p.stock.wood +
        ' · Металл ' +
        p.stock.metal +
        ' · Ткань ' +
        p.stock.cloth +
        (p.coil ? ' · Катушка' : '') +
        (p.transmitter ? ' · Передатчик' : '') +
        '</p><section></section>' +
        (p.stage === 1 ? '<p>Аккумулятор маяка</p>' : ''),
      [
        [
          'Аптечка · ' + p.med + '  /  Q',
          () => {
            resume();
            if (heal(p)) tell('Использована аптечка');
            else tell(p.med ? 'Здоровье полное' : 'Нет аптечек');
          },
        ],
        ['Еда и броня · O', () => community(2)],
        ['Создать · K', () => workshop()],
        ['В игру  ·  I', resume, true],
      ],
      'inventory',
    );
    slots.forEach((type, i) => {
      const owned = p.owned.includes(type),
        button = document.createElement('button');
      button.className = 'item' + (type === p.weapon ? ' equipped' : '');
      button.disabled = !owned;
      const info =
        type === 'axe'
          ? 'Прочность ' + p.durability + '%'
          : type === 'fists'
            ? 'Ближний бой'
            : p.ammo[type] + ' / ' + p.reserve[type] + ' патр.';
      button.innerHTML =
        '<kbd>' +
        (i + 1) +
        '</kbd>' +
        icon(type) +
        '<span>' +
        kinds[type] +
        '<em>' +
        (owned ? info : findWeapon[type]) +
        '</em></span><b>' +
        (owned ? (type === p.weapon ? 'В руках' : 'Взять') : 'Нет') +
        '</b>';
      button.onclick = () => {
        resume();
        equip(type);
      };
      dialog.querySelector('section').append(button);
    });
  }
  $('showCommunity').onclick = () => community();
  $('showJournal').onclick = journal;
  $('showCampaign').onclick = campaignJournal;
  $('showCamp').onclick = () => workshop();
  $('showMap').onclick = map;
  $('showBag').onclick = inventory;
  $('showPause').onclick = pause;
  function pause() {
    const goal = target();
    panel(
      'pause',
      'Каскад　 /　 ' + (fps > 0 ? Math.round(fps) + ' кадр/с' : 'Сосновый лог'),
      'Пауза',
      '<p>' +
        goal.label +
        ' · ' +
        goal.title +
        '<br>Службы рынка　' +
        count(p) +
        '/3　 ·　 Постройки　' +
        p.builds.length +
        '</p>',
      [
        ['Продолжить', resume, true],
        ['Община · O', () => community()],
        ['Журнал · J', journal],
        ['Вторая волна · U', campaignJournal],
        ['Мастерская · K', () => workshop()],
        ['Карта · M', map],
        ['Рюкзак · I', inventory],
        [
          'Управление',
          () =>
            panel('help', 'Выживание', 'Управление', '<p>' + guideText + '</p>', [['Назад', pause]], 'help'),
        ],
        [
          'Графика · ' + presets[quality],
          () => {
            quality = (quality + 1) % 3;
            ratio = 1;
            resize();
            pause();
          },
        ],
        [
          'Мышь · ' + Math.round(sensitivity * 100) + '%',
          () => {
            sensitivity = sensitivity >= 1.75 ? 0.5 : sensitivity + 0.25;
            pause();
          },
        ],
        [
          quiet ? 'Включить звук' : 'Выключить звук',
          () => {
            quiet = !audioToggle();
            pause();
          },
        ],
        [
          'Сохранить',
          () => {
            const ok = save();
            resume();
            tell(ok ? 'Поход сохранён на устройстве' : 'Сейчас сохранить не удалось');
          },
        ],
        [
          'В меню',
          () => {
            if (save()) window.location.reload();
            else
              panel('exit', 'Сохранение недоступно', 'Выйти без сохранения?', '', [
                ['Назад', pause],
                ['Выйти', () => window.location.reload()],
              ]);
          },
        ],
      ],
      'pause',
    );
  }
  function map(regional = !room) {
    // Buttons pass a MouseEvent. Only explicit booleans override the default.
    if (typeof regional !== 'boolean') regional = !room;
    const overview = regional && !room;
    const buttons = [['К игре · M', resume, true]];
    if (!room) buttons.push([overview ? 'Вокруг меня' : 'Весь мир', () => map(!overview)]);
    buttons.push(['Посты · U', campaignJournal]);
    panel(
      'map',
      room ? 'Дом ' + (room.house.id + 1) + '   /   Этаж ' + (room.level + 1) : 'Каскад　 /　 Север вверху',
      room ? 'План этажа' : overview ? 'Водохранилище' : 'Карта района',
      '<canvas id="plan" width="1200" height="1200"></canvas><p class="legend">' +
        (room
          ? 'Голубой — стекло · Оранжевый — замок · Белый — предмет'
          : overview
            ? 'Нажми на пост для маршрута. Ветряки дают снаряжение за 2 металла.'
            : 'Синий — лодки · Ромб — цель · Белый — материалы · Красный — бандиты') +
        '</p>',
      buttons,
      'atlas',
    );
    const chart = $('plan');
    if (!overview) return drawMap(chart.getContext('2d'), context(), true);
    worldMap(chart.getContext('2d'), context());
    const caption = dialog.querySelector('.legend'),
      hint = caption.textContent;
    function preview(e) {
      const s = mapPick(chart, e);
      const missing = s && prerequisite(p, s);
      chart.style.cursor = s && !missing && !loaded(p) ? 'pointer' : 'default';
      caption.textContent = !s
        ? hint
        : loaded(p)
          ? 'Закончи рейс с пассажиром или грузом'
          : s.label +
            '  ·  ' +
            (missing
              ? 'Сначала — ' + missing
              : Math.round(distance(p, s)) + ' м  ·  ' + (p.campaign.done[s.id] ? 'Снабжение' : s.title));
      return !missing && s;
    }
    chart.onmousemove = preview;
    chart.onmouseleave = () => (caption.textContent = hint);
    chart.onclick = (e) => {
      const s = preview(e);
      if (!s || !markSite(p, s.id)) return;
      ships.cancelRoute();
      save();
      resume();
      tell(s.label + ' · ' + (s.island ? 'У причала E, затем F и W' : 'Маршрут на карте · M'), 3);
    };
  }
  function store() {
    panel(
      'store',
      'Нижний рынок   /   ' + p.marks + ' марок',
      'У Боцмана',
      '<p>«У верфи банда. Могу продать оружие и припасы. А топор на дороге бери так».</p><section></section>',
      [
        ['Склад и улучшения', trading, true],
        ['Отойти от прилавка', resume],
      ],
      'shop',
    );
    for (const [type, cost, desc] of stock) {
      const a = document.createElement('button');
      a.className = 'item';
      a.disabled = p.marks < cost || p.owned.includes(type);
      a.innerHTML =
        icon(type) +
        '<span>' +
        kinds[type] +
        '<em>' +
        desc +
        '</em></span><b>' +
        (p.owned.includes(type) ? 'Куплено' : cost + ' мар.') +
        '</b>';
      a.onclick = () => {
        if (buy(p, type)) {
          tone(540, 0.15);
          save();
          store();
        }
      };
      dialog.querySelector('section').append(a);
    }
  }
  function talk(a) {
    if (a.region) return regionalTalk(a, p, { panel, resume, tell, save });
    const frightened = a.alarm > 0;
    const text =
      a.engineer && p.rescued
        ? 'Забирай ключ. Я могу починить топор. Батарея здесь, на столе. С ней отправляйся к мачте на север.'
        : frightened
          ? 'Тише! Здесь слышно даже стекло через протоку. Переждём немного.'
          : p.stage === 2
            ? 'Слышишь моторы? После твоего сигнала с плотины прислали помощь. Будешь на рынке, скажи Боцману, что мы живы.'
            : p.stage === 1
              ? 'На севере осталась рабочая антенна. Рация у основания мачты, с южной стороны. Иди на двойной красный огонь.'
              : [
                  'В восточном доме верфи ищи жёлтую батарею на столе у перегородки. Первый этаж, окна на юг.',
                  'На первом причале лежит пистолет. На верфи держись за ящиками, пока патруль проходит мимо.',
                  'Через выбитое окно можно попасть прямо к столу. С другой стороны в мастерской есть лестница на крышу.',
                ][a.id % 3];
    const buttons = [['До встречи', resume, true]];
    if (!frightened && a.job === 'фельдшер' && p.hp < 100 && p.marks >= 8) {
      buttons.push([
        'Перевязка · 8 марок',
        () => {
          p.marks -= 8;
          p.hp = Math.min(100, p.hp + 35);
          resume();
          save();
          tell('Перевязка завершена');
        },
      ]);
    }
    if (
      !frightened &&
      ['механик', 'мастер верфи'].includes(a.job) &&
      p.owned.includes('axe') &&
      p.durability < 100 &&
      p.marks >= 6
    ) {
      buttons.push([
        'Починить топор · 6 марок',
        () => {
          p.marks -= 6;
          p.durability = 100;
          resume();
          save();
          tell('Топор отремонтирован');
        },
      ]);
    }
    if (!a.helped && !frightened && p.med > 0 && !a.engineer)
      buttons.push([
        'Отдать аптечку · +25 марок',
        () => {
          a.helped = true;
          p.med--;
          p.marks += 25;
          resume();
          tell('Спасибо за помощь  ·  +25 марок');
        },
      ]);
    panel('talk', a.job, a.name, '<p>«' + text + '»</p>', buttons);
  }
  function pick(door) {
    const center = 0.22 + Math.random() * 0.56;
    panel(
      'lock',
      'Запертая дверь',
      'Вскрыть замок',
      '<p>Нажми пробел, когда бегунок окажется в зелёной зоне. Шум может привлечь патруль.</p><div id="lockbar"><span style="left:' +
        100 * (center - 0.128) +
        '%"></span><b></b></div><p id="lockmsg"></p>',
      [
        ['Повернуть  ·  Пробел', tryLock, true],
        ['Отойти', resume],
      ],
    );
    lock = { door, center, needle: 0, start: performance.now() };
  }
  function tryLock() {
    if (!lock) return;
    const { door, center, needle } = lock;
    if (useLock(door, needle, center)) {
      houses.toggle(door);
      tone(460, 0.16);
      resume();
      tell('Дверь открыта');
    } else {
      tone(106, 0.16);
      fight.noise(p.x, p.z, 21);
      write('lockmsg', 'Заело. Попробуй ещё раз.');
    }
  }
  function finish(result = radioOnline(p)) {
    if (!result) return;
    ships.cancelRoute();
    save();
    tone(620, 0.41);
    if (typeof result === 'string') {
      tell(result, 4);
      return;
    }
    tone(860, 0.51, 0.2, 0.23);
    panel(
      'finish',
      'Нижний рынок　 /　 ' + count(p) + ' из 3　 /　 +' + result.amount + ' марок',
      result.title,
      '<p>' +
        result.story +
        '</p><p>Дальше　·　' +
        (p.evacuated && !p.campaign.done.dam
          ? 'U  Вторая волна · Свяжись с постами и реши судьбу плотины'
          : target().title) +
        '</p>',
      [
        ['Продолжить', resume, true],
        ['Община · O', () => community()],
        ['Журнал · J', journal],
        ['Вторая волна · U', campaignJournal],
        ['Мастерская · K', () => workshop()],
      ],
    );
  }
  function dead() {
    panel(
      'death',
      'Нижний рынок',
      'Тебя подобрал рыбак',
      '<p>За спасение уйдёт до 15 марок. Найденные вещи останутся при тебе, лодки останутся там, где ты их бросил.</p>',
      [
        [
          'Очнуться на берегу',
          () => {
            if (p.inCar) vehicle.leave(true);
            if (ships.active) {
              ships.active.speed = 0;
              ships.leave(p);
            }
            loseLoad(p);
            Object.assign(p, {
              thirst: Math.max(50, p.thirst),
              x: 0,
              z: 56,
              y: 1.25,
              yaw: 0,
              pitch: -0.11,
              hp: 100,
              energy: 100,
              marks: Math.max(0, p.marks - 15),
              speed: 0,
              vx: 0,
              vy: 0,
              vz: 0,
              swimming: false,
              transition: null,
              roll: null,
              rollWait: 0,
              takeoff: 0,
              landPower: 0,
              landTime: 0,
              landingGrace: 0,
              grounded: true,
              driving: false,
            });
            p.crouch = false;
            p.prone = false;
            p.low = p.lowerTime = p.duck = 0;
            shield = t + 6;
            blood = 0;
            resume();
            save();
          },
          true,
        ],
        ['В меню', () => window.location.reload()],
      ],
    );
  }
  function visible(a, y, self) {
    const eye = new T.Vector3(p.x, p.y + 1.49 - lowerBody(p), p.z),
      d = new T.Vector3(a.x, y, a.z).sub(eye),
      n = d.length();
    const hit = geo.ray(eye, d.normalize(), n - 0.09);
    return !hit || hit.solid === self;
  }
  function interaction() {
    if (crawling(p)) return;
    if (wild.fishing) return wild.interact();
    if (blueprint) return [spot().error || 'Поставить · ' + plans[blueprint][0], place, true];
    if (p.transition || p.roll) return;
    const carAction =
      campaignInteraction() || vehicle.interact() || windInteraction(p, { panel, save, tell, resume });
    if (carAction) return carAction;
    if (!p.driving && p.grounded && Math.abs(p.y - 1.25) < 0.4) {
      if (!p.seized && distance(p, depot) < 2.05 && visible(depot, depot.y + 0.57))
        return [
          'Взять катушку и металл',
          () => {
            p.coil = p.seized = true;
            p.trackRoad = false;
            p.stock.metal += 4;
            fight.noise(p.x, p.z, 16);
            tone(660, 0.12);
            save();
            tell('Катушка и 4 металла · K  Передатчик', 4);
          },
        ];
      if (!p.stash && distance(p, bunker) < 2.05 && visible(bunker, bunker.y + 0.57))
        return [
          'Забрать аварийный запас',
          () => {
            p.stash = true;
            p.med += 2;
            p.flask = 1;
            give(p, 'rounds');
            save();
            tell('Аптечки ×2 · Вода и патроны');
          },
        ];
    }
    if (p.driving) {
      const goal = target(),
        b = ships.active;
      if (nearGoal(b, goal)) {
        if (!slow(b)) return ['Сбрось скорость · Пробел', () => tell('Затормози у цели'), false];
        return [
          goal.action,
          () => {
            const result = transfer(p, b, t);
            if (result) finish(result);
          },
          true,
        ];
      }
      if (loaded(p))
        return [
          'Сначала заверши рейс',
          () =>
            tell(
              ships.path.length
                ? 'Держи W до остановки'
                : 'На борту ' +
                    (p.passenger ? 'Лида' : 'груз') +
                    ' · ' +
                    (p.cargo && p.cargo !== 3 ? 'J выбрать рейс' : 'F курс на рынок'),
            ),
          false,
        ];
    }
    if (p.driving)
      return [
        Math.abs(p.speed) > 3.8
          ? 'Сначала затормози · Пробел'
          : ships.landing()
            ? 'Высадиться на берег'
            : 'Прыгнуть в воду',
        () => {
          ships.leave(p);
          if (!p.driving && p.grounded && !p.firstApproachDone && !p.stage && distance(p, docks[1]) < 18) {
            p.firstApproachDone = true;
            p.landingGrace = 4;
            tell('Патруль рядом   ·   X тихий шаг   ·   B отвлечь камнем', 3.8);
          }
        },
      ];
    const aid = world.aid(p, visible, tell, save);
    if (aid) return aid;
    if (atTrade()) return ['Торговля · Оружие и склад', store];

    const stack = nearest(nodes, p, 2.05, (a) => Math.abs(a.y - p.y) < 1.45 && visible(a, a.y + 0.24));
    if (stack)
      return [
        'Собрать · ' + goods[stack.type][0] + ' ×' + goods[stack.type][2],
        () => {
          if (!collect(p, resources.indexOf(stack), stack, t)) return;
          sync();
          tone(490, 0.12);
          save();
          tell(goods[stack.type][0] + ' ×' + p.stock[stack.type] + '　·　K  Мастерская');
        },
      ];
    if (!room && p.x < 4.1 && p.medic && distance(p, clinic) < 2.65)
      return [
        'Лида · Бесплатная помощь',
        () => {
          p.hp = 100;
          tell('Лида · «Я на посту. Береги себя, капитан».');
          save();
        },
      ];
    if (!room && p.water && distance(p, { x: 4.42, z: 56.9 }) < 2.5)
      return [
        'Попить и наполнить флягу',
        () => {
          p.flask = 1;
          p.thirst = 100;
          tell('Фляга полна');
          save();
        },
      ];
    if (distance(p, radio) < 2.39 && !room)
      return [
        p.stage === 1 ? 'Подключить батарею и выйти в эфир' : 'Рация',
        () =>
          p.stage === 1
            ? finish()
            : tell(p.stage ? 'Канал открыт. Буксир в пути.' : 'Нужна батарея из дома на верфи.'),
      ];
    const item = nearest(
      world.items,
      p,
      2.01,
      (a) => !a.taken && Math.abs(a.y - p.y) < 1.54 && visible(a, a.y + 0.19),
    );
    if (item)
      return [
        'Взять · ' + kinds[item.type],
        () => {
          give(p, item.type);
          if (item.type === 'cell') {
            markSite(p, null);
            p.job = 'radio';
            p.trackRoad = false;
          }
          if (item.loot) {
            const prior = p.weapon;
            give(p, item.loot);
            p.weapon = prior;
          }
          item.taken = true;
          item.obj.visible = false;
          tone(492, 0.16, 0.14);
          tell(
            item.type === 'cell'
              ? 'Батарея у тебя. Неси её к мачте на севере.'
              : item.type === 'pack'
                ? (item.loot ? kinds[item.loot] + '  ·  ' : '') + '+16 марок и патроны'
                : item.type === 'money'
                  ? '+24 марки'
                  : slots.includes(item.type)
                    ? kinds[item.type] +
                      ' в руках   ·   ' +
                      (slots.indexOf(item.type) + 1) +
                      '   /   ЛКМ ' +
                      (p.ammo[item.type] !== undefined ? 'выстрел' : 'удар')
                    : kinds[item.type] + '  ·  Взято',
            3,
          );
          save();
        },
      ];
    const site = closest();
    if (site?.type === 'door')
      return [
        site.open ? 'Закрыть дверь' : 'Открыть дверь',
        () => {
          tell(useCamp(p, site, t, crowd));
          save();
        },
      ];
    if (site && ['tent', 'bench', 'still'].includes(site.type))
      return [plans[site.type][0] + ' · Использовать', () => workshop(site)];
    const mate = nearest(mates.slice(0, 3), p, 2.1, (a) => a.art.root.visible && visible(a, a.y + 1.3));
    if (mate) return [mate.name + ' · Отряд', () => community(1)];
    if (!p.driving && distance(p, { x: 38, z: 136 }) < 2.1 && visible({ x: 38, z: 135.5 }, 2.43))
      return ['Рация · Обстановка на постах', () => community(4)];
    if (!p.driving && distance(p, { x: 34, z: 140 }) < 2.5)
      return ['Костёр · Приготовить еду', () => community(2)];
    const actor = nearest(
      world.people,
      p,
      1.98,
      (a) => a.hp > 0 && !a.trader && Math.abs(p.y - a.y) < 1 && visible(a, a.y + 1.49),
    );
    const door = nearest(
      houses.doors,
      p,
      1.53,
      (a) => Math.abs(p.y - a.y) < 0.75 && room?.house.id === a.building,
    );
    if (door)
      return [
        door.locked
          ? p.rescued && door.building === 3 && door.level === 0
            ? 'Открыть ключом Якова'
            : 'Вскрыть замок'
          : door.open
            ? 'Закрыть дверь'
            : 'Открыть дверь',
        () => {
          if (door.locked && p.rescued && door.building === 3 && door.level === 0) {
            door.locked = false;
            tell('Мастерская  ·  Ключ Якова');
          }
          if (door.locked) return pick(door);
          if (door.open && Math.abs(p.z - door.z) < 0.38) return tell('Сделай шаг от двери');
          houses.toggle(door);
          tone(187, 0.15);
        },
      ];
    const ladder = nearest(
      houses.ladders,
      p,
      1.27,
      (a) => (Math.abs(p.y - a.low) < 0.53 || Math.abs(p.y - a.high) < 0.53) && p.z < a.z + 0.73,
    );
    if (ladder) {
      const up = p.y < ladder.low + 1.6;
      return [
        up ? 'По лестнице вверх' : 'По лестнице вниз',
        () => {
          geo.climb(p, ladder.x, up ? ladder.high : ladder.low, ladder.z, 0.76, 0);
          tone(185, 0.08);
        },
      ];
    }
    const w = nearest(houses.windows, p, 1.81, (a) => {
      if (!(Math.abs(a.floor - p.y) < 0.96 || (p.swimming && a.floor < 1))) return false;
      const dx = p.x - a.x,
        dz = p.z - a.z;
      return Math.abs(dx * a.nz - dz * a.nx) < a.w / 2 + 0.16 && Math.abs(delta(course(p, a) - p.yaw)) < 1.46;
    });
    if (w)
      return [
        w.broken ? (room ? 'Вылезти наружу' : 'Залезть в окно') : 'Выбить стекло',
        () => {
          if (!w.broken) {
            smash(w);
            p.energy = Math.max(0, p.energy - 5);
            return;
          }
          if (!geo.vault(p, w)) tell('С другой стороны что-то мешает');
        },
      ];
    if (actor?.alarm > 0)
      return [
        'Успокоить · ' + actor.name,
        () => {
          if (actor.stun || actor.threat?.gun !== undefined || fight.danger) {
            tell('Сначала уйди от погони', 1.5);
            return;
          }
          if (p.weapon !== 'fists') {
            tell('Убери оружие  ·  1', 1.5);
            return;
          }
          if (p.energy < 8) {
            tell('Переведи дух');
            return;
          }
          p.energy -= 8;
          actor.alarm = 0;
          actor.threat = null;
          actor.wait = 1.4;
          tell(actor.name + ' · Теперь можно поговорить', 1.5);
        },
      ];
    if (actor) return ['Поговорить · ' + actor.name, () => talk(actor)];
    const b = nearest(ships.boats, p, 4.8, (a) => {
      const dx = p.x - a.x,
        dz = p.z - a.z,
        c = Math.cos(a.yaw),
        s = Math.sin(a.yaw);
      return (
        Math.abs(dx * c + dz * s) < 1.8 * a.scale + 2.5 &&
        Math.abs(-dx * s + dz * c) < 3.6 * a.scale + 1.7 &&
        p.y < 2.3 &&
        !room &&
        visible(a, 1.75)
      );
    });
    if (b)
      return [
        'За штурвал · ' + b.name,
        () => {
          ships.board(b, p);
          if (b.model)
            tell(
              b.name +
                ' · ' +
                [
                  '',
                  'Тихий мотор',
                  'Усиленная тяга с грузом',
                  'Усиленные борта',
                  'Скоростная почта',
                  'Лечение на стоянке',
                ][b.model] +
                ' · F курс',
              4,
            );
        },
      ];
    if (p.swimming) {
      const l = geo.ledge(p);
      if (l) return ['Подтянуться', () => geo.climb(p, l.x, l.y, l.z)];
    }
    return wild.interact();
  }
  function key(e) {
    if ((e.ctrlKey && !e.code.startsWith('Control')) || e.metaKey || (e.altKey && !e.code.startsWith('Alt')))
      return;
    const k = e.code;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Tab'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    if (paused) {
      if ((paused === 'journal' && k === 'KeyJ') || (paused === 'workshop' && k === 'KeyK')) return resume();
      if (k === 'KeyO' && !['death', 'finish', 'lock'].includes(paused))
        return paused === 'community' ? resume() : community();
      if (paused === 'campaign' && k === 'KeyU') return resume();
      if (
        ['pause', 'finish', 'journal', 'campaign', 'inventory', 'workshop', 'map', 'community'].includes(
          paused,
        )
      ) {
        if (k === 'KeyU') return campaignJournal();
        if (k === 'KeyM' && paused !== 'map') return map();
        if (k === 'KeyJ') return journal();
        if (k === 'KeyK') return workshop();
      }
      if (paused === 'help' && k === 'Escape') return pause();
      if (paused === 'lock' && k === 'Space') {
        tryLock();
        return;
      }
      const buttons = Array.from(dialog.querySelectorAll('button:not(:disabled)'));
      if (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Tab', 'KeyW', 'KeyS'].includes(k)) {
        const index = buttons.indexOf(document.activeElement);
        const step = ['ArrowUp', 'ArrowLeft', 'KeyW'].includes(k) || e.shiftKey ? -1 : 1;
        buttons[index < 0 ? 0 : (index + step + buttons.length) % buttons.length]?.focus();
        return;
      }
      if (k === 'Enter' || k === 'Space') {
        e.preventDefault();
        (buttons.includes(document.activeElement)
          ? document.activeElement
          : dialog.querySelector('button.primary') || buttons[0]
        )?.click();
        return;
      }
      if (paused === 'inventory' && /^Digit[1-5]$/.test(k)) {
        dialog.querySelectorAll('.item')[Number(k.at(-1)) - 1].click();
        return;
      }
      if (paused === 'inventory' && k === 'KeyQ') {
        dialog.querySelector('.row button').click();
        return;
      }
      if (paused === 'pause' && k === 'KeyI') {
        inventory();
        return;
      }
      if (paused === 'inventory' && k === 'KeyI') {
        resume();
        return;
      }
      if (
        (paused === 'map' && k === 'KeyM') ||
        (paused === 'pause' && k === 'KeyP') ||
        (!['death', 'finish'].includes(paused) && k === 'Escape')
      )
        resume();
      return;
    }
    if (k === 'AltLeft' || k === 'AltRight') {
      if (!choosing) {
        choosing = true;
        resetInput();
        mouse.disable();
      }
      return;
    }
    if (
      !blueprint &&
      !p.driving &&
      !choosing &&
      (k === 'ControlLeft' || k === 'ControlRight' || (k === 'KeyX' && crawling(p)))
    ) {
      if (fight.swing || wild.fishing || fight.reloading) return tell('Дождись конца действия', 1);
      const message = changeStance(p, geo, crowd, k === 'KeyX');
      if (message) return tell(message, 1.3);
      autoRun = jump = pulse = fire = aiming = false;
      return tell(
        p.prone
          ? 'Ползком  ·  Ctrl встать  ·  X присесть'
          : p.crouch
            ? 'Тихий шаг  ·  X встать'
            : 'Обычный шаг',
        1.6,
      );
    }
    if (crawling(p) && ['KeyK', 'KeyE', 'KeyB', 'KeyZ'].includes(k)) {
      return tell('Сначала поднимись  ·  Ctrl или X', 1.3);
    }
    if (blueprint) {
      if (k === 'Escape' || k === 'KeyK' || k === 'KeyP') {
        cancelBuild();
        tell('Строительство отменено', 1.3);
        return;
      }
      if (k === 'KeyR') {
        rotation++;
        return;
      }
      if (k === 'KeyE') return place();
      if (['KeyV', 'KeyB', 'KeyF', 'KeyZ', 'Space'].includes(k)) return;
    }
    if (k === 'KeyO') return community();
    if (k === 'KeyU') return campaignJournal();
    if (k === 'KeyN' && !p.driving && !blueprint && !aiming) {
      autoRun = !autoRun;
      if (autoRun && !crawling(p)) p.crouch = false;
      tell(autoRun ? 'Автобег · WASD или N для остановки' : 'Автобег выключен', 1.8);
      return;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyV', 'KeyX', 'KeyZ', 'ArrowUp', 'ArrowDown'].includes(k))
      autoRun = false;
    if (k === 'KeyJ') return journal();
    if (k === 'KeyK') return workshop();
    if (k === 'KeyT') {
      tell(drink(p));
      save();
      return;
    }
    keys.add(k);
    if (k === 'KeyP' || k === 'Escape') pause();
    if (k === 'KeyM' || k === 'Tab') map();
    if (k === 'KeyI') inventory();
    if (paused) return;
    if (/^Digit[1-5]$/.test(k)) return equip(slots[Number(k.at(-1)) - 1]);
    if (p.roll) return;
    if (k === 'KeyF' && !p.driving && !p.transition && !turn) turn = 0.29;
    if (k === 'KeyZ') {
      const message =
        fight.swing || fight.reloading
          ? 'Дождись конца действия'
          : beginRoll(
              p,
              geo,
              pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'),
              pressed('KeyD') - pressed('KeyA'),
              crowd,
            );
      if (message) tell(message, 1.2);
      else {
        fire = aiming = jump = pulse = false;
        fight.noise(p.x, p.z, 6);
      }
    }
    if (k === 'KeyE') {
      const a = interaction();
      if (a) {
        if ($('status').textContent.startsWith('Подойди ближе')) until = 0;
        turn = 0;
        a[1]();
      } else tell('Подойди ближе к предмету, человеку или окну', 1.6);
    }
    if (k === 'Space') jump = true;
    if (k === 'KeyH') $('voyage').classList.toggle('clean');
    if (k === 'KeyG') {
      autoWeather = false;
      breeze.rain = !breeze.rain;
      tell(breeze.rain ? 'Надвигается ливень' : 'Дождь стихает');
    }
    if (k === 'KeyL') {
      flash = !flash;
      tell(flash ? 'Фонарь включён' : 'Фонарь выключен', 1);
    }
    if (k === 'KeyQ') {
      if (heal(p)) {
        tone(735, 0.23);
        tell('Использована аптечка');
      } else tell(p.med ? 'Здоровье полное' : 'Нет аптечек');
    }
    if (k === 'KeyF' && ships.active) ships.route(target().dock);
    if (k === 'KeyC' && !p.driving) {
      p.third = !p.third;
      tell(p.third ? 'Вид от третьего лица' : 'Вид от первого лица', 1);
    }
    if (k === 'KeyX') {
      if (p.inCar) vehicle.center();
      else if (p.driving) ships.center();
      else if (p.grounded && !p.transition) {
        p.crouch = !p.crouch;
        tell(p.crouch ? 'Тихий шаг  ·  X встать  ·  Ctrl лечь' : 'Обычный шаг', 1);
      }
    }
    if (k === 'KeyC' && ships.active) ships.chase.deck = !ships.chase.deck;
    if (k === 'KeyB') stones.toss(p, cam, t);
    if (
      k === 'KeyR' &&
      !fight.reload(p) &&
      !fight.reloading &&
      p.ammo[p.weapon] !== undefined &&
      p.reserve[p.weapon] > 0 &&
      !p.driving &&
      !p.swimming &&
      !p.transition
    )
      tell('Магазин полон', 1.2);
    if (k === 'KeyV') pulse = true;
  }
  addEventListener('keydown', key);
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (choosing && !e.altKey) {
      choosing = false;
      if (!paused) mouse.enable();
    }
  });
  addEventListener('blur', () => {
    if (!paused) pause();
  });
  addEventListener('pagehide', save);
  canvas.oncontextmenu = (e) => e.preventDefault();
  // Pointer events only report the first button down and last button up.
  // Mouse events let the player fire while holding aim, in either order.
  canvas.onpointerdown = null;
  function mouseButton(n, down) {
    if (down) autoRun = false;
    if (blueprint) {
      if (down && n === 0) place();
      else if (down && n === 2) cancelBuild();
      return;
    }
    if (paused || choosing || p.roll) return;
    if (n === 0 && down && crawling(p) && !Object.hasOwn(p.ammo, p.weapon))
      return tell('Для удара поднимись  ·  X', 1.2);
    if (n === 0) {
      fire = down && !p.driving;
      if (fire) pulse = true;
    }
    if (n === 2) aiming = down;
  }
  canvas.onmousedown = (e) => mouseButton(e.button, true);
  addEventListener('mouseup', (e) => mouseButton(e.button, false));
  if (window.webkit?.messageHandlers?.controls) {
    window.kaskadButton = mouseButton;
    window.kaskadPause = () => {
      if (blueprint) cancelBuild();
      else if (!paused) pause();
    };
  }
  function turnCamera(dx, dy) {
    if (!readyForInput || paused) return;
    if (p.driving) {
      if (p.inCar) vehicle.look(dx * sensitivity, dy * sensitivity);
      else ships.look(dx * sensitivity, dy * sensitivity);
      return;
    }
    const scale = 0.00255 * sensitivity * (1 - fight.aim * 0.48);
    p.yaw = delta(p.yaw + dx * scale);
    p.pitch = clamp(p.pitch - dy * scale, p.third ? -1.13 : -1.48, p.third ? 0.8 : 1.48);
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (paused || !e.deltaY) return;
      e.preventDefault();
      if (p.inCar) return;
      if (p.driving) ships.wheel(e.deltaY);
      else {
        const direction = wheel(e.deltaY * (e.deltaMode ? 32 : 1), performance.now());
        if (direction) {
          if (p.owned.length > 1) equip(cycle(p, direction));
          else tell('Найди оружие на причале или у Боцмана', 1.55);
        }
      }
    },
    { passive: false },
  );
  const waypoint = new T.Vector3();
  function hud() {
    $('voyage').classList.toggle('choosing', choosing);
    const indoor = !!room,
      act = interaction(),
      active = ships.active;
    const goal = target(),
      dist = goal ? Math.round(distance(goal, p)) : 0;
    const zone = indoor
      ? 'Дом ' +
        (room.house.id + 1) +
        '  /  Этаж ' +
        (room.level + 1) +
        (p.z > room.house.z ? '  /  Жилая' : '  /  Мастерская')
      : !p.driving && Math.abs(p.x) < 20 && p.z > 37 && p.z < 72
        ? 'Нижний рынок'
        : p.driving
          ? p.inCar
            ? p.vehicleIndex
              ? 'Рудник 16'
              : 'Дозор 07'
            : active.name
          : p.z >= 72 && !p.swimming
            ? p.x < -61
              ? 'Западный блокпост'
              : p.x > 60
                ? 'Старая стоянка'
                : 'Южное шоссе'
            : p.swimming
              ? 'Открытая вода'
              : distance(p, radio) < 28
                ? 'Ретранслятор'
                : distance(p, plots[3]) < 34
                  ? 'Судоверфь'
                  : 'Каскад';
    updateBelt(p, fight.aim);
    write(
      'district',
      !indoor && distance(p, clearing) < 24 ? clearing.label : (!indoor && !p.driving && district(p)) || zone,
    );
    const guidance = direction(goal);
    write('objective', blueprint ? plans[blueprint][0] : goal.title + '  ·  ' + dist + ' м');
    write('detail', blueprint ? 'R повернуть · E поставить · Esc отменить' : guidance.detail);
    const timer = p.job === 'supply' && p.freight ? Math.ceil(45 - t + p.dispatched) : 0;
    write(
      'progress',
      goal.local
        ? 'Сосновый лог　·　O Община'
        : goal.campaign
          ? campaignProgress(p, t)
          : timer > 0
            ? 'Премия +20 марок　·　' + timer + ' с'
            : p.evacuated
              ? 'Фарватер открыт　·　Рейсов ' + p.runs
              : 'Рынок ' + count(p) + '/3　 ·　 U  Вторая волна',
    );
    write('hunger', Math.ceil(p.food.hunger));
    $('hungerGauge').style.width = p.food.hunger + '%';
    $('hungerLine').classList.toggle('dry', p.food.hunger < 20);
    const e = p.community.event;
    const load = burden(p);
    $('incident').hidden = !e && !load.over;
    if (e || load.over)
      write(
        'incident',
        (e
          ? conflicts[e.kind] +
            '  ·  ' +
            (t < e.start ? 'через ' : '') +
            Math.ceil((t < e.start ? e.start : e.end) - t) +
            ' с\n' +
            (['raid', 'siege', 'cache'].includes(e.kind) ? e.label + '  ·  ' : '') +
            'O Община'
          : '') + (load.over ? '\nПерегруз  ·  ' + Math.ceil(load.kg) + ' / ' + load.cap + ' кг' : ''),
      );
    write('hydration', Math.ceil(p.thirst));
    $('waterGauge').style.width = p.thirst + '%';
    $('hydrationLine').classList.toggle('dry', p.thirst < 20);
    write('bearing', String(Math.round(((p.yaw * 180) / Math.PI + 360) % 360) % 360).padStart(3, '0') + '°');
    const minutes = (Math.floor((solar * 1440) / 560) + 1020) % 1440;
    write(
      'clock',
      'День ' +
        p.community.day +
        '　' +
        String(Math.floor(minutes / 60)).padStart(2, '0') +
        '∶' +
        String(minutes % 60).padStart(2, '0') +
        '  /  ' +
        (breeze.squall.value > 0.3 ? 'Ливень' : breeze.darkness.value > 0.65 ? 'Ночь' : 'Облачно'),
    );
    const behind =
      !!fight.danger &&
      !p.driving &&
      fight.bots.some(
        (b) => b.hp && b.alert && distance(p, b) < 4.2 && Math.abs(delta(course(p, b) - p.yaw)) > 2.22,
      );
    write(
      'alarm',
      behind ? 'Сзади   ·   F  развернуться' : fight.danger ? 'Преследуют  ·  ' + fight.danger : '',
    );
    // Show the dedicated disembark prompt only at a real landing.
    const onCourse = active && ships.path.length > 0 && !nearGoal(active, goal);
    if (t > damageUntil) write('damage', '');
    $('voyage').classList.toggle('pursuit', !!fight.danger);
    write(
      'action',
      act &&
        (!p.inCar || Math.abs(p.speed) < 0.65) &&
        (!active || act[2] || (!loaded(p) && !onCourse && ships.landing()))
        ? (act[3] || (blueprint && spot().error) ? '' : 'E   ·   ') + act[0]
        : '',
    );
    write('hp', Math.ceil(p.hp));
    write('energy', Math.ceil(p.energy));
    $('health').style.width = p.hp + '%';
    $('power').style.width = Math.ceil(p.energy) + '%';
    $('blood').style.opacity = Math.max(blood, p.hp < 26 ? 0.21 : 0);
    const reticle = $('aim');
    reticle.hidden = p.driving || !!p.transition || !!p.roll;
    reticle.classList.toggle('water', p.swimming);
    const gun = p.ammo[p.weapon] !== undefined;
    const cue = wild.fishing
      ? 'Рыбалка'
      : fight.focus?.deer
        ? fight.focus.name
        : reticle.hidden || p.swimming
          ? ''
          : fight.blocked
            ? 'Преграда'
            : fight.impact
              ? 'Контакт'
              : !gun && fight.reachableActor
                ? fight.reachableActor.civilian
                  ? 'Мирный житель'
                  : 'ЛКМ  ·  Удар'
                : !gun && fight.focus && !fight.focus.civilian
                  ? 'Подойди ближе'
                  : gun && fight.reloading
                    ? 'Перезарядка'
                    : gun && !p.ammo[p.weapon]
                      ? p.reserve[p.weapon]
                        ? 'R  ·  Заряди'
                        : 'Нет патронов  ·  1–5'
                      : '';
    write('reach', cue);
    $('reach').classList.toggle('friendly', !!fight.reachableActor?.civilian);
    $('reloadBar').hidden = !fight.reloading;
    $('reloadBar').firstElementChild.style.width = Math.round(100 * fight.loading) + '%';
    $('supplies').classList.toggle('empty', gun && !p.ammo[p.weapon]);
    $('condition').classList.toggle('low', p.hp <= 30);
    $('voyage').classList.toggle('aiming', fight.aim > 0.5);

    contacts.update(p, fight, t);
    reticle.dataset.side = fight.blocked
      ? 'cover'
      : fight.focus?.civilian
        ? 'civil'
        : fight.focus
          ? 'enemy'
          : '';
    $('direction').hidden = t > impactUntil;
    if (impactUntil > t) $('direction').style.transform = 'rotate(' + delta(impactYaw - p.yaw) + 'rad)';
    reticle.classList.toggle('hit', fight.hit > 0);
    reticle.classList.toggle('kill', fight.kill && fight.hit > 0);
    reticle.classList.toggle('buck', p.weapon === 'shotgun');
    reticle.style.setProperty(
      '--gap',
      (p.weapon === 'shotgun' ? 17 : 8) +
        Math.round(Math.min(6, Math.abs(p.speed)) * 1.2 + fight.kick * 13 - fight.aim * 4) +
        'px',
    );
    write(
      'loadout',
      blueprint
        ? 'Строительство'
        : p.inCar
          ? 'За рулём'
          : active
            ? 'За штурвалом'
            : fight.reloading
              ? 'Перезарядка'
              : p.swimming
                ? 'Плавание'
                : p.prone
                  ? 'Ползком  ·  Ctrl встать'
                  : p.crouch
                    ? 'Тихий шаг'
                    : p.tired
                      ? 'Восстанови дыхание'
                      : p.roll
                        ? 'После переката'
                        : gun
                          ? p.reserve[p.weapon] > 0 && p.ammo[p.weapon] < guns[p.weapon]
                            ? 'R   Перезарядка'
                            : 'В руках'
                          : 'ЛКМ   Удар',
    );
    write(
      'weapon',
      p.swimming ? 'В воде' : p.driving ? Math.round(Math.abs(p.speed) * 3.6) + ' км/ч' : kinds[p.weapon],
    );
    write(
      'rounds',
      p.driving || p.swimming
        ? ''
        : p.ammo[p.weapon] !== undefined
          ? String(p.ammo[p.weapon]).padStart(2, '0') + ' / ' + p.reserve[p.weapon]
          : p.weapon === 'axe'
            ? 'Прочность  ' + p.durability + '%'
            : '',
    );
    $('rounds').classList.toggle('ammo', p.ammo[p.weapon] !== undefined);
    $('wear').hidden = p.driving || p.swimming || p.weapon !== 'axe';
    $('wear').firstElementChild.style.width = p.durability + '%';
    write('satchel', p.marks + ' марок　 Q ✚ ' + p.med + '　T Вода ×' + p.flask);
    write(
      'hintline',
      autoRun
        ? 'Автобег   ·   N остановиться'
        : blueprint
          ? 'ЛКМ  поставить　 ПКМ  отменить'
          : p.inCar
            ? 'W S  ход　A D  руль　Пробел  тормоз　X  вид'
            : active
              ? ships.path.length
                ? 'Держи W   ·   Пробел отменяет курс'
                : Math.abs(p.speed) > 1.85
                  ? 'W S  ход　 A D  руль　 Пробел  тормоз'
                  : 'W S  ход　 A D  руль　 F  курс　 E  действие'
              : p.swimming
                ? 'Shift  быстрее　 Пробел  на берег'
                : p.roll || fight.aim > 0.5
                  ? ''
                  : choosing
                    ? 'Нажми на оружие или открой меню'
                    : p.prone
                      ? Math.cos(p.yaw - p.crawlYaw) < 0.94
                        ? 'Нет места для разворота · X присесть'
                        : 'WASD  ползти　X  присесть　Ctrl  встать'
                      : indoor
                        ? 'L  фонарь　 M  план этажа　 ⌥  курсор'
                        : gun
                          ? 'ПКМ  прицел　 ЛКМ  огонь　 Z  перекат'
                          : 'Shift  спринт　X  присесть　Ctrl  лечь　Пробел  прыжок',
    );
    if (t > until) write('status', '');
    const arrow = $('target'),
      nav = guidance.point;
    arrow.hidden =
      !!blueprint ||
      !nav ||
      (active && act?.[2]) ||
      (indoor && room.house.id !== 3) ||
      !!p.roll ||
      !!p.transition ||
      fight.aim > 0.3 ||
      (act && distance(p, nav) < 1.85);
    if (!arrow.hidden) {
      waypoint.copy(nav).project(cam);
      const rear = waypoint.z > 1 || waypoint.z < -1;
      const x = rear ? Math.sign(delta(course(p, nav) - p.yaw)) || 1 : waypoint.x;
      const edge = Math.abs(x) > 0.81;
      const left = clamp(0.5 + x * 0.5, 0.095, 0.905);
      const top = edge ? 0.43 : clamp(0.5 - waypoint.y * 0.5, 0.27, 0.71);
      arrow.style.left = left * 100 + '%';
      arrow.style.top = top * 100 + '%';
      arrow.classList.toggle('edge', edge);
      arrow.classList.toggle('offset', !edge && Math.abs(left - 0.5) < 0.067 && Math.abs(top - 0.5) < 0.076);
      write(
        'target',
        (edge && x < 0 ? '←  ' : '') +
          guidance.label +
          '  ·  ' +
          Math.round(distance(p, nav)) +
          ' м' +
          (edge && x > 0 ? '  →' : ''),
      );
    }
    if (t - lastMap > 0.1) {
      lastMap = t;
      $('locator').classList.toggle('indoor', indoor);
      drawMap($('locator').getContext('2d'), context());
    }
  }
  const pressed = (...key) => Number(key.some((a) => keys.has(a)));
  function tick(dt) {
    t += dt;
    const thirsty = p.thirst;
    hydrate(p, p.turbines?.['ВЭУ-3'] ? dt * 0.6 : dt);
    campaignTick(p, dt, t);
    const indoors = !!room || sheltered(p);
    communityStep(p, t, dt, indoors, tell);
    const incident = p.community.event;
    const storm = incident?.kind === 'surge' && t >= incident.start;
    setSurge(storm ? Math.min(1, (t - incident.start) / 7, (incident.end - t) / 7) : 0);
    defend(p, t, geo, fight.bots, mates, tell);
    if (thirsty > 20 && p.thirst <= 20) tell('Заканчивается вода · T пить · K очиститель', 5);
    if (t >= refresh) sync();
    if (p.landingGrace > 0) p.landingGrace = Math.max(0, p.landingGrace - dt);
    mouse.tick(dt);
    const prevSolar = solar;
    solar = (solar + dt * (pressed('KeyY') ? 32 : 0.59)) % 560;
    if (prevSolar < (560 * 7) / 24 && solar >= (560 * 7) / 24) p.community.day++;
    if (autoWeather && t > switchRain) {
      breeze.rain = !breeze.rain;
      switchRain = t + (breeze.rain ? 32 : 128);
    }
    const rain = breeze.rain;
    if (storm || incident?.kind === 'drought') breeze.rain = storm;
    climate(t, dt);
    breeze.rain = rain;
    p.beam = flash;
    blood = Math.max(0, blood - dt * 1.4);
    const f = autoRun ? 1 : pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'),
      h = pressed('KeyD') - pressed('KeyA'),
      rot = pressed('ArrowRight') - pressed('ArrowLeft');
    if (turn > 0 && !p.driving) {
      const smooth = (x) => x * x * (3 - 2 * x);
      const start = turn / 0.29;
      turn = Math.max(0, turn - dt);
      p.yaw = delta(p.yaw + Math.PI * (smooth(start) - smooth(turn / 0.29)));
    }
    if (p.driving) world.tick(t, dt, p, fight.bots);
    if (!p.driving) {
      p.yaw = delta(p.yaw + rot * dt * 1.8);
      p.pitch = clamp(p.pitch + (pressed('PageUp') - pressed('PageDown')) * dt, -1.48, 1.48);
      geo.walk(
        p,
        {
          f,
          h,
          encumbrance: burden(p).slow * (p.food.hunger < 10 ? 0.82 : 1),
          wet: indoors ? 0 : breeze.squall.value,
          aim: aiming && p.ammo[p.weapon] !== undefined,
          run: !fight.swing && (autoRun || pressed('ShiftLeft', 'ShiftRight')),
          melee: !!fight.swing,
          indoor: !!room,
          people: crowd,
          jump,
        },
        dt,
        t,
        hurt,
      );
      if (p.grounded && p.speed > 5.25 && t > nextNoise) {
        fight.noise(p.x, p.z, 11);
        nextNoise = t + 0.58;
      }
      if (p.splash > 0.5) fight.noise(p.x, p.z, 9 + 10 * p.splash);
      world.tick(t, dt, p, fight.bots);
      if (p.third) {
        p.pitch = clamp(p.pitch, -1.13, 0.8);
        reach = followHero(cam, p, geo, fight, dt, room);
      } else {
        const bob =
          (p.swimming ? 0.052 : p.grounded ? 0.026 : 0) * Math.min(1, p.speed / 3) * Math.sin(p.stepPhase);
        cam.position.set(
          p.x,
          p.y + (p.swimming ? 1.19 : 1.584 - lowerBody(p)) + p.offset + bob - dip(p) * 1.38,
          p.z,
        );
        cam.rotation.set(p.pitch + fight.recoil * 0.018 + fight.impact * 0.014, -p.yaw, 0, 'YXZ');
        cam.updateMatrixWorld();
      }
    }
    jump = false;
    const focus = ships.active && target();
    ships.tick(
      p,
      t,
      dt,
      {
        focus: focus?.action && focus.dock !== docks[0] ? focus : null,
        gas: f,
        turn: clamp(h + rot, -1, 1),
        brake: pressed('Space'),
      },
      cam,
    );
    vehicle.tick(
      t,
      dt,
      {
        gas: f,
        turn: clamp(h + rot, -1, 1),
        brake: pressed('Space'),
        wet: breeze.squall.value,
        dark: breeze.darkness.value > 0.43,
      },
      cam,
    );
    animateDispatch(t, dt, p, ships);
    if (blueprint) {
      const q = spot();
      camp.preview(blueprint, q, !q.error);
    }
    camp.tick(t, dt, p);
    if (p.driving && Math.abs(p.speed) > 3 && t > nextNoise) {
      fight.noise(p.x, p.z, ships.active?.model === 1 ? 12 : p.inCar ? 32 : 25);
      nextNoise = t + 1.2;
    }
    const previous = room;
    room = location(p, plots);
    if (previous?.house !== room?.house) {
      lastMap = -1;
      if (room) tell('M  ·  План этажа      L  ·  Фонарь', 2.2);
    }
    const boost =
      !p.driving && !p.swimming && !room ? 4 * clamp((p.speed - 4.5) / 3, 0, 1) * (1 - fight.aim) : 0;
    const desired = p.driving
      ? 54 + Math.min(5, Math.abs(p.speed) * 0.21)
      : boost + (p.third ? 61 - fight.zoom * fight.aim * 0.76 : 70 - fight.zoom * fight.aim);
    const fov =
      Math.abs(desired - cam.fov) < 0.35 ? desired : cam.fov + (desired - cam.fov) * (1 - Math.exp(-dt * 16));
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (p.third && !p.driving) {
      const shoulder = new T.Vector3(
        p.x + 0.24 * Math.cos(p.yaw),
        p.y + 1.46 - lowerBody(p),
        p.z + 0.24 * Math.sin(p.yaw),
      );
      lamp.position.copy(cam.worldToLocal(shoulder));
      lamp.target.position.set(0, 0, -9);
    } else lamp.position.set(0.21, -0.19, -0.13);
    lamp.distance = p.turbines?.['ВЭУ-1'] ? 62 : 34;
    lamp.intensity =
      !p.driving && (flash || room || breeze.darkness.value > 0.48)
        ? flash
          ? room
            ? 6
            : p.turbines?.['ВЭУ-1']
              ? 52
              : 16
          : room
            ? 1.65
            : 5
        : 0;
    sight(
      ships.active
        ? ships.chase
        : p.inCar
          ? {
              deck: false,
              radius: Math.hypot(cam.position.x - p.x, cam.position.y - p.y - 1, cam.position.z - p.z),
            }
          : { deck: true },
      canvas,
    );
    const ammo = p.ammo[p.weapon];
    wild.tick(t, dt);
    fight.fishing = wild.fishing;
    fight.tick(t, dt, p, !wild.fishing && (pulse || fire || pressed('KeyV')), !wild.fishing && aiming, reach);
    hero(p, t, dt, fight, ships, reach);
    printShadows(cam, p, t, indoors ? 0 : breeze.squall.value);
    stones.tick(dt, t);
    if (ammo > p.ammo[p.weapon]) world.fright(p.x, p.z, 36);
    pulse = false;
    portScene.visible = p.x * p.x + p.z * p.z < 500 * 500;
    if (portScene.visible) {
      houses.tick(t, dt, p);
      land.tick(t, dt, p);
      coast.tick(t, dt, p);
    }
    breeze.bodyAxis.value
      .set(Math.sin(p.crawlYaw || 0), -Math.cos(p.crawlYaw || 0))
      .multiplyScalar(0.75 * (p.low || 0));
    breeze.trample.value.set(p.x, p.y, p.z, p.driving ? 1.64 : 0.71);
    clearingTick(p, t);
    const spill = updateMainland(p, t);
    updateWind(p, t, dt);
    updateOutposts(p, t);
    outside(t, dt, p);
    sky(
      t,
      cam,
      ships.active || {
        x: p.x,
        z: p.z,
        stepPhase: p.stepPhase,
        yaw: p.swimming && p.speed > 0.15 ? Math.atan2(p.vx, -p.vz) : p.yaw,
        onFoot: true,
        swimming: p.swimming,
        speed: p.speed,
        splash: p.splash || 0,
      },
      dt,
      solar,
    );
    foley(p, dt, !!room);
    p.splash = 0;
    hum(
      p.driving ? p.speed : p.swimming ? p.speed * 0.35 : 0,
      p.driving,
      breeze.squall.value * (indoors ? 0.15 : 1),
      p.inCar,
      spill,
    );
    if (t > nextRadio && !fight.danger && t > until && localGoal() && !p.community.event) {
      nextRadio = t + 70;
      const base = home(p);
      const log = p.community;
      if (!base) tell('Мира · «Для начала нужен настил. Открой мастерскую клавишей K».', 4);
      else if (!Object.keys(log.crew).length)
        tell('Тимур · «Я пойду с тобой за паёк. Загляни в отряд через O».', 4);
      else if (!log.materials.meal) tell('Семён · «Оставь на складе еду для дежурных. Открой O у дома».', 4);
      else if (!log.ally) tell('Мира · «Нам нужны союзники. Подойди к рации под навесом».', 4);
      else if (!log.corridor) tell('Сосновый лог · «Ждём конвой. Проверь сводку общины через O».', 4);
    }
    if (t > nextRadio && !fight.danger && t > until && !campaignGoal(p) && !p.campaign.done.dam) {
      nextRadio = t + 54;
      if (p.evacuated) tell('Дежурный · «Пришёл сигнал с плотины. Проверь канал U»', 4);
      else if (p.job === 'medic')
        tell(
          p.passenger
            ? 'Лида  ·  «Вижу рынок. Высади меня у причала».'
            : 'Лида  ·  «Я на оранжевом плоту. Дай знать, когда подойдёшь».',
          4,
        );
      else if (p.job === 'water') tell('Насосная  ·  «Возьмёшь два фильтра сразу, тормози заранее».', 4);
      else if (p.job === 'final') tell('Буксир  ·  «Ждём зелёного огня на востоке».', 4);
      else if (!p.stage) tell('Боцман  ·  «Яков ранен в доме 4. Прибереги аптечку. Залезай с юга».', 4);
      else if (p.stage === 1) tell('Канал 16  ·  «Вас еле слышно. Включите передатчик на севере».', 4);
    }
    if (p.hp <= 0) {
      dead();
      return;
    }
    if (t - lastSave > 12) save();
    hud();
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - old) * 0.001;
    old = now;
    if (paused) {
      if (lock) {
        lock.needle = 0.5 - 0.5 * Math.cos((now - lock.start) * 0.0025);
        $('lockbar').lastElementChild.style.left = lock.needle * 100 + '%';
      }
      return;
    }
    const dt = clamp(raw, 0, 0.08);
    tick(dt);
    render(scene, cam, false);
    if (raw < 0.3) {
      frames++;
      period += raw;
      elapsed += raw;
    }
    if (period >= 2.2) {
      fps = frames / period;
      frames = period = 0;
      if (!quality && elapsed > 4) {
        const next = clamp(ratio + (fps < 32 ? -0.1 : fps > 53 ? 0.05 : 0), 0.68, 1);
        if (Math.abs(next - ratio) > 0.01) {
          ratio = next;
          resize();
        }
      }
    }
  }
  readyForInput = true;
  if (nativeMouse && !paused) mouse.enable();
  $('home').hidden = true;
  $('voyage').hidden = false;
  if (saved) tell('Поход продолжен · O община · J рынок · U посты', 3);
  else if (roadStart === 'camp') tell('K · Поставь фундамент. У костра ждут трое выживших · O отряд', 7);
  else if (roadStart) tell('Вера · «Нужны пять досок. Перед щитом направо, потом прямо по шоссе».', 7);
  else tell('Лида  ·  «Я на плоту! Забери меня, на рынке раненые».', 6);
  old = performance.now();
  requestAnimationFrame(frame);
}
