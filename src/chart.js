import { sites, opened, goal } from './route.js';
export function chart(b, rects, done, path = []) {
  const body = rects
    .filter((o) => Math.abs(o.x) < 121 && Math.abs(o.z) < 121 && !(o.gate && opened(b)))
    .map(
      (o) =>
        '<rect x="' +
        (o.x - o.w / 2) +
        '" y="' +
        (o.z - o.d / 2) +
        '" width="' +
        o.w +
        '" height="' +
        o.d +
        '" fill="' +
        (o.gate ? '#fa7951' : '#57767a') +
        '"/>',
    )
    .join('');
  const route = path.length
    ? '<polyline fill="none" stroke="#ffbd6d" stroke-width="1.1" stroke-dasharray="3 1.4" points="' +
      [b, ...path].map((p) => p.x + ',' + p.z).join(' ') +
      '"/>'
    : '';
  const labels = sites
    .map((s, i) => {
      const text = i < 3 ? ['Дом 47', 'Депо', 'АТС'][i] : b.mail[i - 3] ? 'Взято' : 'Буй ' + (i - 2);
      let c = i === goal(b) && !done ? '#ffc17b' : i > 2 ? '#82d7db' : '#fff6e2';
      return (
        '<g transform="translate(' +
        s.x +
        ' ' +
        s.z +
        ')" fill="' +
        c +
        '"><circle r="3" stroke="#042230"/><text y="10.5" font-size="7" text-anchor="middle" stroke="#0b3038" stroke-width="1.8" paint-order="stroke">' +
        text +
        '</text></g>'
      );
    })
    .join('');
  return `<svg viewBox="-126 -126 252 252" role="img" aria-label="Карта района" style="width:100%;height:min(48vh,430px);display:block;margin:0 auto 18px">
 <defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M0 20V0H20" stroke="#41656a" stroke-width=".5" fill="none"/></pattern></defs>
 <rect x="-119" y="-119" width="238" height="238" fill="url(#grid)" stroke="#638589"/>
 ${body}${route}${labels}<text x="0" y="-108" fill="#fff6e2" text-anchor="middle" font-size="6">С</text>
 <path d="M0 -7 L4 5 L0 3 L-4 5 Z" fill="#ffa245" stroke="#fff" transform="translate(${b.x} ${b.z}) rotate(${(b.yaw * 180) / Math.PI})"/>
 </svg>`;
}
