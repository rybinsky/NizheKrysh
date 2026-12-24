import { lowerBody } from './stance.js';
import { Vector3 } from 'three';

// Images and text are projected from the same view as the crosshair.
// Discard hidden people before drawing, including those behind the player.
export function indicators(host, cam, geo, people, bots) {
  const line = new Vector3(),
    pos = new Vector3(),
    hero = new Vector3();
  const list = [...people, ...bots].map((a) => {
    const el = document.createElement('div');
    el.hidden = true;
    const title = document.createElement('span');
    el.append(title);
    host.append(el);
    return { a, el, title };
  });
  return {
    update(p, fight, t) {
      const visible = [];
      // Keep tags on the visible side of the shoulder camera. A distant
      // hostile's marker on the player's head looks like incoming damage.
      hero.set(p.x, p.y + 1.84 - lowerBody(p), p.z).project(cam);
      const avoidHero = p.third && !p.driving && !p.swimming && hero.z > 0 && hero.z < 1;
      for (const { a, el, title } of list) {
        const focus = fight.focus === a,
          friendly = a.civilian,
          aid = friendly && !a.hp;
        const range = (p.x - a.x) ** 2 + (p.z - a.z) ** 2 + (p.y - a.y) ** 2;
        if (!a.art.root.visible || (!a.hp && !friendly) || range > (focus ? 68 : friendly ? 14 : 34) ** 2) {
          el.hidden = true;
          continue;
        }
        pos.set(a.x, a.y + (aid ? 0.78 : a.y < -0.2 ? 1.02 : 1.46), a.z);
        line.copy(pos).sub(cam.position);
        const dist = line.length();
        pos.y += aid ? 0.45 : a.y < -0.2 ? 0.39 : (a.art.root.children[0]?.scale.y || 1) * 0.405;
        pos.project(cam);
        if (
          pos.z > 1 ||
          pos.z < -1 ||
          Math.abs(pos.x) > 0.975 ||
          pos.y < -1 ||
          pos.y > 1.24 ||
          geo.ray(cam.position, line.normalize(), dist - 0.07)
        ) {
          el.hidden = true;
          continue;
        }
        const close = range < (friendly ? 4.2 : 11) ** 2;
        const attacking = !friendly && a.windup > 0;
        const label =
          focus && fight.blocked
            ? 'Ствол перекрыт'
            : aid
              ? 'Нужна помощь'
              : attacking
                ? a.gun && a.y > 0
                  ? 'Стрелок · Целится'
                  : 'Бандит · Замах'
                : friendly
                  ? a.mate
                    ? a.name + (a.binding ? ' · Союзник' : ' · Вольный')
                    : a.trader
                      ? 'Боцман · Торговец'
                      : a.name + (a.isMale ? ' · Мирный' : ' · Мирная')
                  : a.y < -0.2
                    ? 'Бандит'
                    : a.gun
                      ? 'Бандит · Стрелок'
                      : 'Бандит · Топор';
        const show = focus || close || attacking || aid;
        const style =
          'id-tag ' +
          (aid ? 'aid' : friendly ? 'civil' : 'enemy') +
          (attacking ? ' urgent' : '') +
          (show ? ' detail' : '');
        if (el.className !== style) el.className = style;
        if (title.textContent !== label) title.textContent = label;
        const half = show ? 19 + label.length * 3.9 : 7;
        const x = Math.round((0.5 + pos.x * 0.5) * innerWidth);
        const y = Math.round((0.5 - pos.y * 0.5) * innerHeight) - 6;
        if (!show && avoidHero && Math.abs(pos.x - hero.x) < 0.2 / cam.aspect && pos.y < hero.y + 0.06) {
          el.hidden = true;
          continue;
        }
        visible.push({ el, half, x: Math.max(half + 6, Math.min(innerWidth - half - 6, x)), y, range });
      }
      // Reserve the nearest person's face and name first. Raise distant labels
      // that cross them without forcing a synchronous DOM layout every frame.
      visible.sort((a, b) => a.range - b.range);
      for (let i = 0; i < visible.length; i++) {
        const tag = visible[i];
        let y = Math.max(116, tag.y);
        for (let j = 0; j < i; j++) {
          const near = visible[j];
          if (near.el.hidden || Math.abs(tag.x - near.x) > near.half + tag.half + 4) continue;
          if (y > near.bottom - 29 && y < near.y + 88) y = near.bottom - 29;
        }
        tag.bottom = y;
        tag.el.hidden = y < 92;
        tag.el.style.transform = 'translate3d(' + tag.x + 'px,' + y + 'px,0) translate(-50%,-100%)';
      }
    },
  };
}
