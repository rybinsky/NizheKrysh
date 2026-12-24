import { Vector3 } from 'three';
import { truckArt } from './truckArt.js';
import { initialCar, drive, hull, exitSpot, depot, bunker, asphalt } from './road.js';
import { distance, delta, clamp } from './route.js';
import { group, box, cyl, rod, batch, basic } from './model.js';
import { halo, surface } from './textures.js';
import { roadReflections } from './coach.js';
export function truck(scene, p, geo, crowd, tell, hurt, tone, renderer) {
  const probe = roadReflections(scene, renderer);
  const start = (data) => Object.assign(initialCar(), data, { speed: 0, roll: 0, pitch: 0, slip: 0 });
  const cars = [
    (p.car = start(p.car)),
    (p.pickup = start(p.pickup || { x: 76, z: 98, yaw: 0, pickup: true })),
  ];
  for (const c of cars) c.y = geo.relief?.(c.x, c.z) ?? c.y;
  const visuals = cars.map((c, i) => truckArt(scene, probe, i === 1, geo.relief));
  let car = cars[p.vehicleIndex || 0],
    parkedCars = new Map();
  let angle = car.yaw,
    view = 0,
    tilt = 0,
    last = -10;
  const park = (c) =>
    parkedCars.set(
      c,
      hull(c, geo.relief).map((o) => geo.add(o)),
    );
  const ground = surface(2, 0x55605a, 0.64, 0.45);
  const caches = [depot, bunker].map(({ x, y, z }, i) => {
    const g = group(scene, x, y, z);
    box(g, ground, 0, 0.23, 0, 0.93, 0.46, 0.61);
    box(g, 0x333e39, 0, 0.465, 0, 0.98, 0.056, 0.64);
    for (const side of [-1, 1]) {
      box(g, 0xe59940, side * 0.31, 0.26, 0, 0.075, 0.48, 0.655);
      box(g, 0x131b1b, side * 0.31, 0.38, 0.34, 0.093, 0.106, 0.047);
    }
    box(g, basic(i ? 0x96e1c3 : 0xffae47), 0, 0.32, 0.312, 0.31, 0.078, 0.02);
    if (!i) {
      cyl(g, 0x9d5a28, 0.06, 0.62, 0, 0.137, 0.25);
      for (let n = 0; n < 8; n++) cyl(g, 0xd97e38, 0.06, 0.535 + n * 0.023, 0, 0.149, 0.013);
      rod(g, 0x384039, [-0.13, 0.55, 0], [-0.13, 0.92, 0], 0.014);
    }
    batch(g);
    halo(g, 0, 0.54, 0, 1, i ? 0x94ffdd : 0xffbf5d, 0.43);
    return g;
  });
  for (const c of cars) if (c !== car || !p.inCar) park(c);
  function leave(force = false) {
    if (!force && Math.abs(car.speed) > 0.65) return tell('Сначала остановись · Пробел');
    const dst = exitSpot(car, geo, crowd);
    if (!dst && !force) return tell('Двери заблокированы · Отъедь на пару метров');
    car.speed = car.slip = 0;
    Object.assign(p, dst, {
      driving: false,
      inCar: false,
      grounded: true,
      swimming: false,
      speed: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      yaw: car.yaw,
      pitch: -0.13,
    });
    park(car);
  }
  function interact() {
    if (p.inCar)
      return [Math.abs(car.speed) > 0.65 ? 'Сначала затормози · Пробел' : 'Выйти из машины', () => leave()];
    if (p.driving || p.swimming || !p.grounded) return;
    const which = distance(p, cars[0]) <= distance(p, cars[1]) ? 0 : 1;
    car = cars[which];
    if (distance(p, car) > 3.32) return;
    const parked = parkedCars.get(car);
    const dir = new Vector3(car.x - p.x, car.y - p.y, car.z - p.z);
    const d = dir.length();
    const hit = geo.ray({ x: p.x, y: p.y + 1, z: p.z }, dir.normalize(), d);
    if (hit && !parked.includes(hit.solid)) return;
    return [
      'За руль · ' + (which ? 'Рудник 16' : 'Дозор 07'),
      () => {
        for (const b of parked) geo.remove(b);
        p.vehicleIndex = which;
        parkedCars.delete(car);
        view = tilt = 0;
        angle = car.yaw;
        Object.assign(p, {
          driving: true,
          inCar: true,
          crouch: false,
          grounded: false,
          duck: 0,
          speed: 0,
          vy: 0,
          vx: 0,
          vz: 0,
        });
        tell('W S ход · A D руль · Пробел тормоз · E выйти', 4);
      },
    ];
  }
  const origin = new Vector3(),
    dir = new Vector3();
  function tick(t, dt, input, cam) {
    if (p.inCar) {
      const impulse = drive(car, dt, input, geo, crowd);
      if (impulse > 0.75 && t - last > 0.85) {
        last = t;
        tone(62, 0.26, 0.22);
        tell('Удар · Сдай назад', 1.2);
        if (impulse > 7.5) hurt(Math.round((impulse - 7) * 1.85));
      }
      Object.assign(p, {
        x: car.x,
        y: car.y,
        z: car.z,
        yaw: car.yaw,
        speed: car.speed,
        energy: Math.min(100, p.energy + dt * 8),
      });
      angle = delta(angle + delta(car.yaw - angle) * (1 - Math.exp(-dt * 6.5)));
      const sin = Math.sin(angle + view),
        cos = Math.cos(angle + view);
      origin.set(car.x, car.y + 1.65, car.z);
      const ahead = geo.relief?.(car.x + sin * 3.1, car.z - cos * 3.1) ?? car.y;
      const grade = (ahead - car.y) / 3.1;
      dir.set(-sin, 0.315 + tilt - grade * 0.73, cos).normalize();
      const r = 8.1 + 0.071 * Math.abs(car.speed),
        hit = geo.ray(origin, dir, r, 0.23);
      cam.position.copy(origin).addScaledVector(dir, hit ? Math.max(0.36, hit.distance - 0.1) : r);
      cam.lookAt(car.x + sin * 3.1, car.y + 1.31 + (ahead - car.y) * 0.73, car.z - cos * 3.1);
      cam.updateMatrixWorld();
    }
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i],
        active = c === car && p.inCar,
        art = visuals[i];
      art.mesh.visible = active || distance(p, c) < 64;
      if (art.mesh.visible)
        art(c, t, dt, active && (!!input.brake || input.gas * c.speed < 0), asphalt(c), !!active, active);
    }
    probe.capture(p, t, cars);
    caches[0].visible = !p.seized;
    caches[1].visible = !p.stash;
  }
  function blocks(x, z) {
    const dx = x - car.x,
      dz = z - car.z,
      s = Math.sin(car.yaw),
      c = Math.cos(car.yaw);
    return p.inCar && Math.abs(dx * c + dz * s) < 1.32 && Math.abs(dx * s - dz * c) < 2.54;
  }
  return {
    interact,
    tick,
    leave,
    blocks,
    look(dx, dy) {
      view = delta(view + dx * 0.003);
      tilt = clamp(tilt + dy * 0.0016, -0.23, 0.39);
    },
    center() {
      view = tilt = 0;
    },
  };
}
