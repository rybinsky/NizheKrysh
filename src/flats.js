import * as T from 'three';
import { photo, surface } from './textures.js';
import { canvas } from './model.js';
import { breeze } from './weather.js';

// The same address identifies a building from the canal and from inside.
// Keep this order aligned with plots. The last three lines are written by
// people who used the premises before or during the flood.
const addresses = [
  ['ДЕТСКАЯ', 0x486252, 'ПАПА, МЫ УШЛИ', 'Мама взяла билеты.', 'Мой поезд оставь тут.', 'Я за ним вернусь.'],
  ['АПТЕКА', 0x226965, 'ДЕЖУРСТВО', 'Вода в баке мутная.', 'Кипятить обязательно.', 'Лида ушла на вызов.'],
  ['МАЯЧНЫЙ', 0x244858, 'ВЫХОД В МОРЕ', 'Белый огонь погас.', 'Буксир ждёт сигнала.', 'Без него не пройдёт.'],
  ['МАСТЕРСКАЯ', 0x822d19, 'ЯКОВУ', 'Батарея на столе.', 'Отнеси её к мачте.', 'Нужен канал 16.'],
  [
    'ПАНОРАМА',
    0x664741,
    'ПОСЛЕДНИЙ СНИМОК',
    'Вчера с балкона',
    'ещё видели ступени.',
    'Сегодня только воду.',
  ],
  ['ПАРОВОЗНАЯ', 0x703c2c, 'ПАССАЖИРЫ', 'Поезд ушёл пустым.', 'Людей забрали лодки.', 'Нашли всех семерых.'],
  ['ЛАЗАРЕТ', 0x376961, 'ПРИЁМ ОКОНЧЕН', 'Детей перевезли', 'на Нижний рынок.', 'Ищите у причала.'],
  ['ШКИПЕРСКИЙ', 0x264150, 'БОРТОВОЙ ЖУРНАЛ', 'Подняли пустую сеть.', 'На буйке вырезано', 'имя «Вера».'],
  [
    'РАДИОУЗЕЛ',
    0x83542e,
    'СЕАНСЫ СВЯЗИ',
    '06∶15   Только шум.',
    '13∶20   Шёпот в эфире.',
    '19∶40   Слышно SOS.',
  ],
  ['ФОТОАТЕЛЬЕ', 0x483342, 'ПЛЁНКИ ВЫСОХЛИ', 'Лица почти смыло.', 'На всех кадрах', 'остались только горы.'],
  ['ШКОЛА', 0x4f5f42, 'ЗАДАНИЕ НА ДОМ', 'Нарисовать улицу', 'до большой воды.', 'Мы покажем малышам.'],
  ['САНЧАСТЬ', 0x394e39, 'СМЕНА 03', 'Бинты сушим наверху.', 'Не закрывайте люк.', 'Нас осталось двое.'],
  ['ЛОЦМАНСКИЙ', 0x295766, 'НОЧНАЯ ВАХТА', 'В тумане держись', 'ближе к огням верфи.', 'К югу села баржа.'],
  ['СВЯЗНОЙ', 0x705635, 'ДЛЯ СВЯЗИСТОВ', 'Утром меняем кабель.', 'Зачистил контакты.', 'Рация снова ловит.'],
  ['СЕВЕРНЫЙ', 0x345266, 'ВЫСОКАЯ ВОДА', 'Ветер с перевала.', 'Лёд сошёл с озера.', 'Река несёт брёвна.'],
  ['У ГАВАНИ', 0x884831, 'МИШЕ', 'Из окна видно шоссе.', 'Если услышишь мотор,', 'помаши им фонарём.'],
];
const boardHouses = [0, 1, 2, 6, 8, 9, 10, 15];

// One architectural module is shared by the collision model, glass and mesh.
// The origin of a level is the surface on which the player stands.
const STOREY = 3.2,
  SILL = 0.76,
  LIGHT = 2.04,
  DEPTH = 0.3;
const corners = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const frameX = [
  [52, 166],
  [215, 320],
  [361, 470],
  [514, 614],
  [656, 761],
  [814, 918],
  [964, 1069],
  [1111, 1226],
];
const frameY = [
  [74, 215],
  [302, 443],
  [526, 665],
  [749, 882],
];

function wallBatch(root, material) {
  const pos = [],
    rgb = [],
    uv = [],
    indices = [];
  material.vertexColors = true;
  function add(x, y, z, nx, nz, width, opening, offset, tint, col, row, inside = false) {
    // Keep pipes, slab seams and plaster aligned on both sides of each
    // opening. Triangulating a trapezoid here would kink the photograph.
    const start = pos.length / 3;
    const [left, right] = frameX[col],
      [top, bottom] = frameY[row];
    const texX = [
      col ? (frameX[col - 1][1] + left) * 0.5 : 0,
      left - 1,
      right + 1,
      col === 7 ? 1254 : (frameX[col + 1][0] + right) * 0.5,
    ];
    const texY = [
      row === 3 ? 931 : (frameY[row + 1][0] + bottom) * 0.5,
      bottom + 1,
      top - 1,
      row ? (frameY[row - 1][1] + top) * 0.5 : 0,
    ];
    const u = [-width * 0.5, -opening * 0.5, opening * 0.5, width * 0.5];
    const v = [0, SILL, SILL + LIGHT, STOREY];
    const color = new T.Color(tint);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 4; i++) {
        pos.push(x + u[i] * nz + offset * nx, y + v[j], z - u[i] * nx + offset * nz);
        if (inside) uv.push(0.5 + u[i] / width, v[j] / STOREY);
        else uv.push(texX[i] / 1254, 1 - texY[j] / 1254);
        const shade = j === 0 ? 0.69 : j === 3 ? 0.73 : i === 0 || i === 3 ? 1 : inside ? 0.92 : 0.86;
        rgb.push(color.r * shade, color.g * shade, color.b * shade);
        if (i === 3 || j === 3 || (i === 1 && j === 1)) continue;
        const a = start + j * 4 + i;
        if (inside) indices.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
        else indices.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      }
  }
  function finish() {
    if (!indices.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const object = new T.Mesh(g, material);
    object.castShadow = object.receiveShadow = true;
    root.add(object);
  }
  return { add, finish };
}

// Slim rails, cable clamps and secondary frames project to about a pixel
// offshore. Pack the immutable per-building runs after the permanent shells
// in each existing instance buffer. Only crossing a district boundary uploads
// data. The glass, walls, collision tests and door indices are independent.
function districtBuffer(mesh, parts, updates) {
  const first = parts.findIndex((part) => part[2]);
  if (first < 0) return;
  mesh.computeBoundingSphere(); // Must enclose even the temporarily inactive houses.
  const runs = [];
  for (let start = first, end; start < parts.length; start = end) {
    const plot = parts[start][2];
    end = start + 1;
    while (end < parts.length && parts[end][2] === plot) end++;
    runs.push({
      plot,
      matrix: mesh.instanceMatrix.array.slice(start * 16, end * 16),
      color: mesh.instanceColor.array.slice(start * 3, end * 3),
      count: end - start,
    });
  }
  updates.push(() => {
    let next = first;
    for (const run of runs) {
      if (!run.plot.active) continue;
      mesh.instanceMatrix.array.set(run.matrix, next * 16);
      mesh.instanceColor.array.set(run.color, next * 3);
      next += run.count;
    }
    mesh.count = next;
    mesh.visible = next !== 0;
    if (next === first) return;
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(first * attribute.itemSize, (next - first) * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  });
}

// One draw call per material/shape. Avoid allocating a scene node per board,
// radiator fin, book or rung. The detailed interior batches are local to a plot.
function fittings(parent, updates) {
  let plot;
  const stock = new Map(),
    dummy = new T.Object3D();
  const cube = new T.BoxGeometry(),
    pipe = new T.CylinderGeometry(1, 1, 1, 8);
  function part(mat, x, y, z, w, h, d, paint = 0xffffff, angle = 0, round = false, bank = 0) {
    const shape = round ? pipe : cube;
    const key = mat.id * 2 + Number(round);
    if (!stock.has(key)) stock.set(key, { shape, mat, parts: [] });
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, angle, bank);
    dummy.updateMatrix();
    const thin = Math.max(Math.min(w, h), Math.min(h, d), Math.min(w, d)) < 0.163;
    const local = thin && !mat.isMeshBasicMaterial && Math.max(w, h, d) < 4;
    stock.get(key).parts.push([dummy.matrix.clone(), new T.Color(paint), local ? plot : null]);
  }
  function finish(shadow = true) {
    for (const { shape, mat, parts } of stock.values()) {
      if (updates) parts.sort((a, b) => Number(!!a[2]) - Number(!!b[2]));
      const objects = new T.InstancedMesh(shape, mat, parts.length);
      parts.forEach(([m, c], i) => {
        objects.setMatrixAt(i, m);
        objects.setColorAt(i, c);
      });
      objects.castShadow = shadow && !mat.isMeshBasicMaterial;
      objects.receiveShadow = true;
      if (updates) districtBuffer(objects, parts, updates);
      parent.add(objects);
    }
    stock.clear();
  }
  return {
    part,
    finish,
    setPlot(entry) {
      plot = entry;
    },
  };
}

