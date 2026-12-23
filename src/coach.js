// Shared ladder frame with two coachbuilt bodies. Distances are metres,
// longitudinal Z points aft. Surface coordinates stay on the sheet metal.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mesh, box, rod, ball, cyl, canvas, group, v } from './model.js';
import { surface, photo } from './textures.js';
import { breeze } from './weather.js';
const two = [-1, 1],
  dark = 0x171c1c,
  seal = 0x101518,
  chrome = 0x9b9e95;
const round = (g, m, x, y, z, w, h, d, r = 0.01) =>
  mesh(g, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z);
const tube = (g, m, pts, r) =>
  mesh(
    g,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(pts.map((a) => v(...a))),
      Math.max(12, pts.length * 2),
      r,
      7,
      false,
    ),
    m,
    0,
    0,
    0,
  );
function sheet(g, m, columns, rows, fn, reverse = false) {
  const xyz = [],
    uv = [],
    ids = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      xyz.push(...fn(i / columns, j / rows));
      uv.push(i / columns, j / rows);
      const a = i + (columns + 1) * j;
      if (i && j) {
        const hi = a - columns - 2,
          lo = a - columns - 1;
        ids.push(...(reverse ? [hi, a, lo, hi, a - 1, a] : [hi, lo, a, hi, a, a - 1]));
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(ids);
  geo.computeVertexNormals();
  return mesh(g, geo, m, 0, 0, 0);
}
function sticker(text, bg, ink, w = 512, h = 116) {
  const map = canvas(w, h, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    c.font = '700 ' + Math.floor(h * 0.85) + 'px Arial';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w * 0.5, h * 0.54, w * 0.91);
    c.strokeStyle = ink;
    c.lineWidth = 5;
    c.strokeRect(4, 4, w - 8, h - 8);
    for (let i = 0; i < 350; i++) {
      c.fillStyle = i % 2 ? '#3d261735' : '#dcd4b522';
      c.fillRect((i * 38.723) % w, (i * 10.253) % h, 1 + (i % 5), 2);
    }
  });
  return new T.MeshStandardMaterial({ map, roughness: 0.48 });
}
// Capture a face at a time and only while a vehicle is close. Keep the
// older complete probe live during capture, to avoid seams or feedback.
export function roadReflections(scene, renderer) {
  const targets = [0, 1].map(
    () => new T.WebGLCubeRenderTarget(192, { generateMipmaps: false, minFilter: T.LinearFilter }),
  );
  const camera = new T.CubeCamera(0.29, 420, targets[0]);
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.updateCoordinateSystem();
  const current = { value: targets[1].texture },
    ready = { value: 0 };
  const sea = scene.children.find((o) => o.isWater);
  let face = 0,
    index = 0,
    last = -10,
    when = -1;
  function capture(p, t, cars) {
    const car = cars.find((a) => Math.hypot(p.x - a.x, p.z - a.z) < 17);
    if (!car || t === when) return;
    if (!face) {
      if (
        t - last < (p.inCar ? 0.34 : 3.7) &&
        Math.hypot(camera.position.x - car.x, camera.position.z - car.z) < 5
      )
        return;
      camera.position.set(car.x, car.y + 1.59, car.z);
      camera.updateMatrixWorld(true);
    }
    when = t;
    const hidden = scene.children.filter(
      (o) => o.visible && (o === sea || o.userData.roadMachine || o.name === 'Каскад 07'),
    );
    for (const o of hidden) o.visible = false;
    const old = renderer.getRenderTarget(),
      shadows = renderer.shadowMap.autoUpdate;
    try {
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(targets[index], face);
      renderer.render(scene, camera.children[face]);
    } finally {
      renderer.setRenderTarget(old);
      renderer.shadowMap.autoUpdate = shadows;
      for (const o of hidden) o.visible = true;
    }
    if (++face === 6) {
      current.value = targets[index].texture;
      ready.value = 1;
      index = 1 - index;
      face = 0;
      last = t;
    }
  }
  return { current, ready, capture };
}
function finish(probe, color, glass = false) {
  const m = new T.MeshStandardMaterial({
    color,
    roughness: glass ? 0.12 : 0.375,
    metalness: glass ? 0.08 : 0.19,
    side: glass ? T.FrontSide : T.DoubleSide,
    transparent: glass,
    opacity: glass ? 0.41 : 1,
    depthWrite: !glass,
  });
  m.userData.separate = true;
  m.customProgramCacheKey = () => (glass ? 'cabin-glass' : 'sheet-enamel');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      nearSky: probe.current,
      skyReady: probe.ready,
      gritMap: { value: photo('surfaces', 1) },
      oxides: { value: photo('surfaces', 0) },
      wetness: breeze.squall,
    });
    sh.vertexShader =
      'varying vec3 panelPoint;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanelPoint=position;');
    sh.fragmentShader =
      'varying vec3 panelPoint; uniform samplerCube nearSky; uniform float skyReady,wetness; uniform sampler2D gritMap,oxides;\n' +
      sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   vec3 reflected=textureCube(nearSky,ray).rgb*skyReady;
   float edge=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
   vec3 px=panelPoint;
   vec2 tc=vec2(px.x+px.z*.874,px.y+.137*px.x);
   vec3 dust=texture2D(gritMap,fract(tc*.811)).rgb;
   vec3 rust=texture2D(oxides,fract(tc*vec2(.317,.52))).rgb;
   float fleck=fract(sin(dot(floor(tc*620.),vec2(12.9898,78.233)))*43758.5453);
   ${
     glass
       ? `
    float border=smoothstep(1.63,1.75,px.y)+1.-smoothstep(1.17,1.23,px.y);
    float stain=clamp(dust.r*.7+border*.34,0.,1.);
    outgoingLight=outgoingLight*.19+reflected*vec3(.69,.82,.83)*(.68+.62*edge)+vec3(.031,.036,.033)*stain;
    diffuseColor.a=.66+.21*edge+.15*border;
   `
       : `
    float level=1.-smoothstep(.49,1.064,px.y+.137*dust.r-.072*fleck);
    float chip=smoothstep(.243,.45,rust.r-rust.b)*(.3+.7*fleck)*(.15+.45*level);
    float wheelD=length(vec2(abs(px.z)-1.33,px.y-.486));
    float arch=1.-smoothstep(.44,.61,wheelD);
    float grime=clamp(level*(.25+dust.r*.9+fleck*.175)+arch*.31,0.,.87);
    outgoingLight=mix(outgoingLight,vec3(.084,.066,.043)*(.23+dust.r+fleck*.15),grime);
    outgoingLight=mix(outgoingLight,rust*.15,clamp(chip,0.,.88));
    outgoingLight+=reflected*(.064+.34*edge+.062*wetness)*(1.-grime);
   `
   }
   #include <opaque_fragment>`,
      );
  };
  return m;
}
export function coachMaterials(probe, pickup) {
  const m = {
    paint: finish(probe, pickup ? 0xb2512e : 0x3d594e),
    sill: finish(probe, pickup ? 0x494942 : 0x848577),
    pale: finish(probe, pickup ? 0xc2bca8 : 0x667d71),
    glass: finish(probe, 0x253738, true),
    rubber: surface(2, 0x292e2d, 0.71, 0.25, 0.005),
    kit: surface(1, 0x57614c, 0.85, 0.02, 0.007),
    steel: surface(2, 0x989c95, 0.408, 0.55, 0.006),
    stripe: surface(1, pickup ? 0xf0dfaf : 0xd4ad66, 0.5, 0.13, 0.004),
    trim: new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.515,
      metalness: 0.32,
      side: T.DoubleSide,
    }),
    head: new T.MeshStandardMaterial({ color: 0xece3cc, emissive: 0xffd99e, roughness: 0.25 }),
    rear: new T.MeshStandardMaterial({ color: 0xb01609, emissive: 0xf01304, roughness: 0.225 }),
    amber: new T.MeshStandardMaterial({ color: 0xde620f, roughness: 0.26 }),
    plate: sticker(pickup ? 'У 432 МК  16' : 'К 071 ВР  16', '#d0c9b3', '#1b2426'),
    name: sticker(pickup ? 'К А С К А Д' : 'Д О З О Р   4 × 4', '#202627', '#dfdcd3', 512, 74),
  };
  for (const k of ['head', 'rear', 'amber']) m[k].userData.separate = true;
  return m;
}
const mix = (a, b, t) => a + (b - a) * t;
function profile(y, z) {
  const hi = Math.max(0, (y - 1.108) / 0.12),
    low = Math.max(0, (0.86 - y) / 0.36);
  return (
    0.892 -
    0.039 * low * low -
    0.034 * hi * hi +
    0.009 * Math.sin((y - 0.58) * 8) -
    0.067 * Math.pow(Math.max(0, (Math.abs(z + 0.057) - 1.69) / 0.28), 2)
  );
}
function sidesAndHood(p, m, pickup) {
  for (const s of two) {
    function at(z, y, out = 0) {
      return [s * (profile(y, z) + out), y, z];
    }
    function line(mat, z1, z2, y1, y2, out = 0.002) {
      sheet(p, mat, 20, 1, (u, t) => at(mix(z1, z2, u), mix(y1, y2, t), out), s > 0);
    }
    const cap = (z) => (z < -0.9 ? 1.176 + 0.08 * (z + 0.9) : pickup && z > 0.35 ? 1.111 : 1.181);
    function skirt(z) {
      const q = (Math.abs(z) - 1.33) / 0.49;
      return Math.abs(q) >= 1 ? 0.495 : 0.495 + 0.441 * Math.sqrt(1 - q * q);
    }
    // Actual stamped lower edges follow the opening, with a moulded
    // arch return, inner wheel tub and a belt crease above the door handles.
    for (const [a, b] of [
      [-2.015, -1.82],
      [-1.82, -0.84],
      [-0.84, 0.222],
      [0.222, 0.84],
      [0.84, 1.82],
      [1.82, 1.862],
    ]) {
      sheet(
        p,
        m.paint,
        46,
        11,
        (u, t) => {
          const z = mix(a, b, u);
          return at(z, mix(skirt(z), cap(z), t));
        },
        s > 0,
      );
      sheet(
        p,
        m.sill,
        46,
        3,
        (u, t) => {
          const z = mix(a, b, u);
          return at(z, mix(skirt(z), Math.max(skirt(z) + 0.005, 0.742), t), 0.016);
        },
        s > 0,
      );
    }
    line(m.pale, -1.963, pickup ? 0.34 : 1.8, 1.064, 1.086, 0.005);
    line(m.stripe, -0.818, 1.776, 0.966, 0.984, 0.004);
    line(m.stripe, -0.818, 1.776, 0.953, 0.958, 0.004);
    line(m.rubber, -0.838, 0.839, 0.715, 0.762, 0.024);
    line(m.steel, -0.819, 0.82, 0.747, 0.754, 0.026);
    for (const side of two) {
      const z = side * 1.33;
      const rim = [
        [0.432, 0.854],
        [0.443, 0.936],
        [0.456, 0.972],
        [0.531, 0.978],
        [0.549, 0.957],
        [0.558, 0.861],
      ];
      for (let i = 1; i < rim.length; i++)
        sheet(p, i < 2 ? m.rubber : m.sill, 38, 2, (u, t) => {
          const a = Math.PI * u;
          const r = mix(rim[i - 1][0], rim[i][0], t);
          return [
            s * mix(rim[i - 1][1], rim[i][1], t),
            0.501 + r * 0.91 * Math.sin(a),
            z + 1.073 * r * Math.cos(a),
          ];
        });
      sheet(p, m.rubber, 28, 1, (u, t) => [
        s * (0.44 + 0.485 * t),
        0.493 + 0.397 * Math.sin(Math.PI * u),
        z + 0.474 * Math.cos(Math.PI * u),
      ]);
      box(p, dark, s * 0.767, 0.386, z + 0.469, 0.348, 0.289, 0.026).rotation.x = -0.11;
    }
    for (const z of pickup ? [-0.837, 0.223, 0.38] : [-0.837, 0.223, 1.074]) {
      const low = skirt(z) + 0.014;
      tube(
        p,
        dark,
        Array.from({ length: 10 }, (_, j) => at(z, mix(low, cap(z), j / 9), 0.009)),
        0.006,
      );
    }
    for (const z of pickup ? [0.032] : [0.032, 0.883]) {
      round(p, seal, s * 0.893, 1.035, z, 0.032, 0.059, 0.184, 0.014);
      round(p, chrome, s * 0.916, 1.048, z, 0.026, 0.023, 0.152, 0.009);
      rod(p, iron, [s * 0.892, 0.999, z + 0.057], [s * 0.91, 0.999, z + 0.057], 0.011);
    }
    // Door mirror with a dark socket, cast arm and second reflective face.
    round(p, dark, s * 0.868, 1.209, -0.681, 0.059, 0.116, 0.145);
    rod(p, dark, [s * 0.88, 1.214, -0.686], [s * 1.006, 1.246, -0.676], 0.022);
    round(p, m.rubber, s * 1.036, 1.302, -0.688, 0.162, 0.153, 0.107, 0.041);
    round(p, 0x9ba9a4, s * 1.036, 1.305, -0.632, 0.133, 0.118, 0.014, 0.006);
    round(p, m.amber, s * 0.905, 1.018, -1.033, 0.02, 0.037, 0.089);
    round(p, m.steel, s * 0.906, 0.46, 0, 0.183, 0.048, 1.574, 0.022);
    for (let i = 0; i < 4; i++) box(p, dark, s * (0.84 + i * 0.043), 0.485, 0, 0.013, 0.009, 1.47);
    if (s === 1) {
      round(p, m.rubber, 0.895, 1.087, 1.416, 0.022, 0.121, 0.195, 0.009);
      round(p, m.paint, 0.901, 1.087, 1.416, 0.022, 0.111, 0.184, 0.008);
    }
  }
  // Bonnet crown, double swage lines, cowl air intake and two wipers.
  sheet(
    p,
    m.paint,
    42,
    14,
    (u, t) => {
      const x = u * 2 - 1;
      const z = -2.017 + t * 1.13 + 0.058 * x * x * (1 - t);
      const crease = 0.018 * Math.exp(-(((Math.abs(x) - 0.69) * 18) ** 2));
      return [x * (0.84 + 0.041 * t), 1.097 + 0.085 * t + 0.036 * (1 - x * x) + crease, z];
    },
    true,
  );
  for (const s of two) {
    tube(
      p,
      dark,
      [
        [0.715 * s, 1.118, -1.989],
        [0.737 * s, 1.159, -1.53],
        [0.767 * s, 1.204, -0.905],
      ],
      0.005,
    );
    for (let j = 0; j < 13; j++) box(p, dark, s * (0.208 + 0.026 * j), 1.211, -0.964, 0.012, 0.007, 0.059);
  }
  box(p, 0x242524, 0, 0.53, 0.096, 1.577, 0.092, 3.604);
  round(p, dark, 0, 0.847, -1.395, 1.49, 0.47, 1.125);
}
const iron = 0x4b4e49;
function cabin(p, m, pickup) {
  const back = pickup ? 0.406 : 1.842,
    tail = pickup ? 0.356 : 1.675;
  const top = 1.748,
    bottom = 1.164;
  const width = (t) => 0.867 - 0.104 * t + 0.018 * Math.sin(t * Math.PI);
  const end = (t) => mix(back, tail, t);
  const nose = (t) => mix(-0.89, -0.363, t);
  // Curved windows with radiused corners. Rings form a return lip around
  // each piece of glass. Glass, gasket and painted reveal have distinct normals.
  function pane(pos, reverse, style = m.paint) {
    const n = 7,
      edge = (q, r, t) => {
        const a = Math.min(3, Math.floor(q * 4)),
          f = ((q * 4 - a) * Math.PI) / 2 + (a * Math.PI) / 2;
        return pos(
          (a === 0 || a === 3 ? 1 - r : r) + r * Math.cos(f),
          (a < 2 ? 1 - r * 1.22 : r * 1.22) + r * 1.22 * Math.sin(f),
          t,
        );
      };
    const rim = (q, r, t, inset) => {
      const a = edge(q, r, t),
        c = pos(0.5, 0.5, t);
      return a.map((x, k) => mix(x, c[k], inset));
    };
    sheet(p, style, n * 4, 2, (u, t) => rim(u, 0.065, 0.009 * t, t * 0.078), reverse);
    sheet(p, m.rubber, n * 4, 2, (u, t) => rim(u, 0.065, 0.009 - 0.016 * t, 0.073 + 0.062 * t), reverse);
    const glass = sheet(
      p,
      m.glass,
      n * 4,
      7,
      (u, t) => {
        const a = rim(u, 0.065, -0.008, 0.131),
          c = pos(0.5, 0.5, 0.007);
        return a.map((x, i) => mix(x, c[i], t));
      },
      reverse,
    );
    // The rounded perimeter collapses to a single centre. Use the analytic
    // surface normal there, not a separate reflection for each triangle.
    const across = v(...pos(1, 0.5, 0)).sub(v(...pos(0, 0.5, 0)));
    const up = v(...pos(0.5, 1, 0)).sub(v(...pos(0.5, 0, 0)));
    const normal = across
      .cross(up)
      .normalize()
      .multiplyScalar(reverse ? -1 : 1);
    const normals = glass.geometry.attributes.normal;
    for (let i = 0; i < normals.count; i++) {
      const q = glass.geometry.attributes.position;
      const bend = (q.getY(i) - 1.44) * 0.19;
      const n = normal.clone();
      n.y += bend;
      n.normalize();
      normals.setXYZ(i, n.x, n.y, n.z);
    }
  }
  for (const s of two) {
    const wall = (z, t, offset = 0) => [s * (width(t) + offset), mix(bottom, top, t), z];
    const panes = [[nose, () => 0.245]];
    if (!pickup)
      panes.push([() => 0.231, (t) => 1.068 - 0.035 * t], [(t) => 1.049 - 0.035 * t, (t) => end(t) - 0.071]);
    for (const [a, b] of panes) pane((u, t, k) => wall(mix(a(t), b(t), u), t, k), s > 0);
    sheet(p, m.paint, 4, 7, (u, t) => wall(mix(end(t) - (pickup ? 0.17 : 0.17), end(t), u), t, 0));
    for (const [a, b] of pickup
      ? [[0.229, 0.229]]
      : [
          [0.244, 0.244],
          [1.057, 1.022],
        ]) {
      sheet(p, m.rubber, 1, 6, (u, t) => wall(mix(a, b, t) + 0.088 * (u - 0.5), t, 0.014), s > 0);
      sheet(p, m.pale, 1, 6, (u, t) => wall(mix(a, b, t) + 0.061 * (u - 0.5), t, 0.018), s > 0);
    }
    for (const [t, r, mat] of [
      [0, 0.019, m.rubber],
      [0.983, 0.021, m.paint],
    ]) {
      rod(p, mat, wall(nose(t), t), wall(end(t), t), r);
    }
    rod(p, m.paint, wall(nose(0), 0), wall(nose(1), 1), 0.03);
    rod(p, m.paint, wall(end(0), 0), wall(end(1), 1), 0.038);
    box(p, 0x252624, 0.832 * s, 0.848, pickup ? -0.242 : 0.49, 0.038, 0.578, pickup ? 1.143 : 2.61);
    if (!pickup)
      for (let i = 0; i < 4; i++)
        box(p, 0x272a28, 0.841 * s, 1.308 + i * 0.027, 1.701 - i * 0.009, 0.027, 0.012, 0.085);
  }
  pane(
    (u, t, k) => [(u * 2 - 1) * width(t), mix(bottom, top, t), nose(t) - k - 0.035 * Math.sin(Math.PI * u)],
    true,
  );
  pane(
    (u, t, k) => [(u * 2 - 1) * width(t), mix(bottom, top, t), end(t) + k + 0.014 * Math.sin(Math.PI * u)],
    false,
  );
  for (const s of two) {
    rod(p, dark, [s * 0.47, 1.2, -0.905], [s * 0.187, 1.256, -0.86], 0.009);
    rod(p, dark, [s * 0.414, 1.249, -0.865], [s * 0.012, 1.256, -0.876], 0.012);
  }
  if (!pickup) {
    for (let j = 0; j < 7; j++) {
      const t = 0.145 + j * 0.108;
      rod(
        p,
        0x473f36,
        [-0.692, mix(bottom, top, t), end(t) + 0.012],
        [0.692, mix(bottom, top, t), end(t) + 0.012],
        0.0017,
      );
    }
    rod(p, dark, [0.545, 1.195, 1.875], [0.247, 1.337, 1.824], 0.013);
    rod(p, dark, [0.072, 1.312, 1.838], [0.516, 1.362, 1.817], 0.012);
    round(p, m.rear, 0, 1.708, 1.714, 0.32, 0.032, 0.024);
  }
  const span = tail + 0.363;
  const roof = round(p, m.pale, 0, 1.756, tail - span * 0.5, 1.598, 0.093, span + 0.143, 0.045);
  const a = roof.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) + 0.047 * (1 - (a.getX(i) / 0.8) ** 2));
  roof.geometry.computeVertexNormals();
  for (const s of two) rod(p, m.rubber, [s * 0.768, 1.767, -0.394], [s * 0.768, 1.767, tail + 0.055], 0.016);
  if (pickup) {
    round(p, m.paint, 0, 0.884, 0.371, 1.73, 0.588, 0.071);
    for (let j = -7; j <= 7; j++) box(p, iron, j * 0.105, 0.704, 1.08, 0.072, 0.042, 1.25);
    box(p, m.rubber, 0, 0.663, 1.115, 1.69, 0.057, 1.37);
    for (const s of two) {
      box(p, m.rubber, s * 0.852, 1.11, 1.135, 0.099, 0.038, 1.481);
      round(p, m.rubber, 0.747 * s, 0.823, 1.33, 0.209, 0.267, 0.882, 0.063);
      tube(
        p,
        m.steel,
        [
          [s * 0.682, 0.893, 1.141],
          [s * 0.716, 1.18, 0.797],
          [s * 0.731, 1.724, 0.52],
          [s * 0.628, 1.771, 0.52],
          [0, 1.771, 0.52],
        ],
        0.031,
      );
      rod(p, m.steel, [s * 0.721, 1.69, 0.52], [s * 0.848, 1.121, 1.43], 0.025);
    }
    for (let j = 0; j < 5; j++) round(p, m.steel, 0.397 - 0.198 * j, 0.824, 1.014, 0.19, 0.212, 1.114, 0.044);
    for (const z of [0.704, 1.379]) box(p, m.stripe, 0, 0.934, z, 1.022, 0.025, 0.057);
    return;
  }
  // Steel expedition rack, webbing, rolled awning and a narrow light bar.
  for (const s of two) {
    for (const z of [-0.182, 0.677, 1.493]) round(p, dark, s * 0.676, 1.834, z, 0.074, 0.102, 0.141);
    for (const y of [1.883, 1.953]) {
      rod(p, dark, [s * 0.72, y, -0.25], [s * 0.72, y, 1.61], 0.017);
      rod(p, dark, [-0.72, y, 0.68 + s * 0.93], [0.72, y, 0.68 + s * 0.93], 0.017);
    }
    for (let i = 0; i < 8; i++)
      rod(p, dark, [s * 0.72, 1.879, -0.237 + i * 0.263], [s * 0.72, 1.957, -0.211 + i * 0.263], 0.011);
  }
  for (let j = 0; j < 9; j++) box(p, dark, 0, 1.87, -0.238 + j * 0.228, 1.44, 0.021, 0.038);
  round(p, m.kit, -0.147, 1.981, 0.957, 1.018, 0.211, 1.109, 0.063);
  for (const x of [-0.45, 0.161]) {
    round(p, 0x504638, x, 2.086, 0.956, 0.042, 0.014, 1.094);
    for (const z of [0.402, 1.51]) box(p, 0x504638, x, 1.986, z, 0.043, 0.199, 0.014);
    round(p, chrome, x, 2.098, 0.967, 0.056, 0.019, 0.087);
  }
  rod(p, m.kit, [0.534, 1.962, -0.074], [0.534, 1.962, 1.496], 0.101);
  for (const z of [0.085, 1.229]) rod(p, dark, [0.534, 1.962, z], [0.534, 1.962, z + 0.048], 0.106);
  round(p, dark, 0, 1.932, -0.248, 1.081, 0.085, 0.074);
  for (let i = -11; i <= 11; i++) round(p, m.head, i * 0.045, 1.932, -0.291, 0.037, 0.041, 0.016, 0.004);
}
function ends(p, m, pickup) {
  round(p, m.paint, 0, 0.86, -1.964, 1.728, 0.482, 0.15, 0.066);
  round(p, seal, 0, 0.905, -2.044, 1.638, 0.268, 0.059, 0.026);
  round(p, m.paint, 0, 0.846, 1.808, 1.716, pickup ? 0.531 : 0.677, 0.137, 0.058);
  for (const z of [-2.061, 1.983]) {
    round(p, m.rubber, 0, 0.568, z, 1.901, 0.231, 0.219, 0.061);
    round(p, iron, 0, 0.465, z, 1.673, 0.072, 0.174, 0.032);
    round(p, m.steel, 0, 0.682, z, 1.735, 0.024, 0.141);
    const rear = z > 0;
    const x = rear ? 0.351 : 0,
      y = rear ? 0.879 : 0.58,
      t = rear ? 1.892 : -2.178;
    round(p, seal, x, y, t, 0.523, 0.143, 0.031);
    mesh(p, new T.PlaneGeometry(0.487, 0.11), m.plate, x, y, t + (rear ? 0.018 : -0.018)).rotation.y = rear
      ? 0
      : Math.PI;
    for (const s of two) {
      round(p, seal, s * 0.69, 0.574, z + (rear ? 0.111 : -0.111), 0.294, 0.109, 0.033);
      round(p, rear ? m.rear : m.head, s * 0.69, 0.574, z + (rear ? 0.128 : -0.128), 0.218, 0.069, 0.019);
    }
  }
  for (let i = -4; i <= 4; i++)
    box(p, i % 3 === 0 ? chrome : iron, 0, 0.895 + i * 0.025, -2.086, 0.869, 0.011, 0.026);
  round(p, iron, 0, 0.898, -2.101, 0.113, 0.094, 0.041);
  for (const s of two) {
    // Recessed rectangular lenses with fluted diffusers and amber corners.
    round(p, chrome, s * 0.603, 0.903, -2.07, 0.318, 0.203, 0.065, 0.021);
    round(p, m.head, s * 0.603, 0.903, -2.098, 0.29, 0.173, 0.026, 0.012);
    round(p, m.amber, s * 0.797, 0.903, -2.063, 0.078, 0.184, 0.064, 0.024);
    for (let k = -6; k <= 6; k++) box(p, chrome, s * 0.603 + k * 0.02, 0.903, -2.114, 0.002, 0.162, 0.004);
    round(p, dark, s * 0.751, 0.93, 1.863, 0.221, 0.414, 0.097, 0.029);
    for (const [y, h, mat] of [
      [0.822, 0.151, m.rear],
      [0.947, 0.073, chrome],
      [1.041, 0.09, m.amber],
    ]) {
      round(p, mat, s * 0.751, y, 1.91, 0.186, h, 0.048, 0.02);
      for (let j = 0; j < 5; j++)
        box(
          p,
          mat === m.rear ? 0x6f160e : 0x685d4c,
          s * 0.751,
          y - h * 0.37 + j * h * 0.185,
          1.936,
          0.166,
          0.003,
          0.003,
        );
    }
    rod(p, dark, [s * 0.62, 0.729, 1.888], [s * 0.62, 1.15, 1.888], 0.006);
    rod(p, iron, [s * 0.546, 0.44, 1.723], [s * 0.546, 0.415, 2.067], 0.046);
    rod(p, dark, [s * 0.546, 0.415, 2.067], [s * 0.546, 0.415, 2.071], 0.037);
  }
  round(p, dark, 0, 1.059, 1.897, 1.211, 0.083, 0.036);
  mesh(p, new T.PlaneGeometry(0.37, 0.052), m.name, 0.348, 1.057, 1.919);
  if (!pickup) {
    for (const y of [0.773, 1.136]) rod(p, iron, [-0.549, y, 1.897], [0.005, y, 1.976], 0.029);
    round(p, dark, -0.196, 1.1, 1.932, 0.194, 0.194, 0.127, 0.017);
    rod(p, iron, [-0.751, 1.158, 1.882], [-0.825, 2.292, 1.958], 0.005);
    cyl(p, seal, -0.753, 1.214, 1.886, 0.021, 0.132);
  }
}
export function coach(body, m, pickup) {
  sidesAndHood(body, m, pickup);
  cabin(body, m, pickup);
  ends(body, m, pickup);
}
