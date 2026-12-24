import { delta } from './route.js';
import { v } from './model.js';
import { worldLimit } from './bounds.js';
import { fishingArt } from './fishingArt.js';

const castTime = 0.91,
  biteWindow = 1.84;
const standing = (p) => p.grounded && !p.swimming && !p.driving && !p.transition && !p.roll && p.hp > 0;

// A cast needs open water along the final metres of line and an
// unobstructed path from the rod. Piers count, rooftops and windows don't.
export function fishingSpot(p, geo) {
  if (!standing(p) || p.y < 0.25 || p.y > 1.86 || p.speed > 1.9) return;
  const dx = Math.sin(p.yaw),
    dz = -Math.cos(p.yaw);
  const wet = (d) => {
    const x = p.x + d * dx,
      z = p.z + d * dz;
    return (
      Math.max(Math.abs(x), Math.abs(z)) < worldLimit - 1 &&
      geo.floor(x, z, 2.2, 0.18) < -0.21 &&
      geo.clear(x, -0.19, z, 0.32)
    );
  };
  if (!wet(3.65)) return;
  let reach = 3.65;
  while (reach < 8.2 && wet(reach + 0.55)) reach += 0.55;
  if (reach < 5.2) return;
  const origin = v(p.x, p.y + 1.29 - (p.duck || 0) * 0.46, p.z);
  const ray = v(reach * dx, 0.13 - origin.y, reach * dz);
  const length = ray.length();
  if (geo.ray(origin, ray.normalize(), length, 0.04)) return;
  return { x: p.x, z: p.z, yaw: p.yaw, reach };
}

export function fishing(scene, p, geo, { tell, save }) {
  const rig = fishingArt(scene);
  let cast;
  function replace(state) {
    cast = p.wildlife.cast = state;
    rig.root.visible = !!cast;
  }
  function reset() {
    replace(p.wildlife.cast || null);
  }
  function end(message) {
    replace(null);
    tell(message, 2.7);
  }
  function valid() {
    return (
      standing(p) && Math.hypot(p.x - cast.x, p.z - cast.z) < 0.94 && Math.abs(delta(p.yaw - cast.yaw)) < 1.12
    );
  }
  function begin() {
    if (cast) return;
    const spot = fishingSpot(p, geo);
    if (!spot) return;
    replace({
      ...spot,
      elapsed: 0,
      bite: castTime + 2.25 + Math.random() * 3.5,
      stage: 'wait',
      reels: 0,
      strain: 0,
      pull: 0,
      landing: 0,
    });
    tell('Следи за поплавком · Когда он нырнёт, нажми E', 3);
  }
  function strain() {
    return cast.stage === 'reel' && cast.pull > 0;
  }
  function action() {
    if (!cast || !valid()) return;
    if (cast.stage === 'wait') {
      end('Удочка убрана · Дождись поклёвки перед подсечкой');
    } else if (cast.stage === 'bite') {
      cast.stage = 'reel';
      cast.hooked = cast.elapsed;
      cast.pull = 0.8;
      cast.slack = 1.28;
      tell('Рыба на крючке · Подматывай, пока леска свободна', 2.1);
    } else if (cast.stage === 'reel') {
      if (strain()) {
        if (++cast.strain > 1) end('Леска оборвалась · Дождись ослабления');
        else tell('Сильный рывок · Ещё один и леска порвётся', 1.74);
        return;
      }
      cast.reels++;
      cast.last = cast.elapsed;
      cast.pull = 0.66 + Math.random() * 0.64;
      cast.slack = 1.36;
      if (cast.reels === 3) {
        cast.stage = 'lift';
        tell('Поднимаешь улов…', 1);
      }
    }
  }
  function interact() {
    if (!cast) {
      if (fishingSpot(p, geo)) return ['Рыбалка · Забросить удочку', begin];
      return;
    }
    if (cast.stage === 'wait') return ['Убрать удочку · Жди поклёвки', action];
    if (cast.stage === 'bite') return ['Клюёт! Подсекай', action, true];
    if (cast.stage === 'lift') return ['Поднимаешь улов…', action, true, true];
    const count = ' · ' + cast.reels + '/3';
    return [(strain() ? 'Не тяни · Леска натянута' : 'Подмотать сейчас') + count, action, true, strain()];
  }
  function tick(t, dt) {
    if (!cast) return;
    if (!valid()) return end('Удочка убрана');
    cast.elapsed += dt;
    if (cast.stage === 'wait' && cast.elapsed >= cast.bite) {
      cast.stage = 'bite';
      tell('Поклёвка! · E подсечь', biteWindow);
    }
    if (cast.stage === 'bite' && cast.elapsed > cast.bite + biteWindow)
      return end('Рыба ушла · Подсекай, когда поплавок ныряет');
    if (cast.stage === 'reel') {
      if (cast.elapsed - cast.hooked > 10.5) return end('Рыба сошла с крючка · Подматывай быстрее');
      if (cast.pull > 0) cast.pull = Math.max(0, cast.pull - dt);
      else if ((cast.slack -= dt) <= 0) {
        cast.pull = 0.82;
        cast.slack = 1.35;
      }
    }
    if (cast.stage === 'lift' && (cast.landing += dt) >= 1.48) {
      p.food.fish++;
      end('Пойман окунь · Сырая рыба ×1');
      save();
      return;
    }
    rig.update(p, cast, t, strain(), castTime);
  }
  return {
    get active() {
      return !!cast;
    },
    interact,
    tick,
    reset,
  };
}