function glazing(root, windows) {
  // Enamel muntins and edge grime are part of each removable pane.
  const glass = new T.MeshStandardMaterial({
    color: 0x96b2b9,
    transparent: true,
    opacity: 0.49,
    side: T.DoubleSide,
    depthWrite: false,
    roughness: 0.19,
    metalness: 0.26,
    envMapIntensity: 1.42,
    map: photo('surfaces', 1),
  });
  glass.forceSinglePass = true;
  glass.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float inhabited, baySeed;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      inhabited=step(1.1,instanceColor.r);
      baySeed=fract(dot(instanceMatrix[3].xyz,vec3(.713,.356,.459)));
    `,
      );
    shader.fragmentShader = 'varying float inhabited, baySeed;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec2 glassUv=vMapUv;
      float edge=min(min(glassUv.x,1.-glassUv.x),min(glassUv.y,1.-glassUv.y));
      glassUv.x=mix(glassUv.x,1.-glassUv.x,step(.5,baySeed));
      float mullion=.344+.142*baySeed;
      float strip=min(abs(glassUv.x-mullion),max(abs(glassUv.y-.728),glassUv.x-mullion));
      if(baySeed>.59)strip=min(strip,abs(glassUv.y-.716));
      if(baySeed<.24)strip=min(strip,abs(glassUv.x-.722));
      float line=1.-smoothstep(.012,.018,strip);
      float dirt=1.-smoothstep(.0,.082,edge);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.433,.356,.265),line);
      diffuseColor.rgb*=.79+.22*smoothstep(.0,.024,abs(strip-.014));
      diffuseColor.a=mix(diffuseColor.a,1.,max(line,dirt*.71));
      // A small lamp behind a folded curtain, with a darker shadow near
      // the jambs. From the inside the glass stays clear enough to see out.
      vec2 lampUv=glassUv-vec2(.27+baySeed*.5,.26+.34*fract(baySeed*7.));
      float screen=1.-smoothstep(.03,.58,length(lampUv*vec2(1.06,.92)));
      float folds=.71+.22*sin(52.*glassUv.x+baySeed*27.+sin(glassUv.y*4.))+.06*sin(180.*glassUv.x);
      float mask=smoothstep(.012,.18,edge)*smoothstep(.013,.058,strip);
      float shade=1.-.66*smoothstep(.61,.735,glassUv.y+baySeed*.17);
      float intensity=(.14+.91*fract(baySeed*21.))*folds*mask*shade;
      float frost=smoothstep(.65,.99,glassUv.y)+.6*dirt;
      float blind=step(.77,baySeed)*(1.-smoothstep(.035,.074,abs(fract(glassUv.y*20.)-.5)));
      diffuseColor.a=mix(diffuseColor.a,.91,max(blind,min(frost*.46,.68)));
      diffuseColor.rgb*=mix(vec3(.43,.54,.65),vec3(1.),smoothstep(.0,.35,glassUv.y));
      diffuseColor.rgb*=.85+baySeed*.34;
      intensity*=1.-blind*.86;

      totalEmissiveRadiance+=inhabited*(gl_FrontFacing?1.:.023)*intensity*(.104+screen*1.75)*vec3(1.24,.419,.076);
    `,
    );
  };
  const panes = new T.InstancedMesh(new T.PlaneGeometry(), glass, windows.length);
  const matrix = new T.Matrix4();
  const dummy = new T.Object3D();
  windows.forEach((a, i) => {
    dummy.position.set(a.x, a.y, a.z);
    dummy.rotation.y = Math.atan2(a.nx, a.nz);
    dummy.scale.set(a.w, a.h, 1);
    dummy.updateMatrix();
    panes.setMatrixAt(i, dummy.matrix);
    panes.setColorAt(
      i,
      a.occupied
        ? new T.Color(1.18, 0.81, 0.56)
        : new T.Color([0x82a0ad, 0xbeb39d, 0x7f9998, 0xb9cbcd, 0xbbccd2][i % 5]),
    );
  });
  panes.renderOrder = 1;
  root.add(panes);
  const shape = new T.BufferGeometry();
  shape.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.44, -0.57, 0, 0.55, -0.29, 0, -0.17, 0.68, 0], 3),
  );
  shape.computeVertexNormals();
  const shards = new T.InstancedMesh(
    shape,
    new T.MeshStandardMaterial({
      color: 0xafdce6,
      side: T.DoubleSide,
      metalness: 0.54,
      roughness: 0.15,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 0.71,
      depthWrite: false,
      emissive: 0x193333,
    }),
    112,
  );
  shards.material.forceSinglePass = true;
  shards.frustumCulled = false;
  shards.count = 0;
  root.add(shards);
  const live = [];
  function breakPane(pane) {
    if (!pane || pane.broken || windows[pane.index] !== pane) return false;
    pane.broken = true;
    panes.setMatrixAt(pane.index, matrix.makeScale(0, 0, 0));
    panes.instanceMatrix.needsUpdate = true;
    if (live.length > 80) live.splice(0, live.length - 80);
    for (let i = 0; i < 32; i++) {
      const u = (Math.random() - 0.5) * pane.w,
        v = (Math.random() - 0.5) * pane.h;
      live.push({
        x: pane.x + pane.nz * u,
        y: pane.y + v,
        z: pane.z - pane.nx * u,
        vx: (Math.random() - 0.5) * 3.5,
        vy: Math.random() * 2,
        vz: (Math.random() - 0.5) * 3.5,
        spin: Math.random() * 13,
        size: 0.04 + Math.random() * 0.18,
        age: 0,
        floor: pane.floor,
      });
    }
    return true;
  }
  function tick(dt) {
    if (!live.length && !shards.count) return;
    for (let i = live.length - 1; i >= 0; i--) {
      const q = live[i];
      q.age += dt;
      q.vy -= 9.81 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.y < q.floor || q.age > 1.1) {
        live[i] = live[live.length - 1];
        live.pop();
      }
    }
    live.forEach((q, i) => {
      dummy.position.set(q.x, q.y, q.z);
      dummy.rotation.set(q.spin * q.age, i + q.age * 10, q.age * 6);
      dummy.scale.set(q.size * 0.66, q.size, 1);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    });
    shards.count = live.length;
    shards.instanceMatrix.needsUpdate = true;
  }
  return { breakPane, tick };
}

// Pleats are shared geometry on the inner side of the frame. The middle
// of the window remains free. Cloth sways more once the glass is gone.
function curtains(root, windows, laundry) {
  const shape = new T.PlaneGeometry(1, 1, 14, 2),
    pos = shape.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getY(i);
    pos.setXYZ(
      i,
      u * (1 - 0.168 * Math.cos(3.3 * v)),
      v + 0.009 * Math.sin(13 * u),
      0.049 * Math.sin(u * 21 + v * 0.45),
    );
  }
  shape.computeVertexNormals();
  const cloth = surface(0, 0xffffff, 0.93, 0, 0.009, 'interior');
  cloth.side = T.DoubleSide;
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { clothTime: breeze.time, airFlow: breeze.gust, rainLoad: breeze.squall });
    shader.vertexShader =
      'uniform float clothTime,airFlow,rainLoad;attribute float gap; varying float hem;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=dot(instanceMatrix[3].xyz,vec3(.373,.312,.561))+clothTime*2.1;
      float puff=(.5-position.y)*(.14+.08*sin(phase+position.y*3.));
      hem = 0.;
      if(gap < 0.) {
        // Laundry hangs outside the rail. Keep the top edge pinned as
        // gusts pull out the free hem. A flat wet sheet moves less.
        float reach = 1. - uv.y;
        float swing = .16 + .083*sin(phase + position.x*2.) + .032*cos(phase*1.7 + 5.*reach);
        float arc = reach * reach * (.038 + swing * airFlow * (.65-.28*rainLoad));
        transformed.z += arc;
        transformed.y += arc * arc * .71;
        transformed.x += .17 * arc * sin(phase);
        hem = 1.;
      } else transformed.z-=puff*(.031+gap*airFlow*.5);
    `,
      );
    shader.fragmentShader =
      'varying float hem;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
       #include <map_fragment>
       float border = (1. - smoothstep(.008,.015,abs(vMapUv.y-.085))) + (1.-smoothstep(.009,.026,abs(vMapUv.y-.143)));
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.61,.53,.398), hem*border*.76);
       `,
      );
  };
  const pairs = windows.filter((a) => a.occupied || a.index % 5 === 1 || a.index % 5 === 3);
  const fabric = new T.InstancedMesh(shape, cloth, pairs.length * 2 + laundry.length);
  const gap = new T.InstancedBufferAttribute(new Float32Array(fabric.count), 1);
  shape.setAttribute('gap', gap);
  const ref = new Map(),
    dummy = new T.Object3D();
  for (const [i, a] of pairs.entries()) {
    ref.set(a, i * 2);
    const color = new T.Color([0xf9dbab, 0xa1b3c0, 0xb67b58, 0x9b635f, 0xceaa85][(a.building + a.level) % 5]);
    for (let k = 0; k < 2; k++) {
      const width = 0.31 + (0.156 * ((i * 31 + k * 7) % 13)) / 13;
      const side = (k * 2 - 1) * (a.w * 0.5 - 0.025);
      const length = 2.18 + (i % 3) * 0.26 + 0.027 * k;
      dummy.position.set(
        a.x + side * a.nz - a.nx * 0.287,
        a.floor + 2.88 - length * 0.5,
        a.z - side * a.nx - a.nz * 0.287,
      );
      dummy.scale.set(width, length, 1);
      dummy.rotation.y = Math.atan2(a.nx, a.nz);
      dummy.updateMatrix();
      fabric.setMatrixAt(i * 2 + k, dummy.matrix);
      fabric.setColorAt(i * 2 + k, color);
    }
  }
  for (const [n, piece] of laundry.entries()) {
    const index = pairs.length * 2 + n;
    dummy.position.set(piece.x, piece.y, piece.z);
    dummy.scale.set(piece.width, piece.length, 1);
    dummy.rotation.y = Math.atan2(piece.nx, piece.nz);
    dummy.updateMatrix();
    fabric.setMatrixAt(index, dummy.matrix);
    fabric.setColorAt(index, new T.Color(piece.color));
    gap.setX(index, -1);
  }
  fabric.receiveShadow = true;
  root.add(fabric);
  return (pane) => {
    const i = ref.get(pane);
    if (i === undefined) return;
    gap.setX(i, 1);
    gap.setX(i + 1, 1);
    gap.needsUpdate = true;
  };
}

// A survivor's pencil chart, plotted from the same positions as the
// outer district map so a route discovered indoors has recognizable landmarks.
function salvagedChart(plots) {
  if (!globalThis.document?.createElement) return new T.MeshStandardMaterial();
  const map = canvas(584, 412, (ctx, w, h) => {
    ctx.fillStyle = '#bcb48e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#677c6f45';
    for (let i = 0; i < w; i += 20) ctx.fillRect(i, 0, 1, h);
    for (let i = 0; i < h; i += 20) ctx.fillRect(0, i, w, 1);
    ctx.fillStyle = '#464d3a';
    ctx.font = 'bold 20px Georgia';
    ctx.fillText('КАСКАД    /    СХЕМА ГЛУБИН', 24, 31);
    ctx.translate(w * 0.5, h * 0.58);
    for (const a of plots) {
      ctx.strokeStyle = '#605039';
      ctx.beginPath();
      ctx.ellipse(a.x * 2.39, a.z * 1.75, a.w * 1.98, a.d * 1.47, a.x * 0.03, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect((a.x - a.w * 0.5) * 2.39, (a.z - a.d * 0.5) * 1.75, a.w * 2.39, a.d * 1.75);
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#9d3523';
    ctx.setLineDash([16, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 96);
    ctx.lineTo(-89, 32);
    ctx.lineTo(-86, -9);
    ctx.lineTo(-21, -28);
    ctx.lineTo(82, -113);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(-86, -9, 33, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'italic 19px Georgia';
    ctx.fillStyle = '#993121';
    ctx.fillText('Верфь', -111, -45);
    ctx.fillText('Маяк', 80, -125);
  });
  return new T.MeshStandardMaterial({ map, roughness: 0.94 });
}
export function flats(scene, plots) {
  const blocks = [],
    solids = [],
    windows = [],
    ladders = [],
    loot = [],
    lod = [],
    doors = [],
    residents = [],
    laundry = [];
  const root = new T.Group();
  root.name = 'Жилые дома';
  scene.add(root);
  const steel = surface(2, 0xffffff, 0.61, 0.42),
    paint = surface(1, 0xffffff, 0.78, 0.08),
    timber = surface(3, 0xffffff, 0.69, 0.02),
    oak = surface(3, 0xffffff, 0.68, 0, 0.028, 'interior'),
    books = surface(2, 0xffffff, 0.71, 0, 0.009, 'interior'),
    portrait = surface(1, 0xffffff, 0.77, 0, 0.005, 'interior'),
    paper = surface(0, 0xffffff, 0.9, 0, 0.033, 'interior');
  const chart = salvagedChart(plots),
    scenery = new T.MeshStandardMaterial({ map: photo('horizon'), roughness: 0.68 });
  const lit = new T.MeshBasicMaterial({ color: 0xffcd80 });
  const outer = surface(-1, 0xffffff, 0.91, 0, 0.052, 'facade');
  outer.onBeforeCompile = (shader) => {
    shader.uniforms.stucco = { value: photo('surfaces', 1) };
    shader.uniforms.wallRain = breeze.squall;
    shader.vertexShader =
      'varying vec3 slabPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     slabPos=position;
    `,
      );
    shader.fragmentShader =
      'uniform sampler2D stucco;uniform float wallRain;varying vec3 slabPos;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     float run=slabPos.x+slabPos.z;
     vec2 meter=vec2(run,slabPos.y);
     vec3 pitting=texture2D(stucco,abs(fract(meter*vec2(.43,.32))-.5)*1.97).rgb;
     vec3 stainMap=texture2D(stucco,abs(fract(meter*vec2(.14,.053)+.1)-.5)*1.97).rgb;
     float stain=sin(run*7.5+sin(slabPos.y*.5))*.23+sin(run*17.+sin(run*5.))*.09+.12*pitting.g;
     diffuseColor.rgb*=mix(vec3(.48),vec3(1.16),smoothstep(.036,.74,pitting.rgb));
     diffuseColor.rgb*=mix(vec3(.68),vec3(1.12),smoothstep(.06,.59,stainMap.rgb));
     diffuseColor.rgb*=1.-.42*(1.-smoothstep(.002,.079,abs(slabPos.y-1.63-.05*stain)));

     float algae=1.-smoothstep(.45,1.51+stain,slabPos.y);
     float rust=smoothstep(.098,.29,stain)*(.4+.25*sin(run+slabPos.y*.5));
     diffuseColor.rgb*=mix(vec3(1.),vec3(.63,.362,.182),rust);
     diffuseColor.rgb*=mix(vec3(1.),vec3(.209,.316,.235),algae);
     float tide = smoothstep(.002,.15,abs(slabPos.y - 2.076 - .044*stainMap.g - .029*stain));
     float splash = 1.-smoothstep(.35,2.045+.12*stain,slabPos.y);
     float damp = clamp(splash*.67 + wallRain*(.93 - stainMap.g*.63),0.,1.);
     diffuseColor.rgb *= mix(vec3(.61,.67,.6),vec3(1.),tide);
     diffuseColor.rgb *= 1.-damp*.34;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.34,damp);
      `,
        );
  };
  const outside = wallBatch(root, outer);
  const rust = surface(0, 0x96604b, 0.78, 0.19, 0.026);
  const roofPanel = surface(2, 0x938e81, 0.64, 0.38, 0.031);
  const siding = surface(1, 0xcdd1c8, 0.81, 0.07, 0.023);
  const deck = surface(3, 0xe5d9ba, 0.82, 0.025, 0.019, 'interior');
  deck.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 floorPt; varying float board;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       floorPt=(instanceMatrix*vec4(position,1.)).xyz;
       board=fract(dot(instanceMatrix[3].xz,vec2(.573,.187)));
    `,
      );
    shader.fragmentShader =
      'varying vec3 floorPt; varying float board;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
       #include <map_fragment>
       vec2 plankUv=abs(fract(floorPt.xz*vec2(.21,.34)+board)-.5)*1.97;
       vec3 grain=texture2D(map,plankUv).rgb;
       diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb*grain*1.23,.86);
       float seam=min(vMapUv.y,1.-vMapUv.y);
       diffuseColor.rgb*=.65+.35*smoothstep(.003,.039,seam);
    `,
      );
  };
  // Address plates are packed into a single canvas and draw call.
  const numberAtlas = globalThis.document?.createElement
    ? canvas(2048, 1024, (g, w, h) => {
        g.fillStyle = '#193a42';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 16; i++) {
          const x = (i % 4) * 256,
            y = Math.floor(i / 4) * 128;
          const [name, colour, title, ...lines] = addresses[i];
          const enamel = '#' + colour.toString(16).padStart(6, '0');
          g.fillStyle = enamel;
          g.fillRect(x, y, 256, 128);
          g.lineWidth = 4;
          g.strokeStyle = '#d5ccb1';
          g.strokeRect(x + 9, y + 9, 238, 110);
          g.fillStyle = '#e5d9bb';
          g.font = 'bold 76px Arial';
          g.textAlign = 'center';
          g.fillText(String(i + 1), x + 128, y + 78);
          g.font = 'bold 24px Arial';
          g.fillText(name, x + 128, y + 108, 215);
          // A household message on a school slate, telegram slip or a
          // yellowing sheet of ruled paper. This shares the plate draw.
          const px = x + 1024,
            py = y * 2;
          const slate = i === 8 || i === 10 || i === 1 || i === 11;
          g.fillStyle = slate ? '#263835' : i === 3 ? '#e1b58a' : i % 3 ? '#e6d3ad' : '#b9c5b3';
          g.fillRect(px, py, 256, 256);
          g.fillStyle = slate ? '#b9b5a330' : '#5141383f';
          for (let j = 0; j < 5; j++) g.fillRect(px + 14, py + 62 + 36 * j, 227, 1.6);
          g.fillStyle = slate ? '#fbdd99' : '#792318';
          g.font = 'bold 24px Arial';
          g.fillText(title, px + 128, py + 49, 218);
          g.font = slate ? 'bold 19px Arial' : 'italic 22px Georgia';
          g.fillStyle = slate ? '#ebedd3' : '#1a2a33';
          lines.forEach((text, k) => g.fillText(text, px + 128, py + 94 + 36 * k, 221));
          g.font = 'bold 15px monospace';
          g.fillText('ДОМ  ' + String(i + 1).padStart(2, '0'), px + 191, py + 236);
          for (let j = 0; j < 620; j++) {
            g.fillStyle = j % 2 ? '#2c21131d' : '#e8ba7129';
            g.fillRect(px + ((71.27 * j) % 252), py + ((j * 39.49) % 253), 1 + (j % 4), 1 + (j % 3));
          }
          const k = boardHouses.indexOf(i);
          if (k >= 0) {
            const u = (k % 2) * 512,
              v = 640 + Math.floor(k / 2) * 96;
            g.fillStyle = enamel;
            g.fillRect(u, v, 512, 96);
            g.strokeRect(u + 7, v + 7, 498, 82);
            g.fillStyle = '#ebd9b4';
            g.font = 'bold 62px Arial';
            g.fillText(name, u + 256, v + 69, 464);
            for (let j = 0; j < 710; j++) {
              g.fillStyle = j % 3 ? '#2515107c' : '#eacd9a56';
              g.fillRect(u + ((j * 59.61) % 506), v + ((j * 41.7) % 93), 2 + (j % 5), 2);
            }
          }
          for (let j = 0; j < 520; j++) {
            g.fillStyle = j % 3 === 0 ? '#f4ddba38' : '#210e1070';
            g.fillRect(x + ((17 * j) % 256), y + ((j * j + 7 * j) % 128), 1 + (j % 3), 1 + ((j + 1) % 4));
          }
        }
        // Reuse the address atlas for the roof-mounted shipyard sign.
        g.fillStyle = '#6b2517';
        g.fillRect(0, 512, 1024, 128);
        g.lineWidth = 4;
        g.strokeStyle = '#dfb474';
        g.strokeRect(8, 520, 1008, 112);
        g.fillStyle = '#f8dbac';
        g.font = '900 89px Arial';
        g.fillText('М А С Т Е Р С К А Я    04', 512, 607, 972);
        for (let i = 0; i < 1870; i++) {
          g.fillStyle = i % 3 ? '#351109a7' : '#ffe5a055';
          g.fillRect((i * 119.89) % 1024, 512 + ((i * 59.916) % 128), 2 + (i % 6), 1 + (i % 3));
        }
      })
    : null;
  const signPos = [],
    signUV = [],
    signIx = [];
  function plate(x, y, z, nx, nz, width, height, px, py, w, h) {
    const j = signPos.length / 3;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      signPos.push(x + nz * (a - 0.5) * width, y + (b - 0.5) * height, z - nx * (a - 0.5) * width);
      signUV.push((px + 2 + a * (w - 4)) / 2048, 1 - (py + 2 + (1 - b) * (h - 4)) / 1024);
    }
    signIx.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  function sign(id, x, y, z, nx, nz) {
    if (id === 16) plate(x, y, z, nx, nz, 6.36, 0.814, 0, 512, 1024, 128);
    else plate(x, y, z, nx, nz, 0.856, 0.428, (id % 4) * 256, Math.floor(id / 4) * 128, 256, 128);
  }
  const lining = wallBatch(root, surface(0, 0xffffff, 0.89, 0, 0.034, 'interior'));
  const updates = [],
    batch = fittings(root, updates),
    part = batch.part;
  const solid = (x, z, w, d, bottom, top) => solids.push({ x, z, w, d, bottom, top });
  let seed = 73523;
  const roll = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (const [id, plot] of plots.entries()) {
    const { x, z, w, d, floors, base } = plot,
      roof = base + STOREY * floors;
    const occupied = (level) => (level + id * 3) % 4 === 0;
    const tint = [0xddccb5, 0xf4d7b4, 0xceb39b, 0xb7c4be, 0xc6c2a5, 0xe8ddcd][id % 6];
    const accent = addresses[id][1];
    const sash = new T.Color(accent).lerp(new T.Color(0xebddba), 0.32 + (id % 4) * 0.08);
    const detail = new T.Group();
    root.add(detail);
    const entry = { x, z, detail, active: true };
    lod.push(entry);
    batch.setPlot(entry);
    const near = fittings(detail),
      trim = near.part;
    blocks.push({ x, z, w, d });
    // Concrete footings descend below water even where the plot is on land.
    part(paint, x, (base - 1.6) * 0.5 - 0.014, z, w, base + 1.572, d, 0x615e51);
    solid(x, z, w, d, -1.6, base);
    part(steel, x, base - 0.12, z, w + 0.064, 0.22, d + 0.064, 0x789087);
    for (const [nx, nz] of corners) {
      const span = nx ? d : w,
        depth = nx ? w : d;
      const cx = x + nx * (depth - DEPTH) * 0.5,
        cz = z + nz * (depth - DEPTH) * 0.5;
      const bays = nx ? Math.max(2, Math.round(span / 5.76) * 2) : Math.max(1, Math.floor(span / 2.84));
      const bay = span / bays,
        opening = Math.min(1.9, Math.max(1.5, bay * 0.524));
      const face = (m, u, h, v, sx, sy, sz, c) =>
        part(m, cx + u * nz + v * nx, h, cz - u * nx + v * nz, nx ? sz : sx, sy, nx ? sx : sz, c);
      const wall = (u, length, low, high) =>
        solid(cx + u * nz, cz - u * nx, nx ? DEPTH : length, nx ? length : DEPTH, low, high);
      const station = id === 3;
      const shopfront = boardHouses.indexOf(id);
      const mainFace = id === 0 ? nx === 1 : id === 1 ? nx === -1 : id === 15 ? nz === -1 : nz === 1;
      if (shopfront >= 0 && mainFace) {
        // Character signs project from the parapet, never across a usable window.
        const h = roof + 0.62;
        for (const k of [-1, 1]) {
          face(steel, k * 1.53, roof + 0.411, 0.208, 0.085, 0.945, 0.209, 0x695746);
          face(steel, k * 1.53, roof + 0.228, 0.027, 0.183, 0.144, 0.443, 0x796e51);
        }
        face(steel, 0, h, 0.344, 4.02, 0.812, 0.128, 0x625648);
        plate(
          cx + nx * 0.416,
          h,
          cz + nz * 0.416,
          nx,
          nz,
          3.94,
          0.744,
          (shopfront % 2) * 512,
          640 + Math.floor(shopfront / 2) * 96,
          512,
          96,
        );
      }
      if (station && nz === 1) {
        for (let j of [-2.8, 0, 2.8]) {
          face(steel, j, roof + 0.65, 0.243, 0.089, 1.43, 0.139, 0x735348);
          face(steel, j, roof + 0.297, 0.138, 0.24, 0.141, 0.383, 0x918772);
        }
        face(steel, 0, roof + 0.919, 0.361, 6.47, 0.908, 0.112, 0x483a2a);
        sign(16, cx, roof + 0.919, cz + 0.423, nx, nz);
        for (let j of [-2.45, 0, 2.45]) {
          face(steel, j, roof + 1.383, 0.504, 0.346, 0.072, 0.381, 0x978170);
          face(lit, j, roof + 1.329, 0.634, 0.256, 0.033, 0.088, 0xfecc78);
        }
      }
      const profile = (id * 3 + nx + nz * 2 + 6) % 5;
      const variation = (i) => {
        const v = Math.sin(i * 427.33 + 87.35 * id + nx * 157.13 + nz * 88.72) * 6218.36;
        return v - Math.floor(v);
      };
      const lean = (m, u, h, v, width, height, depth, c, angle) => {
        part(
          m,
          cx + u * nz + v * nx,
          h,
          cz - u * nx + v * nz,
          width,
          height,
          depth,
          c,
          Math.atan2(nx, nz),
          false,
          angle,
        );
      };
      // Service junctions sit between openings, leaving the masonry envelope unchanged.
      const junction = bay - span * 0.5;
      if (nz === 1 || nx === 1) {
        face(steel, junction, base + 2.17, 0.201, 0.915, 0.492, 0.084, 0x79796e);
        sign(id, cx + junction * nz + 0.249 * nx, base + 2.17, cz - junction * nx + 0.249 * nz, nx, nz);
        face(steel, junction, base + 2.488, 0.281, 0.649, 0.041, 0.231, 0x686457);
        face(lit, junction, base + 2.45, 0.317, 0.483, 0.027, 0.045, 0xf3b361);
      }
      if (profile === 1 || station || profile === 4) {
        const tx = span * 0.5 - bay;
        for (const off of [-0.105, 0.083]) {
          face(steel, tx + off, (roof + base) * 0.5, 0.204, 0.054, roof - base, 0.056, 0x6f6b66);
          for (let f = 0; f < floors; f++)
            face(steel, tx + off, base + f * STOREY + 0.388, 0.212, 0.089, 0.115, 0.076, 0x8c6f54);
        }
        face(paint, tx, base + 1.22, 0.276, 0.447, 0.633, 0.212, 0x989781);
        face(steel, tx, base + 1.278, 0.384, 0.201, 0.124, 0.027, 0x655c4c);
        for (let q = 0; q < 5; q++)
          face(steel, tx, base + 1.037 + 0.025 * q, 0.389, 0.236, 0.014, 0.013, 0x574938);
      }
      const col0 = Math.floor(roll() * 8),
        row0 = Math.floor(roll() * 4);
      for (let level = 0; level < floors; level++) {
        const floor = base + level * STOREY;
        const sill = floor + SILL,
          center = sill + LIGHT * 0.5;
        wall(0, span, floor, sill);
        wall(0, span, sill + LIGHT, floor + STOREY);
        face(paint, 0, floor - 0.08, 0.15, span, 0.12, 0.11, level === 1 ? accent : 0xa29a8c);
        face(timber, 0, floor + 0.058, -0.16, span - 0.58, 0.122, 0.05, 0xc29d79);
        for (let j = 0; j <= bays; j++) {
          const halfGap = (bay - opening) / 2,
            edge = j === 0 || j === bays;
          const u = j * bay - span / 2 + (j === 0 ? halfGap / 2 : j === bays ? -halfGap / 2 : 0);
          wall(u, edge ? halfGap : 2 * halfGap, sill, sill + LIGHT);
        }
        for (let j = 0; j < bays; j++) {
          const u = (j + 0.5) * bay - span / 2;
          const px = cx + u * nz,
            pz = cz - u * nx;
          const col = (col0 + j) % 8,
            row = (row0 + 4 - (level % 4)) % 4;
          const tintInner = [0xf2dbc1, 0xe4e6d9, 0x86b9c6, 0xe3af88][(level + id) % 4];
          const age = variation(j + level * 31);
          const wallColor = new T.Color(tint).multiplyScalar(0.83 + 0.21 * age);
          if (profile === 2 && level === 0) wallColor.multiply(new T.Color(0xb6beb5));
          outside.add(px, floor, pz, nx, nz, bay, opening, 0.15, wallColor, col, row);
          if (level > 0 && variation(j + 14) > 0.52) {
            // Remnants of a narrow window-box balcony. Cap below the sill
            // keeps the complete opening and both vault landing points clear.
            const span = opening + 0.48;
            face(siding, u, sill - 0.604, 0.379, span, 0.115, 0.596, 0xc8bdab);
            face(steel, u, sill - 0.092, 0.614, span, 0.042, 0.046, 0xa68b6b);
            face(steel, u, sill - 0.474, 0.616, span, 0.034, 0.046, 0x8f765c);
            for (let q = 0; q <= 10; q++)
              face(steel, u + span * (q / 10 - 0.5), sill - 0.318, 0.614, 0.022, 0.513, 0.023, 0x867462);
            for (const k of [-1, 1])
              face(steel, u + k * span * 0.48, sill - 0.092, 0.396, 0.043, 0.046, 0.499, 0x9d896f);
            if (occupied(level) && age < 0.69) {
              for (let k = 0; k < 2; k++) {
                const lateral = u + (k ? 0.38 : -0.32);
                const width = k ? 0.44 : 0.75,
                  length = 0.53 + 0.41 * variation(239 + k + j);
                laundry.push({
                  x: cx + lateral * nz + 0.717 * nx,
                  y: sill - 0.076 - length * 0.5,
                  z: cz - lateral * nx + 0.717 * nz,
                  width,
                  length,
                  nx,
                  nz,
                  color: [0xb56039, 0xe4d9c5, 0x8fabad, 0x453f32, 0x83a298][(j + level + k + id) % 5],
                });
                for (const end of [-1, 1])
                  face(
                    timber,
                    lateral + end * width * 0.41,
                    sill - 0.064,
                    0.666,
                    0.032,
                    0.093,
                    0.128,
                    0xb9a96c,
                  );
              }
            }
            if (age > 0.59)
              face(
                profile === 3 ? rust : roofPanel,
                u,
                sill - 0.35,
                0.588,
                span * 0.986,
                0.351,
                0.026,
                0xcfc2ae,
              );
          }
          if ((profile === 0 || profile === 3 || station) && variation(j + level * 3 + 82) > 0.45) {
            const width = opening + 0.378;
            face(
              age > 0.55 ? rust : roofPanel,
              u,
              sill + LIGHT + 0.157,
              0.367,
              width,
              0.057,
              0.521,
              0xd2c8ae,
            );
            face(steel, u, sill + LIGHT + 0.109, 0.614, width, 0.069, 0.029, 0x948875);
            for (const k of [-1, 1])
              face(
                steel,
                u + k * (width / 2 - 0.104),
                sill + LIGHT + 0.105,
                0.402,
                0.053,
                0.101,
                0.462,
                0x787561,
              );
          }
          if (age > 0.764 && level > 0) {
            // Shutter leaves folded back onto the piers.
            const k = age > 0.86 ? 1 : -1;
            const sw = Math.min(0.422, (bay - opening) * 0.41);
            face(timber, u + k * (opening + sw) * 0.5, center, 0.213, sw, LIGHT + 0.036, 0.087, 0x92836d);
            for (let h of [-0.758, 0.758])
              face(steel, u + k * (opening + sw) * 0.5, center + h, 0.263, sw, 0.049, 0.026, 0x907b5e);
          }
          lining.add(px, floor, pz, nx, nz, bay, opening, -0.15, tintInner, col, row, true);
          windows.push({
            x: px,
            y: center,
            z: pz,
            nx,
            nz,
            w: opening,
            h: LIGHT,
            broken: false,
            index: windows.length,
            floor,
            occupied: occupied(level) && pz > z,
            building: id,
            level,
          });
          // Weathered curtain poles and old ribbed iron radiators.
          if ((occupied(level) && pz > z) || [1, 3].includes((windows.length - 1) % 5)) {
            face(steel, u, floor + 2.88, -0.265, opening + 0.51, 0.032, 0.034, 0xafa091);
          }
          if (j === 1 && (nz !== 0 || level % 2 === 0)) {
            const inner = (m, v, h, b, r, s, t, c) =>
              trim(m, px + v * nz - b * nx, floor + h, pz - v * nx - b * nz, nx ? t : r, s, nx ? r : t, c);
            inner(steel, 0, 0.378, 0.26, 1.12, 0.437, 0.107, 0x9f9780);
            for (let i = -6; i <= 6; i++)
              inner(paint, i * 0.088, 0.378, 0.309, 0.067, 0.496, 0.137, 0xded4b3);
            inner(paint, 0, 0.561, 0.336, 1.36, 0.042, 0.046, 0xb8ad93);
            inner(steel, 0.64, 0.296, 0.336, 0.036, 0.538, 0.045, 0x8c6b43);
            inner(paint, 0.642, 0.601, 0.338, 0.094, 0.058, 0.076, 0x8a3425);
          }
          for (const sign of [-1, 1]) {
            // Deep reveals, two inset frames and a projecting weather sill.
            face(paint, u + sign * (opening * 0.5 + 0.034), center, 0, 0.07, LIGHT + 0.122, 0.3, 0xa9a08e);
            face(paint, u, center + sign * (LIGHT * 0.5 + 0.029), 0, opening + 0.12, 0.06, 0.3, 0xa9a08e);
            face(paint, u + sign * (opening * 0.5 - 0.031), center, 0, 0.069, LIGHT, 0.098, sash);
            face(paint, u, center + sign * (LIGHT * 0.5 - 0.03), 0, opening, 0.07, 0.099, sash);
          }
          face(steel, u, sill - 0.032, 0.088, opening + 0.23, 0.065, 0.56, 0xc1c7bc);
          if (age < 0.135 && (level === 0 || variation(j + 14) <= 0.52)) {
            // Wall-mounted condenser below the window, outside the climbing path.
            face(paint, u + 0.18, sill - 0.355, 0.346, 0.81, 0.455, 0.374, 0xe0d4bd);
            face(steel, u + 0.08, sill - 0.354, 0.537, 0.5, 0.38, 0.02, 0x42403b);
            for (let k = -3; k <= 3; k++)
              face(paint, u + 0.08, sill - 0.354 + k * 0.046, 0.552, 0.525, 0.016, 0.026, 0xbab19f);
          }
        }
      }
      // Sagging old telephone lines, irregular anchorage and chipped parapets.
      if (profile !== 1)
        for (let f = 1; f < floors; f++) {
          if (variation(f + 117) < 0.36) continue;
          const n = 9,
            spanWire = span - 0.88;
          for (let j = 0; j < n; j++) {
            const pos = (j + 0.5) / n,
              a = spanWire / n;
            const low = base + f * STOREY + 0.267;
            const dip = 0.117 + 0.194 * variation(197 + f);
            const rise = ((-dip * Math.PI) / n) * Math.cos(Math.PI * pos);
            lean(
              steel,
              spanWire * (pos - 0.5),
              low - dip * Math.sin(Math.PI * pos),
              0.24,
              Math.hypot(a, rise) + 0.008,
              0.029,
              0.029,
              0x4c4940,
              Math.atan2(rise, a),
            );
          }
        }
      if (variation(641) > 0.54) {
        const first = -span * 0.5 + 0.21;
        const count = Math.ceil(span / 1.4);
        for (let j = 0; j <= count; j++)
          face(
            steel,
            first + (j * (span - 0.42)) / count,
            roof + 0.653,
            0.164,
            0.031,
            0.782,
            0.032,
            0x8b8377,
          );
        for (let h of [0.62, 0.981]) face(steel, 0, roof + h, 0.164, span - 0.42, 0.035, 0.037, 0x9b8d74);
      }
      // Vertical service riser with collar joints, rain flashing and roof coping.
      const u = -span / 2 + 0.33;
      part(
        steel,
        cx + u * nz + 0.244 * nx,
        (roof + base) * 0.5,
        cz - u * nx + 0.244 * nz,
        0.075,
        roof - base + 0.64,
        0.075,
        0xabb3ac,
        0,
        true,
      );
      for (let f = 0; f < floors; f++)
        part(
          steel,
          cx + u * nz + 0.244 * nx,
          base + 0.42 + f * STOREY,
          cz - u * nx + 0.244 * nz,
          0.097,
          0.16,
          0.097,
          0x795541,
          0,
          true,
        );
      face(steel, 0, roof - 0.079, 0.036, span + 0.25, 0.18, 0.57, 0xb3aba1);
      face(paint, 0, roof + 0.128, 0, span, 0.256, 0.26, 0xbcae90);
      face(steel, 0, roof + 0.27, 0, span + 0.04, 0.035, 0.32, 0x75746f);
      wall(0, span, roof, roof + 0.29);
    }
    const sx = Math.min(1.2, w * 0.13);
    for (let level = 0; level < floors; level++) {
      const y = base + level * STOREY,
        high = y + STOREY,
        side = (level + id) % 2 ? 1 : -1;
      // Five household types, with the beacon battery in a radio workshop.
      const theme = id === 3 && level === 0 ? 1 : (id * 7 + level * 3) % 5;
      const tx = x + sx * side,
        bx = x - sx * side;
      const floorW = w - DEPTH * 2,
        floorD = d - DEPTH * 2;
      if (level > 0) solid(x, z, w, d, y - 0.17, y);
      // The slab has a plaster underside. The deck above is laid in strips
      // with variable stain and narrow seams, avoiding room-sized stretched UVs.
      part(paint, x, high - 0.106, z, floorW, 0.128, floorD, 0xe7dbc9);
      const planks = Math.max(5, Math.ceil(floorD / 0.39));
      const thickness = floorD / planks;
      part(steel, x, y - 0.029, z, floorW, 0.047, floorD, 0x434136);
      for (let i = 0; i < planks; i++) {
        const cut = (roll() - 0.5) * floorW * 0.6;
        const vz = z + (i + 0.5) * thickness - floorD * 0.5;
        for (const k of [-1, 1]) {
          const len = floorW * 0.5 - k * cut;
          trim(
            deck,
            x + cut + k * len * 0.5,
            y + 0.001,
            vz,
            len - 0.006,
            0.008,
            thickness - 0.008,
            [0xc0ad93, 0xcdbda7, 0xa4896d, 0x8e8373, 0xc2b7a6][Math.floor(roll() * 5)],
          );
        }
      }
      // Central service wall. A continuous walkable loop runs along the windows.
      const doorX = x + w * 0.5 - 1.53,
        doorW = 1.16,
        doorH = 2.19,
        doorLeft = doorX - doorW * 0.5,
        doorRight = doorX + doorW * 0.5;
      const breadth = Math.min(4.7, w - 4.3);
      const wallpaper = new T.Color([0xd8bba3, 0xabced2, 0xcc8e65][(level + id) % 3]).lerp(
        new T.Color(accent),
        0.14 + (id % 4) * 0.082,
      );
      const panel = (a, b, lo, hi) => {
        if (b - a < 0.001) return;
        part(paper, (a + b) * 0.5, y + (lo + hi) * 0.5, z, b - a, hi - lo, 0.24, wallpaper);
        solid((a + b) * 0.5, z, b - a, 0.24, y + lo, y + hi);
        if (lo === 0) part(timber, (a + b) * 0.5, y + 0.057, z, b - a, 0.114, 0.311, 0xb89f75);
      };
      panel(x - w * 0.5 + DEPTH, x - breadth * 0.5, 0, 3.03);
      panel(x + breadth * 0.5, doorLeft, 0, 3.03);
      panel(doorRight, x + w * 0.5 - DEPTH, 0, 3.03);
      panel(doorLeft, doorRight, doorH, 3.03);
      for (const k of [-1, 1])
        part(timber, doorX + k * (doorW * 0.5 + 0.041), y + doorH * 0.5, z, 0.092, doorH, 0.291, 0xbd8b66);
      part(timber, doorX, y + doorH + 0.048, z, doorW + 0.178, 0.106, 0.291, 0xbd8b66);
      const door = {
        x: doorX,
        y,
        z,
        w: doorW,
        d: 0.115,
        bottom: y,
        top: y + doorH,
        open: false,
        locked: true,
        building: id,
        level,
        index: doors.length,
      };
      doors.push(door);
      solids.push(door);
      if (occupied(level)) {
        residents.push({ x: x - sx, y, z: z + 2.05, toX: x + sx, toZ: z + 2.05, building: id, level });
        part(lit, x, y + 2.65, z + 2.13, 0.172, 0.148, 0.172, 0xffd592, 0, true);
        part(steel, x, y + 2.735, z + 2.13, 0.301, 0.049, 0.301, 0x697773, 0, true);
        part(steel, x, y + 2.888, z + 2.13, 0.016, 0.292, 0.016, 0x59584d);
      }
      part(paper, x, y + 1.515, z, breadth, 3.03, 0.24, wallpaper);
      solid(x, z, breadth, 0.24, y, high - 0.17);
      for (const k of [-1, 1]) {
        trim(timber, x + k * (breadth * 0.5 - 0.016), y + 1.52, z, 0.055, 3.04, 0.275, 0x91674e);
        trim(paint, x, y + 1.136 + k * 0.06, z - 0.151, breadth, 0.046, 0.067, 0xd4c3af);
      }
      part(timber, x, y + 0.057, z, breadth, 0.114, 0.311, 0xb89f75);
      if (level === 0) {
        // The note sits on the common room side, away from the hatch,
        // the lock and the pickup radius of the table.
        const px = x - 2.972,
          py = y + 1.689;
        trim(timber, px, py, z + 0.146, 0.865, 0.944, 0.052, 0x906344);
        trim(paint, px, py, z + 0.181, 0.806, 0.898, 0.032, accent);
        plate(
          px,
          py,
          z + 0.205,
          0,
          1,
          0.739,
          0.831,
          1024 + (id % 4) * 256,
          Math.floor(id / 4) * 256,
          256,
          256,
        );
        for (const side of [-1, 1])
          trim(steel, px + side * 0.296, py + 0.374, z + 0.219, 0.043, 0.044, 0.022, 0x9d754c);
        const sy = y + 0.923;
        trim(timber, px, sy, z + 0.26, 0.98, 0.056, 0.274, 0xbc986d);
        for (const side of [-1, 1])
          trim(steel, px + side * 0.321, sy - 0.094, z + 0.191, 0.042, 0.174, 0.136, 0x99836b);
        if ([0, 5, 10, 15].includes(id)) {
          // Coloured pencils in an enamel mug, exercise books and a height chart.
          trim(paint, px - 0.249, sy + 0.108, z + 0.271, 0.086, 0.158, 0.086, accent, 0, true);
          for (let k = 0; k < 6; k++)
            trim(
              paint,
              px - 0.249 + (k - 2.5) * 0.019,
              sy + 0.19,
              z + 0.267 + 0.023 * Math.sin(k),
              0.011,
              0.19 + k * 0.016,
              0.011,
              [0xac4734, 0xd69a32, 0x498675][k % 3],
              0,
              false,
              (2.5 - k) * 0.098,
            );
          for (let k = 0; k < 4; k++)
            trim(
              paint,
              px + 0.12,
              sy + 0.043 + k * 0.031,
              z + 0.269,
              0.33,
              0.031,
              0.199,
              k % 2 ? 0xc6985e : 0x859995,
              0.05 * k,
            );
          trim(timber, px - 0.551, y + 1.037, z + 0.151, 0.127, 1.846, 0.056, 0xd7b97f);
          for (let k = 0; k < 17; k++)
            trim(
              paint,
              px - 0.55,
              y + 0.2 + 0.1 * k,
              z + 0.184,
              k % 5 ? 0.037 : 0.089,
              0.009,
              0.009,
              0x433730,
            );
        } else if ([1, 6, 11].includes(id)) {
          // Rolls of gauze and an old tin steriliser.
          for (let k = 0; k < 4; k++)
            trim(
              paint,
              px - 0.354 + k * 0.119,
              sy + 0.095,
              z + 0.278,
              0.054,
              0.129,
              0.054,
              0xf0e6ce,
              0,
              true,
            );
          trim(steel, px + 0.244, sy + 0.126, z + 0.266, 0.296, 0.194, 0.206, 0xe1e7dc);
          trim(paint, px + 0.244, sy + 0.23, z + 0.266, 0.309, 0.029, 0.222, 0xe1d8bd);
          for (const k of [-1, 1])
            trim(steel, px + 0.244 + 0.113 * k, sy + 0.189, z + 0.379, 0.034, 0.081, 0.023, 0xa5764a);
        } else if ([3, 8, 13].includes(id)) {
          // Bakelite Morse key and a row of ceramic fuses.
          trim(timber, px - 0.173, sy + 0.059, z + 0.263, 0.406, 0.056, 0.188, 0x5e4536);
          for (const k of [-1, 1])
            trim(steel, px - 0.239 + k * 0.071, sy + 0.139, z + 0.269, 0.036, 0.101, 0.062, 0xac8650);
          trim(steel, px - 0.207, sy + 0.177, z + 0.262, 0.329, 0.023, 0.05, 0xbf9e5e, 0, false, 0.083);
          trim(paint, px - 0.076, sy + 0.209, z + 0.262, 0.05, 0.037, 0.05, 0x161c1a, 0, true);
          for (let k = 0; k < 3; k++)
            for (let j = 0; j < 3; j++)
              trim(
                paint,
                px + 0.12 + 0.116 * k,
                sy + 0.057 + j * 0.058,
                z + 0.287,
                0.049,
                0.056,
                0.049,
                j === 1 ? 0xf1e6bf : 0x997343,
                0,
                true,
              );
        } else {
          // A folding camera; two spare film tins sit on the shelf beside it.
          trim(steel, px - 0.102, sy + 0.162, z + 0.238, 0.464, 0.26, 0.132, 0x3e3934);
          trim(paint, px - 0.102, sy + 0.284, z + 0.237, 0.47, 0.051, 0.139, 0xbfb49a);
          for (let j = 0; j < 5; j++) {
            const d = 0.174 - j * 0.008;
            trim(
              steel,
              px - 0.151,
              sy + 0.15,
              z + 0.311 + j * 0.024,
              d,
              d,
              0.024,
              j % 2 ? 0x433e36 : 0x847357,
            );
          }
          trim(steel, px - 0.151, sy + 0.15, z + 0.423, 0.103, 0.103, 0.023, 0x152322);
          for (let k = 0; k < 2; k++)
            trim(
              paint,
              px + 0.229 + k * 0.134,
              sy + 0.103,
              z + 0.268,
              0.056,
              0.153,
              0.056,
              0xbda369,
              0,
              true,
            );
        }
      }
      // Offset ladder stations allow the two directions on a landing to have
      // separate interaction points. Closed trapdoors are traversed using E.
      const lx = x + sx * side,
        lz = z - 0.96;
      ladders.push({ x: lx, z: lz, low: y, high });
      part(steel, lx, high + 0.006, lz, 1.06, 0.012, 1.175, 0xbeb5aa);
      part(steel, lx, high - 0.179, lz, 1.06, 0.018, 1.175, 0xa09888);
      for (const k of [-1, 1]) {
        part(paint, lx + k * 0.392, y + 1.49, z - 0.372, 0.066, 2.98, 0.08, 0xe09e39);
        part(paint, lx + k * 0.473, high + 0.016, lz, 0.081, 0.011, 1.17, 0xf2ac42);
        for (let h of [0.26, 1.41, 2.79])
          trim(steel, lx + k * 0.392, y + h, z - 0.24, 0.084, 0.077, 0.284, 0xb9a494);
        trim(steel, lx + k * 0.31, high + 0.032, lz - 0.53, 0.12, 0.046, 0.072, 0x988271);
      }
      for (let j = 0; j < 10; j++)
        part(steel, lx, y + 0.212 + j * 0.291, z - 0.374, 0.754, 0.045, 0.046, 0xcecec8);
      // Shelf or sideboard, alternating between floors. The adjoining desk
      // is always within reach from the positive-Z side of the partition.
      const tall = theme === 0 || theme === 3;
      const shelfHeight = tall ? 1.95 : 1.18;
      part(timber, bx, y + shelfHeight * 0.5, z + 0.316, 1.54, shelfHeight, 0.38, 0xddbd9b);
      solid(bx, z + 0.354, 1.57, 0.47, y, y + shelfHeight + 0.03);
      if (tall) {
        trim(books, bx, y + shelfHeight * 0.5, z + 0.517, 1.47, shelfHeight - 0.09, 0.039, 0xffebc9);
        // Books of different heights and depths catch the grazing light.
        const binding = [0x733726, 0x373d33, 0x574639, 0x44555c, 0x82362a, 0x99734a, 0x61402b, 0xaf996e];
        for (let row = 0; row < 4; row++) {
          const bottom = y + 0.046 + row * 0.486;
          let u = -0.687;
          for (let n = 0; n < 28; n++) {
            const seed = (n * 13 + row * 17 + level + id) % 31;
            const width = 0.032 + (seed % 8) * 0.006;
            const h = 0.253 + (seed % 6) * 0.032;
            if (u + width > 0.687) break;
            const center = bx + u + width * 0.5;
            const depth = 0.042 + 0.004 * (seed % 9),
              face = z + 0.518 + depth;
            trim(
              paint,
              center,
              bottom + h * 0.5,
              z + 0.518 + depth * 0.5,
              width - 0.002,
              h,
              depth,
              binding[seed % 8],
            );
            if (seed % 4 !== 0) {
              trim(paint, center, bottom + h * 0.78, face + 0.001, width * 0.78, 0.006, 0.003, 0xc29864);
              trim(paint, center, bottom + 0.028, face + 0.001, width * 0.78, 0.004, 0.003, 0xb19164);
            }
            u += width + (seed % 13 === 0 ? 0.065 : 0);
          }
        }
        for (let j = 0; j <= 4; j++)
          trim(oak, bx, y + 0.022 + j * 0.486, z + 0.546, 1.56, 0.041, 0.136, 0xc4a278);
      } else {
        for (let j = 0; j < 3; j++)
          for (const k of [-1, 1]) {
            trim(oak, bx + k * 0.38, y + 0.195 + j * 0.379, z + 0.531, 0.732, 0.356, 0.051, 0xf3dab8);
            trim(paint, bx + k * 0.38, y + 0.225 + j * 0.379, z + 0.58, 0.195, 0.031, 0.054, 0xc09658);
          }
      }
      for (const k of [-1, 1])
        trim(timber, bx + k * 0.735, y + shelfHeight * 0.5, z + 0.513, 0.061, shelfHeight, 0.096, 0x987850);
      part(
        theme === 1 ? steel : theme === 2 ? paint : oak,
        tx,
        y + 0.774,
        z + 0.591,
        1.55,
        0.071,
        0.88,
        [0xeedac2, 0xada999, 0xb6cba8, 0xc68862, 0xa9a68a][theme],
      );
      solid(tx, z + 0.591, 1.55, 0.88, y, y + 0.81);
      for (const k of [-1, 1]) {
        if (theme === 1 || theme === 2) {
          for (const r of [-1, 1])
            trim(
              steel,
              tx + k * 0.672,
              y + 0.37,
              z + 0.591 + r * 0.315,
              0.031,
              0.741,
              0.031,
              0xc0c7ae,
              0,
              true,
            );
          trim(steel, tx + k * 0.672, y + 0.192, z + 0.591, 0.056, 0.062, 0.667, 0xa3afa9);
          trim(
            paint,
            tx + k * 0.672,
            y + 0.694,
            z + 0.591,
            0.059,
            0.091,
            0.763,
            theme === 1 ? 0xa46231 : 0x668d7c,
          );
        } else part(timber, tx + k * 0.684, y + 0.37, z + 0.591, 0.087, 0.742, 0.802, 0xb69579);
        trim(oak, tx + k * 0.424, y + 0.613, z + 0.965, 0.388, 0.198, 0.16, 0x956a45);
        trim(paint, tx + k * 0.424, y + 0.634, z + 1.059, 0.117, 0.025, 0.035, 0xd4af78);
      }
      loot.push({ x: tx, y: y + 0.81, z: z + 0.675, floor: y });
      // Personal effects survive on top of the cabinet. All small pieces use
      // the same near-field batches as the furniture and wallpaper.
      const sy = y + shelfHeight;
      function bottle(px, py, pz, scale, colour) {
        trim(paint, px, py + 0.082 * scale, pz, 0.046 * scale, 0.164 * scale, 0.046 * scale, colour, 0, true);
        trim(
          paint,
          px,
          py + 0.084 * scale,
          pz,
          0.048 * scale,
          0.058 * scale,
          0.048 * scale,
          0xd1c393,
          0,
          true,
        );
        trim(
          steel,
          px,
          py + 0.184 * scale,
          pz,
          0.025 * scale,
          0.058 * scale,
          0.025 * scale,
          0x6f613d,
          0,
          true,
        );
      }
      if (theme === 0) {
        trim(oak, tx, y + 1.946, z + 0.154, 0.89, 0.903, 0.071, 0xa4764e);
        trim(paint, tx, y + 1.946, z + 0.195, 0.803, 0.816, 0.02, 0xc3a56c);
        trim(portrait, tx, y + 1.946, z + 0.212, 0.759, 0.772, 0.021, 0xe5dac3);
        // A painted toy train, stranded on top of the bookcase.
        for (let j = 0; j < 3; j++) {
          const car = bx - 0.41 + 0.35 * j;
          trim(paint, car, sy + 0.132, z + 0.321, 0.312, 0.135, 0.143, [0x942e1f, 0x5a8978, 0xd19b39][j]);
          for (let k of [-1, 1])
            trim(steel, car + k * 0.094, sy + 0.064, z + 0.382, 0.086, 0.093, 0.069, 0x464038);
        }
        trim(steel, bx - 0.51, sy + 0.259, z + 0.319, 0.038, 0.124, 0.038, 0x454340, 0, true);
        trim(paint, bx - 0.341, sy + 0.251, z + 0.321, 0.152, 0.105, 0.143, 0xb36d2e);
      } else if (theme === 1 || theme === 4) {
        const ax = theme === 1 ? tx : bx;
        trim(timber, ax, y + 1.934, z + 0.168, 1.53, 1.117, 0.098, 0x92562b);
        trim(chart, ax, y + 1.934, z + 0.225, 1.415, 1.012, 0.014);
        for (const k of [-1, 1])
          for (const r of [-1, 1])
            trim(steel, ax + k * 0.661, y + 1.933 + r * 0.455, z + 0.247, 0.029, 0.029, 0.029, 0xa75426);
        if (theme === 1) {
          // A shortwave set with tuning scale, knobs, slotted speaker and aerial.
          trim(oak, bx, sy + 0.244, z + 0.32, 0.958, 0.466, 0.374, 0xca9568);
          trim(steel, bx, sy + 0.248, z + 0.518, 0.883, 0.378, 0.026, 0x767267);
          trim(lit, bx + 0.178, sy + 0.324, z + 0.539, 0.433, 0.085, 0.017, 0xf5b364);
          for (let k = 0; k < 10; k++)
            trim(steel, bx + 0.016 + k * 0.037, sy + 0.319, z + 0.553, 0.006, 0.042, 0.008, 0x482a1e);
          for (let k = 0; k < 9; k++)
            trim(paint, bx - 0.381 + k * 0.034, sy + 0.241, z + 0.546, 0.016, 0.282, 0.023, 0xb49f72);
          for (let k = 0; k < 3; k++)
            trim(steel, bx + 0.069 + k * 0.136, sy + 0.157, z + 0.552, 0.069, 0.08, 0.073, 0x998669);
          trim(steel, bx - 0.37, sy + 0.839, z + 0.264, 0.013, 0.797, 0.013, 0xb4ac90, 0, true, 0.235);
          // Cable drums and a scuffed green power supply.
          trim(paint, bx + 0.4, sy + 0.571, z + 0.33, 0.252, 0.187, 0.231, 0x688071);
          for (let j = 0; j < 4; j++)
            trim(steel, bx - 0.07, sy + 0.517 + j * 0.056, z + 0.32, 0.127, 0.045, 0.127, 0x966245, 0, true);
        } else {
          // Tin harbour model with a smokestack, bridge, rail and mast.
          trim(oak, tx, y + 1.696, z + 0.305, 1.5, 0.062, 0.37, 0xad956c);
          trim(paint, tx, y + 1.82, z + 0.323, 0.868, 0.18, 0.238, 0x9d4833);
          trim(paint, tx + 0.092, y + 1.98, z + 0.304, 0.35, 0.154, 0.211, 0xe4d7b8);
          trim(steel, tx + 0.091, y + 2.007, z + 0.419, 0.306, 0.044, 0.019, 0x617671);
          trim(steel, tx - 0.177, y + 2.022, z + 0.305, 0.063, 0.227, 0.063, 0xa8856a, 0, true);
          trim(steel, tx + 0.359, y + 2.121, z + 0.298, 0.016, 0.471, 0.016, 0xd6c8ab, 0, true);
          trim(paint, tx + 0.439, y + 2.301, z + 0.298, 0.147, 0.081, 0.009, 0x983c29);
          for (let i = 0; i < 4; i++)
            bottle(bx - 0.31 + 0.22 * i, sy, z + 0.332, 0.92 + 0.26 * (i % 2), 0x537368);
        }
      } else if (theme === 2) {
        // An old field dispensary with a cracked cabinet, supplies and gauze.
        trim(paint, tx, y + 1.993, z + 0.273, 1.116, 1.172, 0.296, 0xb4bdab);
        for (const k of [-1, 1]) {
          trim(paint, tx + k * 0.269, y + 1.993, z + 0.437, 0.517, 1.113, 0.041, 0xd3d7b6);
          trim(steel, tx + k * 0.071, y + 1.806, z + 0.462, 0.025, 0.152, 0.043, 0x6c765f);
        }
        trim(paint, tx - 0.27, y + 2.104, z + 0.463, 0.294, 0.102, 0.017, 0xb22b1a);
        trim(paint, tx - 0.27, y + 2.104, z + 0.463, 0.102, 0.294, 0.017, 0xb22b1a);
        trim(timber, bx, y + 1.904, z + 0.241, 1.58, 0.041, 0.243, 0xb5895f);
        for (let j = 0; j < 8; j++) {
          bottle(
            bx - 0.61 + j * 0.17,
            y + 1.925,
            z + 0.263,
            0.68 + 0.49 * roll(),
            j % 2 ? 0x737e50 : 0x743e19,
          );
          trim(paint, bx - 0.54 + j * 0.154, sy + 0.068, z + 0.349, 0.069, 0.147, 0.069, 0xe4dec6, 0, true);
        }
      } else {
        trim(timber, tx, y + 1.96, z + 0.158, 1.673, 0.647, 0.074, 0xa97c4f);
        trim(scenery, tx, y + 1.96, z + 0.204, 1.59, 0.563, 0.019, 0xded2b9);
        for (let j = 0; j < 6; j++)
          trim(
            oak,
            bx - 0.28,
            y + shelfHeight + 0.034 + j * 0.056,
            z + 0.356,
            0.41,
            0.051,
            0.294,
            0xbf956c,
            0.19 * j,
          );
        bottle(bx + 0.39, sy, z + 0.31, 1.73, 0x586e52);
      }
      trim(steel, tx - 0.559, y + 0.837, z + 0.427, 0.116, 0.054, 0.116, 0x646c68, 0, true);
      trim(paint, tx - 0.559, y + 1.008, z + 0.427, 0.018, 0.327, 0.018, 0xcfab6f, 0, true);
      trim(
        occupied(level) ? lit : paint,
        tx - 0.559,
        y + 1.227,
        z + 0.427,
        0.112,
        0.145,
        0.112,
        0xf6c585,
        0,
        true,
      );
      trim(steel, tx - 0.559, y + 1.331, z + 0.427, 0.174, 0.083, 0.174, 0x76968c, 0, true);
      for (let j = 0; j < 3; j++) {
        trim(
          paint,
          tx + 0.475,
          y + 0.829 + j * 0.037,
          z + 0.446,
          0.25,
          0.034,
          0.33,
          [0xbd7b56, 0xe9d1ab, 0x577564][j],
          0.337 * j,
        );
      }
      for (let j = 0; j < 9; j++) {
        const a = roll() * 6.283,
          r = 1.6 + roll() * 0.62;
        trim(
          paint,
          tx + Math.cos(a) * r,
          y + 0.004 + j * 0.0007,
          z + Math.abs(Math.sin(a)) * r,
          0.208,
          0.006,
          0.282,
          0xdccbac,
          a,
        );
      }
      if (w >= 8 && d >= 8 && theme !== 1 && theme !== 2) {
        // A threadbare textile floor runner with a triple border.
        const rz = z + 1.99;
        trim(paper, x, y + 0.005, rz, 3.63, 0.01, 1.47, 0xaa4938);
        trim(paper, x, y + 0.011, rz, 3.56, 0.005, 1.4, 0xc29767);
        trim(
          paper,
          x,
          y + 0.015,
          rz,
          3.49,
          0.005,
          1.33,
          [0x754536, 0x61674b, 0x724923, 0x315345, 0x455454][theme],
        );
        trim(paper, x, y + 0.018, rz, 3.22, 0.006, 1.14, 0xb67a46);
        trim(
          paper,
          x,
          y + 0.023,
          rz,
          3.08,
          0.006,
          1.03,
          [0xa4472c, 0x61674b, 0x724923, 0x385e6a, 0x647657][theme],
        );
      }
      // Household possessions along the service-room wall, clear of
      // both ladder landing pads. Each layout keeps the door accessible.
      const rack = x - 3.18;
      if (w > 9.4) {
        trim(timber, rack, y + 1.97, z - 0.172, 1.244, 0.141, 0.077, 0xc5835c);
        for (let k = -2; k <= 2; k++)
          trim(steel, rack + k * 0.238, y + 1.984, z - 0.257, 0.026, 0.061, 0.131, 0xa09869);
        if (theme === 1 || theme === 4) {
          // Boat hook, two oars and a low tool rack with insulated handles.
          for (let i = 0; i < 2; i++) {
            const u = rack - 0.38 + 0.27 * i;
            trim(timber, u, y + 1.39, z - 0.275, 0.046, 1.779, 0.045, 0xdeaa61);
            trim(timber, u, y + 0.479, z - 0.277, 0.167, 0.496, 0.056, 0xe2bc84);
            trim(paint, u, y + 0.346, z - 0.277, 0.172, 0.091, 0.061, i ? 0x697876 : 0xa4492d);
          }
          trim(steel, rack + 0.282, y + 1.53, z - 0.233, 0.479, 0.83, 0.074, 0x737468);
          for (let i = -1; i <= 1; i++) {
            trim(steel, rack + 0.282 + i * 0.125, y + 1.57, z - 0.284, 0.034, 0.371, 0.042, 0xb7bebf);
            trim(paint, rack + 0.282 + i * 0.125, y + 1.396, z - 0.284, 0.069, 0.196, 0.089, 0xa94517);
          }
        } else {
          // Hospital coats and folded hand towels.
          for (let k of [-1, 1]) {
            const u = rack + k * 0.241;
            const linen = theme === 2 ? 0xe7d9b3 : k === 1 ? 0x8e4835 : 0x435c6a;
            trim(paint, u, y + 1.427, z - 0.233, 0.382, 1.02, 0.085, linen);
            for (let r = -1; r <= 1; r++)
              trim(
                paint,
                u + r * 0.119,
                y + 1.39,
                z - 0.272,
                0.062,
                1.024,
                0.043,
                linen,
                0,
                false,
                -r * 0.027,
              );
            trim(paint, u, y + 0.935, z - 0.3, 0.378, 0.027, 0.021, 0xb29b60);
          }
        }
        if (theme === 2 || theme === 3) {
          // Makeshift sleeping berth. The second bed has a striped blanket.
          const cz = z - 2.65;
          solid(x, cz, 2.32, 0.86, y, y + 0.62);
          part(steel, x, y + 0.31, cz, 2.29, 0.097, 0.866, 0x697070);
          for (const k of [-1, 1])
            for (const r of [-1, 1])
              trim(steel, x + k * 1.087, y + 0.308, cz + r * 0.393, 0.026, 0.61, 0.026, 0x908477, 0, true);
          part(paint, x, y + 0.439, cz, 2.12, 0.168, 0.82, 0xcfc3ab);
          trim(paint, x - 0.779, y + 0.575, cz, 0.423, 0.133, 0.596, 0xd5cdb9, 0.067);
          const quilt = theme === 2 ? 0x698370 : 0x904b32;
          trim(paper, x + 0.314, y + 0.554, cz, 1.437, 0.068, 0.846, quilt);
          trim(paper, x + 0.314, y + 0.446, cz - 0.431, 1.437, 0.26, 0.034, quilt);
          for (let j = 0; j < 4; j++)
            trim(paint, x - 0.252 + 0.083 * j, y + 0.593, cz, 0.041, 0.014, 0.849, 0xb2a077);
          continue;
        }
        if (theme === 1) {
          // A pallet of salvaged cases occupies the same footprint as the sofa.
          const cz = z - 2.65;
          solid(x, cz, 2.32, 0.86, y, y + 0.897);
          for (let i = 0; i < 6; i++)
            trim(timber, x - 1 + i * 0.398, y + 0.089, cz, 0.371, 0.145, 0.845, 0xbda47f);
          for (let i = -1; i <= 1; i++) {
            const u = x + i * 0.735;
            const h = i ? 0.547 : 0.714;
            trim(paint, u, y + 0.166 + h * 0.5, cz, 0.694, h, 0.748, i === -1 ? 0x55706a : 0x7d775f);
            trim(timber, u, y + 0.158 + h, cz, 0.712, 0.056, 0.761, 0xe1bc88);
            for (let k of [-1, 1])
              trim(steel, u + 0.215 * k, y + 0.178 + h * 0.5, cz, 0.052, h + 0.03, 0.78, 0x606562);
            trim(steel, u, y + 0.138 + h * 0.61, cz - 0.379, 0.167, 0.056, 0.036, 0xb69c5d);
          }
          continue;
        }

        // Low window-facing bench with split cushions and scratched armrests.
        const cz = z - 2.65,
          seat = (id + level) % 2 ? 0x56726e : 0x744638;
        solid(x, cz, 2.32, 0.86, y, y + 1.02);
        part(timber, x, y + 0.241, cz, 2.26, 0.286, 0.788, 0x8b6449);
        part(paper, x, y + 0.69, cz + 0.309, 2.29, 0.66, 0.22, seat);
        for (const k of [-1, 1]) {
          part(paper, x + k * 0.503, y + 0.454, cz - 0.109, 0.989, 0.173, 0.629, seat);
          trim(paper, x + k * 0.515, y + 0.789, cz + 0.123, 0.993, 0.455, 0.177, seat);
          part(timber, x + k * 1.105, y + 0.49, cz, 0.114, 0.355, 0.838, 0xb38d68);
        }
      }
    }
    // The last hatch opens onto a tarred roof with vent stacks, a mast and
    // bent television dipoles. Keep the ladder exits clear.
    part(steel, x, roof - 0.021, z, w - 0.59, 0.042, d - 0.59, 0x837e72);
    solid(x, z, w, d, roof - 0.17, roof);
    const ax = x + (id % 2 ? 1 : -1) * (w * 0.5 - 1.03),
      az = z + d * 0.5 - 1.05;
    part(paint, ax, roof + 0.324, az, 0.84, 0.648, 0.91, 0xb3a490);
    solid(ax, az, 0.84, 0.91, roof, roof + 0.71);
    part(steel, ax, roof + 0.675, az, 1.015, 0.08, 1.08, 0xacb6b5);
    part(steel, ax, roof + 2.11, az, 0.054, 2.87, 0.054, 0xa9aaa9, 0, true);
    const yaw = roll() * 2.61;
    const mastHeight = id === 3 ? 4.26 : 1.04 + ((id * 7) % 11) * 0.205;
    if (mastHeight > 2.87)
      part(steel, ax, roof + 1.12 + mastHeight * 0.5, az, 0.031, mastHeight, 0.031, 0x80837c, 0, true);
    if (id === 3 || id % 4 === 0) {
      for (let j = 0; j < 6; j++) {
        const rad = 0.39 - j * 0.036;
        for (const k of [-1, 1]) {
          part(
            j % 2 ? paint : rust,
            ax + k * rad,
            roof + 0.886 + j * 0.66,
            az,
            0.048,
            0.69,
            0.048,
            0xbcb5a2,
            0,
            true,
            k * 0.058,
          );
          part(
            steel,
            ax,
            roof + 0.886 + j * 0.66,
            az + k * 0.018,
            Math.hypot(0.66, rad * 2),
            0.031,
            0.033,
            0x867f76,
            0,
            false,
            k * Math.atan2(0.66, rad * 2),
          );
        }
      }
      part(lit, ax, roof + 4.616, az, 0.063, 0.125, 0.063, 0xff2809, 0, true);
    }
    for (let j = 0; j < 1 + (id % 2); j++) {
      const h = roof + mastHeight + j * 0.644;
      part(steel, ax, h, az, 2.59, 0.048, 0.045, 0x9a9b91, yaw);
      for (let i = -2; i <= 2; i++)
        part(
          steel,
          ax + i * 0.463 * Math.cos(yaw),
          h + 0.032,
          az - i * 0.463 * Math.sin(yaw),
          0.028,
          0.027,
          0.766 - 0.098 * i,
          0xae9c7b,
          yaw,
        );
    }
    const vx = x - (ax - x),
      vz = az;
    part(paint, vx, roof + 0.593, vz, 0.994, 1.186, 0.726, 0xa48d74);
    solid(vx, vz, 1.036, 0.83, roof, roof + 1.27);
    part(steel, vx, roof + 1.212, vz, 1.071, 0.104, 0.839, 0x797667);
    for (let i = -1; i <= 1; i++)
      part(steel, vx + i * 0.296, roof + 1.356, vz, 0.117, 0.298, 0.117, 0xb4b4aa, 0, true);
    if (id % 3 === 2 || id === 3) {
      // A raised cistern on the existing roof service plinth.
      const h = id === 3 ? 1.72 : 1.28;
      part(roofPanel, vx, roof + 1.32 + h * 0.5, vz, 0.66, h, 0.66, 0xeccbb1, 0, true);
      for (let k of [0, 0.12, 0.53, 0.912, 1])
        part(steel, vx, roof + 1.32 + k * h, vz, 0.681, 0.056, 0.681, 0x967762, 0, true);
      part(steel, vx, roof + 1.39 + h, vz, 0.212, 0.133, 0.212, 0xb39678, 0, true);
      part(rust, vx + 0.6, roof + 1.45, vz + 0.36, 0.048, 2.64, 0.048, 0xa09581, 0, true);
    }
    near.finish(false);
  }
  if (numberAtlas) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(signPos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(signUV, 2));
    geo.setIndex(signIx);
    geo.computeVertexNormals();
    const plates = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        map: numberAtlas,
        roughness: 0.69,
        emissiveMap: numberAtlas,
        emissive: 0x766d61,
        emissiveIntensity: 0.29,
      }),
    );
    plates.receiveShadow = true;
    root.add(plates);
  }
  batch.finish();
  outside.finish();
  lining.finish();
  const glass = glazing(root, windows);
  const release = curtains(root, windows, laundry);
  // Reuse one physical lamp across all occupied apartments. Keep the
  // light count stable when entering a building to avoid shader recompiles.
  const lamp = new T.PointLight(0xffcf9c, 0, 5.45, 1.6);
  root.add(lamp);
  const lamps = residents.map((a) => ({ x: (a.x + a.toX) * 0.5, y: a.y + 2.45, z: a.z + 0.08 }));
  let active = null;
  const toggle = slidingDoors(root, doors, oak, steel, paint);
  function tick(t, dt, player) {
    glass.tick(dt);
    if (!player) return;
    let best = 100,
      nearest = null;
    for (const light of lamps) {
      const dy = (player.y ?? 0) + 1.39 - light.y;
      const d = (player.x - light.x) ** 2 + (player.z - light.z) ** 2 + dy * dy * 3;
      if (d < best) {
        best = d;
        nearest = light;
      }
    }
    if (active !== nearest) {
      lamp.intensity = 0;
      active = nearest;
      if (active) lamp.position.set(active.x, active.y, active.z);
    }
    lamp.intensity +=
      ((active ? 5.4 * (1 - T.MathUtils.smoothstep(best, 36, 98)) : 0) - lamp.intensity) *
      (1 - Math.exp(-dt * 7));

    let changed = false;
    for (const entry of lod) {
      const dx = entry.x - player.x,
        dz = entry.z - player.z;
      const distance2 = dx * dx + dz * dz;
      entry.detail.visible = distance2 < 36 * 36;
      // Hysteresis avoids re-uploading models while the boat rocks on a boundary.
      const active = distance2 < (entry.active ? 63 * 63 : 59 * 59);
      if (active !== entry.active) {
        changed = true;
        entry.active = active;
      }
    }
    if (changed) for (const refresh of updates) refresh();
  }
  return {
    blocks,
    solids,
    windows,
    ladders,
    loot,
    doors,
    residents,
    toggle,
    breakPane(pane) {
      if (!glass.breakPane(pane)) return false;
      release(pane);
      return true;
    },
    tick,
  };
}

// A salvaged door hangs from a steel pocket track. All leaves, panels and
// handles share three draw calls. Moving one updates just its instance slots.
function slidingDoors(root, doors, oak, steel, paint) {
  const cube = new T.BoxGeometry();
  const specs = [
    [oak, [[0, 1.095, 0, 1.16, 2.19, 0.069, 0xdabb8d]]],
    [
      paint,
      [
        [0, 1.642, 0, 0.908, 0.667, 0.079, 0x749188],
        [0, 0.525, 0, 0.908, 0.64, 0.079, 0x69827b],
        [0.372, 1.046, 0, 0.099, 0.256, 0.081, 0xc9a263],
      ],
    ],
    [
      steel,
      [
        [0.344, 1.106, 0, 0.178, 0.046, 0.114, 0xdcbc7a],
        [0.382, 1, 0, 0.021, 0.05, 0.102, 0x352820],
      ],
    ],
  ];
  const dummy = new T.Object3D();
  const objects = specs.map(([mat, instances]) => {
    const o = new T.InstancedMesh(cube, mat, doors.length * instances.length);
    o.castShadow = o.receiveShadow = true;
    root.add(o);
    return o;
  });
  function position(door) {
    specs.forEach(([, instances], i) => {
      const object = objects[i];
      instances.forEach(([x, y, z, w, h, d, color], j) => {
        const slot = door.index * instances.length + j;
        dummy.position.set(door.x + x - (door.open ? 1.201 : 0), door.y + y, door.z + z);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        object.setMatrixAt(slot, dummy.matrix);
        object.setColorAt(slot, new T.Color(color));
      });
      object.instanceMatrix.needsUpdate = true;
    });
  }
  doors.forEach(position);
  return (door) => {
    if (!door || doors[door.index] !== door) return false;
    door.open = !door.open;
    position(door);
    return door.open;
  };
}
